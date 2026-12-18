-- =====================================================================
-- AP IMPORTADOS: lotes já comprados (186 Jundiaí e 168 Goiânia)
-- Rode DEPOIS do schema.sql. Os produtos entram pelo app, aba Importar,
-- colando a planilha do Google (a coluna SKU já vem junto).
-- =====================================================================
insert into public.lotes (id, nome, numero, leilao, evento, local, status, data_compra, valor_arremate, taxas, frete, obs) values
('JUN-186', 'LOTE 186 - JUNDIAÍ-SP', '186', 'Superbid Exchange', 'SB0029346', 'Jundiaí/SP', 'Pago', '2026-12-16', 2356.80, 367.84, 0,
 'Pago em 16/12/2026. Total R$ 2.724,64 = lote 2.356,80 + comissão 117,84 + encargos 187,50 + fee 62,50. Frete/retirada ainda não lançado. Itens sem teste e sem garantia.'),
('GYN-168', 'LOTE 168 - GOIÂNIA-GO', '168', 'Superbid Exchange', 'Evento 799023', 'Goiânia/GO', 'Pago', null, 0, 0, 0,
 'Pago. 3 flashes Meike (2 sem caixa) + 1 headset Logitech. Preencher valor do arremate e frete.')
on conflict (id) do nothing;
