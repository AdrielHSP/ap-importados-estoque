-- =====================================================================
-- Estoque da Loja — banco de dados (Supabase / Postgres)
-- Rode este arquivo inteiro no Supabase: SQL Editor > New query > Run.
-- Pode rodar de novo sem problema (é idempotente na maior parte).
-- =====================================================================

-- ---------- Perfis e acesso ----------
create table if not exists public.perfis (
  id uuid primary key references auth.users(id) on delete cascade,
  nome text not null default '',
  email text not null,
  papel text not null default 'membro' check (papel in ('admin','membro')),
  ativo boolean not null default false,
  criado_em timestamptz not null default now()
);

-- Lista de e-mails liberados. Quem não está aqui fica "aguardando liberação".
create table if not exists public.emails_permitidos (
  email text primary key,
  papel text not null default 'membro' check (papel in ('admin','membro')),
  criado_em timestamptz not null default now()
);

create or replace function public.is_ativo() returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from perfis where id = auth.uid() and ativo);
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from perfis where id = auth.uid() and ativo and papel = 'admin');
$$;

-- Cria o perfil quando alguém entra pela primeira vez
create or replace function public.novo_usuario() returns trigger
language plpgsql security definer set search_path = public as $$
declare p emails_permitidos%rowtype;
begin
  select * into p from emails_permitidos where lower(email) = lower(new.email);
  insert into perfis (id, email, nome, papel, ativo)
  values (new.id, lower(new.email), split_part(new.email, '@', 1),
          coalesce(p.papel, 'membro'), p.email is not null)
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.novo_usuario();

-- Quando o admin libera um e-mail de alguém que já tentou entrar, ativa o perfil
create or replace function public.liberar_email() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update perfis set ativo = true, papel = new.papel where lower(email) = lower(new.email);
  return new;
end $$;

drop trigger if exists on_email_permitido on public.emails_permitidos;
create trigger on_email_permitido after insert or update on public.emails_permitidos
  for each row execute function public.liberar_email();

-- Membro comum só pode mudar o próprio nome (não pode se promover)
create or replace function public.proteger_perfil() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() and (new.papel <> old.papel or new.ativo <> old.ativo or new.email <> old.email) then
    raise exception 'Somente o admin pode alterar papel ou acesso';
  end if;
  return new;
end $$;

drop trigger if exists perfis_protecao on public.perfis;
create trigger perfis_protecao before update on public.perfis
  for each row execute function public.proteger_perfil();

-- ---------- Configuração ----------
create table if not exists public.config (
  id int primary key default 1 check (id = 1),
  taxa_ml numeric not null default 0.35,   -- 35% = comissão + frete + imposto (líquido = 65% do preço)
  atualizado_em timestamptz not null default now()
);
insert into public.config (id) values (1) on conflict do nothing;

-- ---------- Lotes ----------
create table if not exists public.lotes (
  id text primary key,                     -- código curto, ex.: JUN-186
  nome text not null,                      -- ex.: LOTE 186 - JUNDIAÍ-SP
  numero text,                             -- nº do lote no leilão
  leilao text,                             -- Superbid Exchange, compra direta...
  evento text,                             -- evento / referência
  local text,
  status text not null default 'Pago',     -- Avaliando, Arrematado, Pago, Retirado, Em venda, Encerrado
  data_compra date,
  valor_arremate numeric not null default 0,
  taxas numeric not null default 0,
  frete numeric not null default 0,
  obs text,
  criado_em timestamptz not null default now()
);

