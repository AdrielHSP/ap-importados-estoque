-- =====================================================================
-- AP IMPORTADOS: produtos dos lotes 186 (Jundiaí, 65 un.) e 168 (Goiânia, 4 un.)
-- Tirado das planilhas do Google em 18/12/2026. SKU igual à coluna SKU delas.
-- Rode DEPOIS do schema.sql. Já cria os 2 lotes se ainda não existirem.
-- Pode rodar de novo: lote e SKU que já existem são pulados (não duplica estoque).
-- =====================================================================

-- Lotes
insert into public.lotes (id, nome, numero, leilao, evento, local, status, data_compra, valor_arremate, taxas, frete, obs) values
('JUN-186', 'LOTE 186 - JUNDIAÍ-SP', '186', 'Superbid Exchange', 'SB0029346', 'Jundiaí/SP', 'Pago', '2026-12-16', 2356.80, 367.84, 0,
 'Pago em 16/12/2026. Total R$ 2.724,64 = lote 2.356,80 + comissão 117,84 + encargos 187,50 + fee 62,50. Frete/retirada ainda não lançado. Itens sem teste e sem garantia.'),
('GYN-168', 'LOTE 168 - GOIÂNIA-GO', '168', 'Superbid Exchange', 'Evento 799023', 'Goiânia/GO', 'Pago', null, 0, 0, 0,
 'Pago. 3 flashes Meike (2 sem caixa) + 1 headset Logitech. Preencher valor do arremate e frete.')
on conflict (id) do nothing;

