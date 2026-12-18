"use client";

import { useParams, useRouter } from "next/navigation";
import { BarraRetorno, retorno, SeloPago } from "@/components/Retorno";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "@/components/Auth";
import { supabase, type LoteResumo } from "@/lib/supabase";
import { brl, casa, dataCurta, linkRastreio, naoChegou, previsao } from "@/lib/formato";
import { baixarCSV, liquido, useTaxaML } from "@/lib/dados";
import { ListaProdutos, type ProdutoComLote } from "@/components/ListaProdutos";
import { LoteForm } from "@/components/LoteForm";
import { ProdutoForm } from "@/components/ProdutoForm";

export function DetalheLote() {
  const params = useParams<{ id: string }>();
  const id = decodeURIComponent(params.id);
  const router = useRouter();
  const { perfil } = useAuth();
  const taxa = useTaxaML();
  const [l, setL] = useState<LoteResumo | null | undefined>(undefined);
  const [itens, setItens] = useState<ProdutoComLote[]>([]);
  const [busca, setBusca] = useState("");
  const [modo, setModo] = useState<"" | "editar" | "produto">("");

  const carregar = useCallback(async () => {
    const { data } = await supabase.from("lotes_resumo").select("*").eq("id", id).maybeSingle();
    setL((data as LoteResumo) ?? null);
    const lista: ProdutoComLote[] = [];
    for (let de = 0; ; de += 1000) {
      const { data: p } = await supabase.from("produtos").select("*").eq("lote_id", id).order("sku").range(de, de + 999);
      lista.push(...((p as ProdutoComLote[]) ?? []));
      if (!p || p.length < 1000) break;
    }
    setItens(lista);
  }, [id]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  const filtrados = useMemo(
    () => itens.filter((p) => casa(busca, p.descricao, p.sku, p.marca, p.modelo, p.categoria, p.voltagem, p.localizacao)),
    [itens, busca],
  );

  if (l === undefined) return null;
  if (l === null) return <div className="card">Lote não encontrado.</div>;

  const lucroEst = l.liquido_recebido + l.liquido_estimado_estoque - l.custo_total;
  const falta = Math.max(0, l.custo_total - l.liquido_recebido);

  function exportar() {
    const cab = ["SKU", "Produto", "Marca", "Modelo", "Voltagem", "Categoria", "Condição", "Situação", "Qtd inicial", "Qtd em estoque",
      "Preço de venda (R$)", "Líquido un. (R$)", "Líquido total estoque (R$)", "Custo rateado un. (R$)", "Onde está", "Anúncio", "Obs."];
    const linhas = itens.map((p) => {
      const liq = liquido(p.preco_venda, taxa);
      return [p.sku, p.descricao, p.marca, p.modelo, p.voltagem, p.categoria, p.condicao, p.status, p.qtd_inicial, p.qtd_atual,
        p.preco_venda, liq != null ? Math.round(liq * 100) / 100 : null, liq != null ? Math.round(liq * p.qtd_atual * 100) / 100 : null,
        l!.custo_unit != null ? Math.round(l!.custo_unit * 100) / 100 : null, p.localizacao, p.anuncio, p.obs];
    });
    baixarCSV(`${l!.nome || l!.id}.csv`, [cab, ...linhas]);
  }

  async function apagar() {
    if (!confirm(`Apagar o lote ${l!.nome}? Os produtos ficam, mas sem lote.`)) return;
    await supabase.from("lotes").delete().eq("id", l!.id);
    router.replace("/lotes");
  }

  return (
    <div>
      <button onClick={() => router.push("/lotes")} className="text-sm text-[var(--mut)]">← Lotes</button>

      {modo === "editar" ? (
        <div className="mt-2">
          <LoteForm lote={l} aoCancelar={() => setModo("")}
            aoSalvar={(novoId) => { setModo(""); if (novoId !== l.id) router.replace(`/lotes/${encodeURIComponent(novoId)}`); else carregar(); }} />
          {perfil?.papel === "admin" && <button className="mt-3 text-sm text-[var(--bad)] underline" onClick={apagar}>Apagar lote</button>}
        </div>
      ) : (
        <div className={`card mt-2 ${retorno(l)?.pago ? "border-2 border-[var(--ok)]" : ""}`}>
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg font-bold">{l.nome}</h1>
                {retorno(l)?.pago && <SeloPago />}
              </div>
              <div className="text-xs text-[var(--mut)]">
                {[l.id, l.status, l.leilao, l.evento, l.local, l.data_compra ? dataCurta(l.data_compra) : null].filter(Boolean).join(" · ")}
              </div>
            </div>
            <button className="text-sm underline" onClick={() => setModo("editar")}>Editar</button>
          </div>
          {naoChegou(l) && (
            <div className="mt-3 rounded-xl border-2 border-dashed border-[var(--acc)] p-3 text-sm">
              <div className="font-bold">🚚 {l.status}</div>
              <div className={previsao(l.previsao_chegada).atrasado ? "font-semibold text-[var(--bad)]" : "text-[var(--mut)]"}>{previsao(l.previsao_chegada).txt}</div>
              {l.rastreio && (
                <div className="mt-1">Rastreio: {linkRastreio(l.rastreio)
                  ? <a className="font-medium underline" href={linkRastreio(l.rastreio)!} target="_blank" rel="noreferrer">{l.rastreio}</a>
                  : l.rastreio}</div>
              )}
              <button className="btn mt-2 w-full py-2" onClick={async () => {
                await supabase.from("lotes").update({ status: "Em venda" }).eq("id", l.id);
                carregar();
              }}>✓ Chegou! Marcar como “Em venda”</button>
            </div>
          )}
          <BarraRetorno l={l} grande />
          <div className="mt-4 grid grid-cols-3 gap-y-3 text-center text-sm">
            <Info r="Em estoque" v={`${l.em_estoque} / ${l.unidades}`} />
            <Info r="Vendidas" v={String(l.vendidas)} />
            <Info r="Produtos" v={String(l.produtos)} />
            <Info r="Custo total" v={brl(l.custo_total)} />
            <Info r="Custo / un." v={brl(l.custo_unit)} />
            <Info r="Vendido (bruto)" v={brl(l.vendido_bruto)} />
            <Info r="Recebido (líq.)" v={brl(l.liquido_recebido)} />
            <Info r="Lucro realizado" v={brl(l.lucro_realizado)} cor={l.lucro_realizado >= 0 ? "text-[var(--ok)]" : "text-[var(--bad)]"} />
            <Info r="A receber (est.)" v={brl(l.liquido_estimado_estoque)} />
            <Info r="Falta p/ empatar" v={brl(falta)} />
            <Info r="Lucro final est." v={brl(lucroEst)} cor={lucroEst >= 0 ? "text-[var(--ok)]" : "text-[var(--bad)]"} />
          </div>
          {l.obs && <p className="mt-3 whitespace-pre-line text-xs text-[var(--mut)]">{l.obs}</p>}
        </div>
      )}

      <div className="mt-3 grid grid-cols-2 gap-2">
        <button className="btn" onClick={() => setModo(modo === "produto" ? "" : "produto")}>+ Produto</button>
        <button className="btn-sec" onClick={exportar} disabled={itens.length === 0}>Baixar planilha</button>
        <button className="btn-sec col-span-2" onClick={() => router.push(`/lotes/${encodeURIComponent(l.id)}/etiquetas`)} disabled={itens.length === 0}>
          Imprimir etiquetas QR
        </button>
      </div>

      {modo === "produto" && (
        <div className="mt-3">
          <ProdutoForm loteInicial={l.id} aoCancelar={() => setModo("")} aoSalvar={() => { setModo(""); carregar(); }} />
        </div>
      )}

      <input className="campo mt-4" type="search" placeholder="Buscar neste lote" value={busca} onChange={(e) => setBusca(e.target.value)} />
      <div className="mt-3">
        {filtrados.length === 0 ? (
          <div className="card text-sm text-[var(--mut)]">{itens.length === 0 ? "Nenhum produto ainda. Use + Produto ou a aba Importar." : "Nada encontrado."}</div>
        ) : (
          <ListaProdutos itens={filtrados} mostrarLote={false} />
        )}
      </div>
    </div>
  );
}

function Info({ r, v, cor = "" }: { r: string; v: string; cor?: string }) {
  return (
    <div>
      <div className="text-[11px] text-[var(--mut)]">{r}</div>
      <div className={`font-semibold ${cor}`}>{v}</div>
    </div>
  );
}
