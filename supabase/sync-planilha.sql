-- =====================================================================
-- AP IMPORTADOS: atualizar as planilhas do Google sozinho quando o app muda
-- Rode DEPOIS do schema.sql. Pode rodar de novo sem problema.
-- No final ele mostra a CHAVE que vai no script da planilha.
-- =====================================================================

create extension if not exists pg_net with schema extensions;

alter table public.lotes  add column if not exists planilha_id text;   -- ID da planilha Google do lote
alter table public.config add column if not exists planilha_url text;  -- endereço do script (Apps Script)
alter table public.config add column if not exists planilha_chave text not null
  default replace(gen_random_uuid()::text, '-', '');

-- Planilhas que já existem
update public.lotes set planilha_id = '1ey0dzNABCNw9ZdiAwLD3ri4PHLehAiiQDGSdLrTMDYc' where id = 'JUN-186' and planilha_id is null;
update public.lotes set planilha_id = '1fiCqO5KJZdCPk78G1ttfmy0p1sAf6dQ8vrlI9P6q_aU' where id = 'GYN-168' and planilha_id is null;

-- O script da planilha chama isto pra ler o estoque (só com a chave certa)
create or replace function public.planilha_dados(p_chave text) returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if p_chave is null or p_chave <> (select planilha_chave from config where id = 1) then
    raise exception 'chave invalida';
  end if;
  return coalesce((
    select json_agg(json_build_object(
      'lote', l.id, 'nome', l.nome, 'planilha_id', l.planilha_id,
      'produtos', coalesce((
        select json_agg(json_build_object(
          'sku', p.sku, 'descricao', p.descricao, 'marca', p.marca, 'voltagem', p.voltagem,
          'categoria', p.categoria, 'preco_venda', p.preco_venda, 'status', p.status,
          'qtd_inicial', p.qtd_inicial, 'qtd_atual', p.qtd_atual,
          'vendidas', coalesce((select -sum(m.qtd) from movimentos m
                                where m.produto_id = p.id and m.tipo in ('venda_ml','venda_direta')), 0)
        ) order by p.sku)
        from produtos p where p.lote_id = l.id and p.sku is not null), '[]'::json)
    ))
    from lotes l where l.planilha_id is not null), '[]'::json);
end $$;
revoke all on function public.planilha_dados(text) from public;
grant execute on function public.planilha_dados(text) to anon, authenticated;

-- Avisa o script da planilha sempre que algo muda (uma vez por operação)
create or replace function public.avisar_planilha() returns trigger
language plpgsql security definer set search_path = public as $$
declare u text;
begin
  select planilha_url into u from config where id = 1;
  if u is not null and u <> '' then
    begin
      perform net.http_post(url := u, body := jsonb_build_object('motivo', tg_table_name));
    exception when others then
      null; -- se o aviso falhar, o app continua normal (a planilha pega no próximo ciclo)
    end;
  end if;
  return null;
end $$;

drop trigger if exists planilha_produtos on public.produtos;
create trigger planilha_produtos after insert or update or delete on public.produtos
  for each statement execute function public.avisar_planilha();
-- (entrada e baixa mexem em produtos, então já disparam o aviso acima)
drop trigger if exists planilha_movimentos on public.movimentos;
drop trigger if exists planilha_lotes on public.lotes;
create trigger planilha_lotes after update on public.lotes
  for each statement execute function public.avisar_planilha();

-- A chave pra colar no script da planilha:
select planilha_chave as "CHAVE (copie)" from public.config where id = 1;
