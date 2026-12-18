-- Lotes que ainda não chegaram: previsão de chegada e rastreio. Pode rodar mais de uma vez.
alter table public.lotes add column if not exists previsao_chegada date;
alter table public.lotes add column if not exists rastreio text;

-- recria o resumo pra incluir as colunas novas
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

-- Aviso diário: contas vencendo + lotes que chegam hoje ou estão atrasados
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
  for c in select * from lotes where status in ('Aguardando retirada','A caminho') and previsao_chegada is not null and previsao_chegada <= hoje loop
    insert into avisos (tipo, titulo, corpo, url, chave_unica)
    values ('lote_chegando',
      case when c.previsao_chegada < hoje then '🚚 Lote atrasado: ' else '🚚 Lote chega hoje: ' end || c.nome,
      coalesce('Rastreio: ' || c.rastreio || ' · ', '') || 'Quando chegar, toque em "Chegou" no app.',
      '/lotes/' || c.id, 'lote_chegando:' || c.id || ':' || hoje)
    on conflict (chave_unica) do nothing;
  end loop;
end $$;

select 'Lotes a caminho prontos ✅' as resultado;
