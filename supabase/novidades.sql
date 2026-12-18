-- Encalhados + avisos/notificações. Rode depois de schema.sql, sync-planilha.sql e caixa.sql.
-- Pode rodar mais de uma vez.

create extension if not exists pg_net with schema extensions;

-- ===== Encalhados: desde quando cada produto está parado =====
drop view if exists public.produtos_giro;
create view public.produtos_giro with (security_invoker = true) as
select p.id, p.lote_id, p.qtd_atual,
  max(m.criado_em) filter (where m.tipo in ('venda_ml','venda_direta')) as ultima_venda,
  min(m.criado_em) filter (where m.tipo = 'entrada') as entrou_em,
  coalesce(max(m.criado_em) filter (where m.tipo in ('venda_ml','venda_direta')),
           min(m.criado_em) filter (where m.tipo = 'entrada'), p.criado_em) as parado_desde
from public.produtos p
left join public.movimentos m on m.produto_id = p.id
group by p.id;

-- ===== Avisos =====
create or replace function public.brl(v numeric) returns text language sql immutable as $$
  select 'R$ ' || translate(to_char(coalesce(v, 0), 'FM999,999,990.00'), ',.', '.,');
$$;

alter table public.config add column if not exists app_url text;

create table if not exists public.avisos (
  id bigserial primary key,
  tipo text not null,                 -- conta, lote_pago, esgotou, teste
  titulo text not null,
  corpo text,
  url text,
  chave_unica text unique,            -- evita aviso repetido
  lido boolean not null default false,
  criado_em timestamptz not null default now()
);

create table if not exists public.push_inscricoes (
  endpoint text primary key,
  p256dh text not null,
  auth text not null,
  user_id uuid default auth.uid(),
  criado_em timestamptz not null default now()
);

alter table public.avisos enable row level security;
alter table public.push_inscricoes enable row level security;
drop policy if exists avisos_admin on public.avisos;
drop policy if exists push_admin on public.push_inscricoes;
create policy avisos_admin on public.avisos for all using (is_admin()) with check (is_admin());
create policy push_admin on public.push_inscricoes for all using (is_admin()) with check (is_admin());

-- Produto esgotou
create or replace function public.aviso_esgotou() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.qtd_atual > 0 and new.qtd_atual <= 0 then
    insert into avisos (tipo, titulo, corpo, url)
    values ('esgotou', 'Acabou: ' || new.descricao, coalesce(new.sku || ' · ', '') || 'estoque zerado. Lembra de pausar o anúncio.', '/produtos/' || new.id);
  end if;
  return new;
end $$;
drop trigger if exists aviso_esgotou on public.produtos;
create trigger aviso_esgotou after update of qtd_atual on public.produtos
  for each row execute function public.aviso_esgotou();

-- Lote se pagou
create or replace function public.aviso_lote_pago() returns trigger
language plpgsql security definer set search_path = public as $$
declare l record;
begin
  if new.tipo not in ('venda_ml','venda_direta') then return new; end if;
  select r.* into l from lotes_resumo r join produtos p on p.lote_id = r.id where p.id = new.produto_id;
  if l.id is not null and l.custo_total > 0 and l.liquido_recebido >= l.custo_total then
    insert into avisos (tipo, titulo, corpo, url, chave_unica)
    values ('lote_pago', '✅ ' || l.nome || ' se pagou!',
            'Já voltou ' || brl(l.liquido_recebido) || ' de ' || brl(l.custo_total) || '. Daqui pra frente é lucro.',
            '/lotes/' || l.id, 'lote_pago:' || l.id)
    on conflict (chave_unica) do nothing;
  end if;
  return new;
end $$;
drop trigger if exists aviso_lote_pago on public.movimentos;
create trigger aviso_lote_pago after insert on public.movimentos
  for each row execute function public.aviso_lote_pago();

-- Contas vencendo (hoje, amanhã ou atrasadas): 1 aviso por conta por dia
create or replace function public.gerar_avisos_contas() returns void
language plpgsql security definer set search_path = public as $$
declare hoje date := (now() at time zone 'America/Sao_Paulo')::date; c record;
begin
  for c in select * from contas_pagar where not paga and vencimento is not null and vencimento <= hoje + 1 loop
    insert into avisos (tipo, titulo, corpo, url, chave_unica)
    values ('conta',
      case when c.vencimento < hoje then '⚠️ Conta atrasada: ' when c.vencimento = hoje then 'Vence hoje: ' else 'Vence amanhã: ' end || c.descricao,
      brl(c.valor) || case when c.vencimento < hoje then ' · venceu ' || to_char(c.vencimento, 'DD/MM') else '' end,
      '/caixa', 'conta:' || c.id || ':' || hoje)
    on conflict (chave_unica) do nothing;
  end loop;
end $$;

create or replace function public.trg_avisos_contas() returns trigger
language plpgsql security definer set search_path = public as $$
begin perform gerar_avisos_contas(); return null; end $$;
drop trigger if exists avisos_contas on public.contas_pagar;
create trigger avisos_contas after insert or update on public.contas_pagar
  for each statement execute function public.trg_avisos_contas();

-- Todo dia às 8h (Brasília)
do $cron$ begin
  create extension if not exists pg_cron;
  perform cron.schedule('avisos-contas', '0 11 * * *', 'select public.gerar_avisos_contas()');
exception when others then
  raise notice 'pg_cron indisponível: ative em Database > Extensions e rode de novo';
end $cron$;

-- Cada aviso novo vira notificação no celular (o app em /api/push manda)
create or replace function public.enviar_push() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
declare cfg record;
begin
  select app_url, planilha_chave into cfg from config where id = 1;
  if cfg.app_url is null then return new; end if;
  begin
    perform net.http_post(
      url := rtrim(cfg.app_url, '/') || '/api/push',
      body := jsonb_build_object('chave', cfg.planilha_chave, 'titulo', new.titulo, 'corpo', new.corpo, 'url', new.url, 'tag', new.tipo || ':' || new.id)
    );
  exception when others then null;  -- aviso nunca trava venda nem baixa
  end;
  return new;
end $$;
drop trigger if exists enviar_push on public.avisos;
create trigger enviar_push after insert on public.avisos
  for each row execute function public.enviar_push();

-- O servidor do app usa isso (com a chave) pra saber pra quais aparelhos mandar
create or replace function public.push_destinos(p_chave text)
returns setof public.push_inscricoes language sql security definer set search_path = public as $$
  select i.* from push_inscricoes i where exists (select 1 from config where id = 1 and planilha_chave = p_chave);
$$;
create or replace function public.push_remover(p_chave text, p_endpoint text)
returns void language sql security definer set search_path = public as $$
  delete from push_inscricoes where endpoint = p_endpoint and exists (select 1 from config where id = 1 and planilha_chave = p_chave);
$$;
grant execute on function public.push_destinos(text), public.push_remover(text, text) to anon, authenticated;

select 'Novidades prontas ✅' as resultado;