-- Produtos + entrada de estoque
with novos (sku, lote_id, descricao, marca, voltagem, categoria, preco_venda, obs, qtd) as (values
  ('JUN186-001', 'JUN-186', 'Escova Rotativa Britânia BER20PD 1300W', 'Britânia', 'Bivolt', 'Beleza & Saúde', 129.00, '128,65', 1),
  ('JUN186-002', 'JUN-186', 'Escova Secadora Britânia Soft BEC07 Rosa', 'Britânia', 'Bivolt', 'Beleza & Saúde', 98.99, null, 2),
  ('JUN186-003', 'JUN-186', 'Ferro a Vapor Britânia BFV07 210ml Antiaderente', 'Britânia', '110V', 'Portáteis', 59.99, null, 2),
  ('JUN186-004', 'JUN-186', 'Secador Britânia BSC2200 2100W', 'Britânia', 'Bivolt', 'Beleza & Saúde', 99.99, null, 1),
  ('JUN186-005', 'JUN-186', 'Ferro a Vapor Cadence IRO210', 'Cadence', '220V', 'Portáteis', 59.99, null, 1),
  ('JUN186-006', 'JUN-186', 'Escova Rotativa Gama Eleganza Plus', 'Gama Italy', 'Bivolt', 'Beleza & Saúde', 199.99, null, 1),
  ('JUN186-007', 'JUN-186', 'Escova Secadora Gama Babosa Brush 3D', 'Gama Italy', 'Bivolt', 'Beleza & Saúde', 139.99, null, 1),
  ('JUN186-008', 'JUN-186', 'Escova Secadora Gama Eleganza Plus 1300W Preta', 'Gama Italy', 'Bivolt', 'Beleza & Saúde', 128.99, null, 1),
  ('JUN186-009', 'JUN-186', 'Máquina de Corte Gama GM Master SH', 'Gama Italy', '110V', 'Beleza & Saúde', 54.99, null, 1),
  ('JUN186-010', 'JUN-186', 'Máquina de Corte Gama GM Master SH', 'Gama Italy', '220V', 'Beleza & Saúde', 199.99, null, 2),
  ('JUN186-011', 'JUN-186', 'Prancha Gama Elegance LED Keration Pro Rosé', 'Gama Italy', 'Bivolt', 'Beleza & Saúde', 199.99, null, 2),
  ('JUN186-012', 'JUN-186', 'Prancha Gama Eleganza Plus XL', 'Gama Italy', 'Bivolt', 'Beleza & Saúde', 99.99, null, 2),
  ('JUN186-013', 'JUN-186', 'Secador Gama Marula Ceramic Ion 2000W', 'Gama Italy', 'Bivolt', 'Beleza & Saúde', 139.99, null, 1),
  ('JUN186-014', 'JUN-186', 'Aparador de Pelos Philco 8 em 1 PAP16', 'Philco', 'Bivolt', 'Beleza & Saúde', 99.99, null, 1),
  ('JUN186-015', 'JUN-186', 'Depilador Philco Aqua Deluxe PDP01R', 'Philco', 'Bivolt', 'Beleza & Saúde', 129.99, null, 2),
  ('JUN186-016', 'JUN-186', 'Escova Modeladora Philco PEC17A Cerâmica', 'Philco', 'Bivolt', 'Beleza & Saúde', 119.99, null, 2),
  ('JUN186-017', 'JUN-186', 'Escova Secadora Philco PES19SG Prata', 'Philco', 'Bivolt', 'Beleza & Saúde', 149.99, null, 3),
  ('JUN186-018', 'JUN-186', 'Escova Secadora Philco PES33A 1300W Preto/Dourado', 'Philco', 'Bivolt', 'Beleza & Saúde', 129.99, null, 3),
  ('JUN186-019', 'JUN-186', 'Escova Secadora Philco Soft Beauty Cherry PEC13', 'Philco', 'Bivolt', 'Beleza & Saúde', 119.99, null, 1),
  ('JUN186-020', 'JUN-186', 'Ferro a Vapor Philco PFV70 320ml Base Cerâmica', 'Philco', '110V', 'Portáteis', 119.99, null, 1),
  ('JUN186-021', 'JUN-186', 'Modelador Philco PEC15', 'Philco', 'Bivolt', 'Beleza & Saúde', 69.99, null, 1),
  ('JUN186-022', 'JUN-186', 'Máquina de Corte Philco PCR04 Preto/Cromado', 'Philco', '110V', 'Beleza & Saúde', 69.99, null, 5),
  ('JUN186-023', 'JUN-186', 'Aparador Multigroom Philips MG3711/15', 'Philips', 'Bivolt', 'Beleza & Saúde', 389.99, null, 2),
  ('JUN186-024', 'JUN-186', 'Aparador Multigroom Philips MG3721/77', 'Philips', 'Bivolt', 'Beleza & Saúde', 319.99, '1 un. marcada como incompleta', 2),
  ('JUN186-025', 'JUN-186', 'Aparador Multigroom Philips MG3911/15', 'Philips', 'Bivolt', 'Beleza & Saúde', 119.99, null, 3),
  ('JUN186-026', 'JUN-186', 'Aparador Philips OneBlade QP1424', 'Philips', 'Bivolt', 'Beleza & Saúde', 129.99, null, 8),
  ('JUN186-027', 'JUN-186', 'Aparador Philips OneBlade QP2724/10', 'Philips', 'Bivolt', 'Beleza & Saúde', 169.99, null, 1),
  ('JUN186-028', 'JUN-186', 'Escova Oval Taiff Easy Lilás', 'Taiff', '220V', 'Beleza & Saúde', 159.99, null, 2),
  ('JUN186-029', 'JUN-186', 'Escova Oval Taiff Easy Verde', 'Taiff', '220V', 'Beleza & Saúde', 129.99, null, 1),
  ('JUN186-030', 'JUN-186', 'Modelador Taiff Curves Preto', 'Taiff', 'Bivolt', 'Beleza & Saúde', 169.99, null, 1),
  ('JUN186-031', 'JUN-186', 'Prancha Taiff Ceramic', 'Taiff', 'Bivolt', 'Beleza & Saúde', 99.99, null, 2),
  ('JUN186-032', 'JUN-186', 'Prancha Taiff Style Black', 'Taiff', 'Bivolt', 'Beleza & Saúde', 199.99, null, 1),
  ('JUN186-033', 'JUN-186', 'Prancha Taiff Style Pro Titanium', 'Taiff', 'Bivolt', 'Beleza & Saúde', 209.99, null, 2),
  ('JUN186-034', 'JUN-186', 'Conjunto de Panelas Tramontina Turim Cinza 10 peças', 'Tramontina', null, 'Utilidades Domésticas', 319.99, null, 1),
  ('JUN186-035', 'JUN-186', 'Máquina de Corte Wahl Easy Cut Preta', 'Wahl', '220V', 'Beleza & Saúde', 89.99, null, 1),
  ('JUN186-036', 'JUN-186', 'Máquina de Corte Wahl Quick Cut', 'Wahl', '110V', 'Beleza & Saúde', 219.99, null, 1),
  ('GYN168-001', 'GYN-168', 'Flash Profissional Meike', 'Meike', null, 'Câmeras & Acessórios', 889.99, '2 un. sem caixa', 3),
  ('GYN168-002', 'GYN-168', 'Headset Logitech H390 USB', 'Logitech', 'USB', 'Informática', 149.99, null, 1)
),
ins as (
  insert into public.produtos (sku, lote_id, descricao, marca, voltagem, categoria, preco_venda, obs, condicao)
  select sku, lote_id, descricao, marca, voltagem, categoria, preco_venda, obs, 'Não testado' from novos
  on conflict (sku) do nothing
  returning id, sku
)
insert into public.movimentos (produto_id, tipo, qtd, obs)
select ins.id, 'entrada', novos.qtd, 'Importado da planilha' from ins join novos using (sku);

select lote_id, count(*) as produtos, sum(qtd_atual) as unidades from public.produtos group by lote_id order by lote_id;