-- ---------- Produtos ----------
create table if not exists public.produtos (
  id uuid primary key default gen_random_uuid(),
  sku text unique,                         -- ex.: JUN186-001
  lote_id text references public.lotes(id) on update cascade on delete set null,
  descricao text not null,
  marca text,
  modelo text,
  categoria text,
  voltagem text,
  condicao text,                           -- Novo, Novo sem caixa, Não testado, Testado OK, Usado, Incompleto
  status text not null default 'Em estoque', -- Em estoque, Anunciado, Esgotado
  localizacao text,                        -- caixa / prateleira
  preco_venda numeric,
  referencia numeric,                      -- menor preço pesquisado
  anuncio text,                            -- MLB ou link
  qtd_inicial int not null default 0,
  qtd_atual int not null default 0,
  foto_url text,                           -- foto no Storage (bucket "fotos")
  obs text,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
alter table public.produtos add column if not exists foto_url text;
create index if not exists produtos_lote_idx on public.produtos(lote_id);

-- ---------- Movimentos (entrada / baixa) ----------
create table if not exists public.movimentos (
  id uuid primary key default gen_random_uuid(),
  produto_id uuid not null references public.produtos(id) on delete cascade,
  tipo text not null check (tipo in ('entrada','venda_ml','venda_direta','defeito','devolucao','uso_proprio','ajuste')),
  qtd int not null check (qtd <> 0),       -- positivo entra, negativo sai
  preco_unit numeric,                      -- preço vendido (baixa por venda)
  liquido_unit numeric,                    -- quanto caiu na conta por unidade
  custo_unit numeric,                      -- custo rateado do lote na hora da baixa (pro lucro)
  pedido text,                             -- nº do pedido ML / cliente
  obs text,
  feito_por uuid references public.perfis(id) on delete set null,
  criado_em timestamptz not null default now()
);
alter table public.movimentos add column if not exists custo_unit numeric;
create index if not exists movimentos_produto_idx on public.movimentos(produto_id, criado_em desc);

-- Saldo sempre bate com os movimentos
create or replace function public.aplicar_movimento() returns trigger
language plpgsql security definer set search_path = public as $$
declare novo int;
begin
  if tg_op = 'DELETE' then
    update produtos set qtd_atual = qtd_atual - old.qtd,
      qtd_inicial = qtd_inicial - case when old.tipo = 'entrada' then old.qtd else 0 end,
      atualizado_em = now() where id = old.produto_id;
    update produtos set status = case when qtd_atual <= 0 then 'Esgotado' else 'Em estoque' end
      where id = old.produto_id and (status = 'Esgotado' or qtd_atual <= 0);
    return old;
  end if;
  update produtos set qtd_atual = qtd_atual + new.qtd, atualizado_em = now()
    where id = new.produto_id returning qtd_atual into novo;
  if novo < 0 then
    raise exception 'Estoque insuficiente pra essa baixa';
  end if;
  if new.qtd < 0 and new.custo_unit is null then
    select (l.valor_arremate + l.taxas + l.frete) / nullif((select sum(qtd_inicial) from produtos where lote_id = l.id), 0)
      into new.custo_unit
      from produtos p join lotes l on l.id = p.lote_id where p.id = new.produto_id;
  end if;
  if new.tipo = 'entrada' then
    update produtos set qtd_inicial = qtd_inicial + new.qtd where id = new.produto_id;
  end if;
  update produtos set status = case when novo = 0 then 'Esgotado'
                                    when status = 'Esgotado' then 'Em estoque' else status end
    where id = new.produto_id;
  new.feito_por := coalesce(new.feito_por, auth.uid());
  return new;
end $$;

drop trigger if exists movimento_saldo on public.movimentos;
create trigger movimento_saldo before insert on public.movimentos
  for each row execute function public.aplicar_movimento();
drop trigger if exists movimento_desfazer on public.movimentos;
create trigger movimento_desfazer after delete on public.movimentos
  for each row execute function public.aplicar_movimento();

-- ---------- Resumo por lote (custo rateado, vendido, líquido) ----------
drop view if exists public.lotes_resumo;
create view public.lotes_resumo with (security_invoker = true) as
select l.*,
  (l.valor_arremate + l.taxas + l.frete) as custo_total,
  coalesce(p.unidades, 0) as unidades,
  coalesce(p.em_estoque, 0) as em_estoque,
  coalesce(p.produtos, 0) as produtos,
  case when coalesce(p.unidades, 0) > 0 then (l.valor_arremate + l.taxas + l.frete) / p.unidades end as custo_unit,
  coalesce(m.vendidas, 0) as vendidas,
  coalesce(m.liquido_recebido, 0) as liquido_recebido,
  coalesce(p.liquido_estimado_estoque, 0) as liquido_estimado_estoque,
  coalesce(m.vendido_bruto, 0) as vendido_bruto,
  coalesce(m.lucro_realizado, 0) as lucro_realizado
from lotes l
left join (
  select lote_id, sum(qtd_inicial) as unidades, sum(qtd_atual) as em_estoque, count(*) as produtos,
         sum(qtd_atual * coalesce(preco_venda, 0) * (1 - (select taxa_ml from config where id = 1))) as liquido_estimado_estoque
  from produtos group by lote_id
) p on p.lote_id = l.id
left join (
  select pr.lote_id, -sum(mv.qtd) filter (where mv.tipo in ('venda_ml','venda_direta')) as vendidas,
         sum(-mv.qtd * coalesce(mv.liquido_unit, 0)) filter (where mv.tipo in ('venda_ml','venda_direta')) as liquido_recebido,
         sum(-mv.qtd * coalesce(mv.preco_unit, 0)) filter (where mv.tipo in ('venda_ml','venda_direta')) as vendido_bruto,
         sum(-mv.qtd * (coalesce(mv.liquido_unit, 0) - coalesce(mv.custo_unit, 0))) filter (where mv.tipo in ('venda_ml','venda_direta')) as lucro_realizado
  from movimentos mv join produtos pr on pr.id = mv.produto_id group by pr.lote_id
) m on m.lote_id = l.id;

-- ---------- Segurança (RLS) ----------
alter table public.perfis enable row level security;
alter table public.emails_permitidos enable row level security;
alter table public.config enable row level security;
alter table public.lotes enable row level security;
alter table public.produtos enable row level security;
alter table public.movimentos enable row level security;

do $$ declare r record; begin
  for r in select policyname, tablename from pg_policies where schemaname = 'public'
    and tablename in ('perfis','emails_permitidos','config','lotes','produtos','movimentos') loop
    execute format('drop policy %I on public.%I', r.policyname, r.tablename);
  end loop;
end $$;

create policy perfis_ver on public.perfis for select using (id = auth.uid() or is_ativo());
create policy perfis_editar on public.perfis for update using (id = auth.uid() or is_admin());
create policy perfis_apagar on public.perfis for delete using (is_admin());
create policy emails_admin on public.emails_permitidos for all using (is_admin()) with check (is_admin());

create policy config_ver on public.config for select using (is_ativo());
create policy config_admin on public.config for update using (is_admin());

-- Quem está liberado vê e movimenta o estoque; só admin apaga
create policy lotes_ver on public.lotes for select using (is_ativo());
create policy lotes_criar on public.lotes for insert with check (is_ativo());
create policy lotes_editar on public.lotes for update using (is_ativo());
create policy lotes_apagar on public.lotes for delete using (is_admin());

create policy produtos_ver on public.produtos for select using (is_ativo());
create policy produtos_criar on public.produtos for insert with check (is_ativo());
create policy produtos_editar on public.produtos for update using (is_ativo());
create policy produtos_apagar on public.produtos for delete using (is_admin());

create policy movimentos_ver on public.movimentos for select using (is_ativo());
create policy movimentos_criar on public.movimentos for insert with check (is_ativo());
create policy movimentos_apagar on public.movimentos for delete using (is_admin());

-- ---------- Fotos dos produtos (Storage) ----------
insert into storage.buckets (id, name, public) values ('fotos', 'fotos', true) on conflict (id) do nothing;
drop policy if exists fotos_enviar on storage.objects;
drop policy if exists fotos_trocar on storage.objects;
drop policy if exists fotos_apagar on storage.objects;
create policy fotos_enviar on storage.objects for insert with check (bucket_id = 'fotos' and public.is_ativo());
create policy fotos_trocar on storage.objects for update using (bucket_id = 'fotos' and public.is_ativo());
create policy fotos_apagar on storage.objects for delete using (bucket_id = 'fotos' and public.is_ativo());
