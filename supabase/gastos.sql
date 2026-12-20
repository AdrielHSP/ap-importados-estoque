-- Caixa > Gastos: gastos avulsos já pagos (gasolina, embalagem, frete, taxa...).
-- Rode depois de caixa.sql. Pode rodar mais de uma vez.

create table if not exists public.gastos (
  id uuid primary key default gen_random_uuid(),
  descricao text not null,                    -- ex.: Gasolina retirada Jundiaí
  valor numeric(12,2) not null check (valor > 0),
  data date not null default current_date,
  categoria text,                             -- ex.: Combustível, Frete, Embalagem
  conta_id uuid references public.contas_banco(id) on delete set null,  -- de onde saiu o dinheiro
  obs text,
  criado_em timestamptz not null default now()
);
create index if not exists gastos_data on public.gastos (data);

-- Lança um gasto e, se escolher uma conta, desconta do saldo dela.
create or replace function public.lancar_gasto(p_descricao text, p_valor numeric, p_data date,
  p_categoria text, p_conta uuid, p_obs text)
returns uuid language plpgsql security invoker set search_path = public as $$
declare novo uuid;
begin
  insert into gastos (descricao, valor, data, categoria, conta_id, obs)
  values (p_descricao, p_valor, coalesce(p_data, current_date), nullif(trim(p_categoria), ''), p_conta, nullif(trim(p_obs), ''))
  returning id into novo;
  if p_conta is not null then
    update contas_banco set saldo = saldo - p_valor, atualizado_em = now() where id = p_conta;
  end if;
  return novo;
end $$;

-- Apaga um gasto e devolve o valor pra conta de onde ele saiu.
create or replace function public.apagar_gasto(p_id uuid)
returns void language plpgsql security invoker set search_path = public as $$
declare g gastos;
begin
  delete from gastos where id = p_id returning * into g;
  if not found then raise exception 'Gasto não encontrado'; end if;
  if g.conta_id is not null then
    update contas_banco set saldo = saldo + g.valor, atualizado_em = now() where id = g.conta_id;
  end if;
end $$;

alter table public.gastos enable row level security;
drop policy if exists gastos_admin on public.gastos;
create policy gastos_admin on public.gastos for all using (is_admin()) with check (is_admin());

grant select, insert, update, delete on public.gastos to authenticated;
revoke execute on function public.lancar_gasto(text, numeric, date, text, uuid, text) from public, anon;
revoke execute on function public.apagar_gasto(uuid) from public, anon;
grant execute on function public.lancar_gasto(text, numeric, date, text, uuid, text) to authenticated;
grant execute on function public.apagar_gasto(uuid) to authenticated;

select 'Gastos prontos ✅' as resultado;
