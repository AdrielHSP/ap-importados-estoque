-- Aba Caixa: dinheiro em conta e contas a pagar. Só o admin vê e mexe.
-- Pode rodar mais de uma vez.

create table if not exists public.contas_banco (
  id uuid primary key default gen_random_uuid(),
  nome text not null,                         -- ex.: Mercado Pago, Nubank, Dinheiro vivo
  saldo numeric(12,2) not null default 0,
  atualizado_em timestamptz not null default now(),
  criado_em timestamptz not null default now()
);

create table if not exists public.contas_pagar (
  id uuid primary key default gen_random_uuid(),
  descricao text not null,                    -- ex.: Frete lote 186, Cartão, Superbid
  valor numeric(12,2) not null check (valor > 0),
  vencimento date,
  paga boolean not null default false,
  paga_em date,
  conta_id uuid references public.contas_banco(id) on delete set null,  -- de onde saiu o dinheiro
  obs text,
  criado_em timestamptz not null default now()
);
create index if not exists contas_pagar_abertas on public.contas_pagar (paga, vencimento);

-- Marca uma conta como paga (descontando do saldo, se escolher uma conta) ou desfaz.
create or replace function public.pagar_conta(p_id uuid, p_conta uuid, p_paga boolean)
returns void language plpgsql security invoker set search_path = public as $$
declare c contas_pagar;
begin
  select * into c from contas_pagar where id = p_id for update;
  if not found then raise exception 'Conta não encontrada'; end if;
  if p_paga and not c.paga then
    update contas_pagar set paga = true, paga_em = current_date, conta_id = p_conta where id = p_id;
    if p_conta is not null then
      update contas_banco set saldo = saldo - c.valor, atualizado_em = now() where id = p_conta;
    end if;
  elsif not p_paga and c.paga then
    update contas_pagar set paga = false, paga_em = null, conta_id = null where id = p_id;
    if c.conta_id is not null then
      update contas_banco set saldo = saldo + c.valor, atualizado_em = now() where id = c.conta_id;
    end if;
  end if;
end $$;

alter table public.contas_banco enable row level security;
alter table public.contas_pagar enable row level security;
drop policy if exists contas_banco_admin on public.contas_banco;
drop policy if exists contas_pagar_admin on public.contas_pagar;
create policy contas_banco_admin on public.contas_banco for all using (is_admin()) with check (is_admin());
create policy contas_pagar_admin on public.contas_pagar for all using (is_admin()) with check (is_admin());

grant select, insert, update, delete on public.contas_banco, public.contas_pagar to authenticated;
revoke execute on function public.pagar_conta(uuid, uuid, boolean) from public, anon;
grant execute on function public.pagar_conta(uuid, uuid, boolean) to authenticated;

select 'Caixa pronto ✅' as resultado;
