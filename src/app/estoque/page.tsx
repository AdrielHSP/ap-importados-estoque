"use client";

import { useEffect, useMemo, useState } from "react";
import { supabase, type LoteResumo } from "@/lib/supabase";
import { brl, casa, naoChegou } from "@/lib/formato";
import { liquido, useTaxaML } from "@/lib/dados";
import { ListaProdutos, type ProdutoComLote } from "@/components/ListaProdutos";

type Totais = { unidades: number; itens: number; venda: number; semPreco: number; custo: number };

function somar(itens: ProdutoComLote[], custoUnit: Map<string, number>): Totais {
  const t: Totais = { unidades: 0, itens: 0, venda: 0, semPreco: 0, custo: 0 };
  for (const p of itens) {
    if (p.qtd_atual <= 0) continue;
    t.itens += 1;
    t.unidades += p.qtd_atual;
    if (p.preco_venda == null) t.semPreco += p.qtd_atual;
    else t.venda += p.qtd_atual * Number(p.preco_venda);
    t.custo += p.qtd_atual * ((p.lote_id ? custoUnit.get(p.lote_id) : 0) ?? 0);
  }
  return t;
}

export default function EstoqueGeral() {
  const [itens, setItens] = useState<ProdutoComLote[] | null>(null);
  const [lotes, setLotes] = useState<LoteResumo[]>([]);
  const [busca, setBusca] = useState("");
  const [soEstoque, setSoEstoque] = useState(true);
  const taxa = useTaxaML();

  useEffect(() => {
    (async () => {
      const lista: ProdutoComLote[] = [];
      for (let de = 0; ; de += 1000) {
        const { data } = await supabase.from("produtos").select("*, lotes(nome)").order("descricao").range(de, de + 999);
        lista.push(...((data as ProdutoComLote[]) ?? []));
        if (!data || data.length < 1000) break;
      }
      setItens(lista);
    })();
    supabase.from("lotes_resumo").select("*").order("nome").then(({ data }) => setLotes((data as LoteResumo[]) ?? []));
  }, []);

  const custoUnit = useMemo(() => new Map(lotes.map((l) => [l.id, Number(l.custo_unit ?? 0)])), [lotes]);
  const longe = useMemo(() => new Set(lotes.filter(naoChegou).map((l) => l.id)), [lotes]);
  const geral = useMemo(() => somar((itens ?? []).filter((p) => !p.lote_id || !longe.has(p.lote_id)), custoUnit), [itens, custoUnit, longe]);
  const caminho = useMemo(() => somar((itens ?? []).filter((p) => p.lote_id && longe.has(p.lote_id)), custoUnit), [itens, custoUnit, longe]);
  const porLote = useMemo(
    () => lotes
      .map((l) => ({ l, t: somar((itens ?? []).filter((p) => p.lote_id === l.id), custoUnit) }))
      .filter(({ t }) => t.unidades > 0),
    [lotes, itens, custoUnit],
  );
  const filtrados = useMemo(
    () => (itens ?? [])
      .filter((p) => !soEstoque || p.qtd_atual > 0)
      .filter((p) => casa(busca, p.descricao, p.sku, p.marca, p.modelo, p.categoria, p.voltagem, p.lote_id, p.lotes?.nome)),
    [itens, busca, soEstoque],
  );
  const valorFiltrado = filtrados.reduce((s, p) => s + Math.max(p.qtd_atual, 0) * Number(p.preco_venda ?? 0), 0);
  const liq = liquido(geral.venda, taxa) ?? 0;

  return (
    <div>
      <h1 className="text-xl font-bold">ESTOQUE GERAL</h1>

      <div className="card mt-3 bg-[var(--pri)] text-white">
        <div className="text-xs opacity-80">Valor total do estoque (preço de venda)</div>
        <div className="mt-1 text-3xl font-bold">{itens ? brl(geral.venda) : "…"}</div>
        <div className="mt-1 text-xs opacity-80">{geral.unidades} unidades · {geral.itens} produtos em estoque</div>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-3">
        <div className="card">
          <div className="text-[11px] text-[var(--mut)]">Líquido estimado (após taxa ML {Math.round(taxa * 100)}%)</div>
          <div className="mt-1 text-lg font-bold">{brl(liq)}</div>
        </div>
        <div className="card">
          <div className="text-[11px] text-[var(--mut)]">Custo do que está parado</div>
          <div className="mt-1 text-lg font-bold">{brl(geral.custo)}</div>
        </div>
      </div>
      {caminho.unidades > 0 && (
        <div className="card mt-3 border-2 border-dashed border-[var(--acc)] text-sm">
          🚚 <b>{brl(caminho.venda)}</b> ainda a caminho ({caminho.unidades} un.). Entra no total quando o lote chegar.
        </div>
      )}
      {geral.semPreco > 0 && (
        <p className="mt-2 text-xs text-[var(--bad)]">{geral.semPreco} un. sem preço de venda não entram no total.</p>
      )}

      {porLote.length > 0 && (
        <ul className="card mt-3 divide-y divide-[var(--borda)] p-0">
          {porLote.map(({ l, t }) => (
            <li key={l.id} className="flex items-center justify-between gap-2 px-4 py-2.5 text-sm">
              <span className="min-w-0">
                <span className="block truncate font-medium">{naoChegou(l) ? "🚚 " : ""}{l.nome}</span>
                <span className="text-xs text-[var(--mut)]">{t.unidades} un.</span>
              </span>
              <span className="shrink-0 font-semibold">{brl(t.venda)}</span>
            </li>
          ))}
        </ul>
      )}

      <h2 className="mt-5 font-semibold">Todos os produtos</h2>
      <input className="campo mt-2" type="search" placeholder="Filtrar por nome, marca, SKU ou lote"
        value={busca} onChange={(e) => setBusca(e.target.value)} />
      <div className="mt-2 flex items-center justify-between text-sm text-[var(--mut)]">
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={soEstoque} onChange={(e) => setSoEstoque(e.target.checked)} /> Só o que tem em estoque
        </label>
        {itens && <span>{filtrados.length} itens · {brl(valorFiltrado)}</span>}
      </div>
      <div className="mt-3">
        {itens === null ? null : filtrados.length === 0 ? (
          <div className="card text-sm text-[var(--mut)]">Nada encontrado.</div>
        ) : (
          <ListaProdutos itens={filtrados} />
        )}
      </div>
    </div>
  );
}
