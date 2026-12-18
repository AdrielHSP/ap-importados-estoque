"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/components/Auth";
import { supabase, type LoteResumo, type Movimento, type Perfil, type Produto } from "@/lib/supabase";
import { brl, dataHora, semAnuncio, TIPOS } from "@/lib/formato";
import { liquido, useTaxaML } from "@/lib/dados";
import { MovimentoForm } from "@/components/MovimentoForm";
import { ProdutoForm } from "@/components/ProdutoForm";
import { Foto } from "@/components/Foto";
import { AvisoSemAnuncio } from "@/components/SemAnuncio";
import { Calculadora } from "@/components/Calculadora";

type Mov = Movimento & { perfis: Pick<Perfil, "nome"> | null };

export function DetalheProduto() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { perfil } = useAuth();
  const taxa = useTaxaML();
  const [p, setP] = useState<Produto | null | undefined>(undefined);
  const [lote, setLote] = useState<LoteResumo | null>(null);
  const [movs, setMovs] = useState<Mov[]>([]);
  const [modo, setModo] = useState<"" | "entrada" | "baixa" | "editar">("");
  const [ok, setOk] = useState("");

  const carregar = useCallback(async () => {
    const { data } = await supabase.from("produtos").select("*").eq("id", id).maybeSingle();
    setP((data as Produto) ?? null);
    if (data?.lote_id) {
      const { data: l } = await supabase.from("lotes_resumo").select("*").eq("id", data.lote_id).maybeSingle();
      setLote((l as LoteResumo) ?? null);
    }
    const { data: m } = await supabase.from("movimentos").select("*, perfis(nome)").eq("produto_id", id).order("criado_em", { ascending: false });
    setMovs((m as Mov[]) ?? []);
  }, [id]);

  useEffect(() => {
    carregar();
    if (window.location.hash === "#baixa") setModo("baixa");
  }, [carregar]);

  if (p === undefined) return null;
  if (p === null) return <div className="card">Produto não encontrado. <Link href="/produtos" className="underline">Voltar</Link></div>;

  function feito(msg: string) {
    setModo("");
    setOk(msg);
    setTimeout(() => setOk(""), 2500);
    carregar();
  }

  async function desfazer(m: Mov) {
    if (!confirm(`Desfazer "${TIPOS[m.tipo].rotulo}" de ${Math.abs(m.qtd)}?`)) return;
    await supabase.from("movimentos").delete().eq("id", m.id);
    carregar();
  }

  async function apagar() {
    if (!confirm(`Apagar "${p!.descricao}" e todo o histórico dele?`)) return;
    await supabase.from("produtos").delete().eq("id", p!.id);
    router.replace(p!.lote_id ? `/lotes/${encodeURIComponent(p!.lote_id)}` : "/produtos");
  }

  const custo = lote?.custo_unit ?? null;
  const liq = liquido(p.preco_venda, taxa);

  return (
    <div>
      <button onClick={() => router.back()} className="text-sm text-[var(--mut)]">← Voltar</button>

      <div className="card mt-2">
        <div className="-mx-1 -mt-1 mb-3">
          <Foto produtoId={p.id} url={p.foto_url} aoMudar={(foto_url) => setP({ ...p, foto_url })} />
        </div>
        <div className="text-xs text-[var(--mut)]">{p.sku ?? "Sem SKU"}{p.lote_id && <> · <Link className="underline" href={`/lotes/${encodeURIComponent(p.lote_id)}`}>{lote?.nome ?? p.lote_id}</Link></>}</div>
        <h1 className="mt-1 text-lg font-bold leading-snug">{p.descricao}</h1>
        <div className="mt-1 text-sm text-[var(--mut)]">{[p.marca, p.modelo, p.voltagem, p.condicao, p.categoria].filter(Boolean).join(" · ")}</div>

        <div className="mt-4 flex items-end justify-between">
          <div>
            <div className="text-4xl font-bold">{p.qtd_atual}</div>
            <div className="text-xs text-[var(--mut)]">em estoque de {p.qtd_inicial} · {p.status}</div>
          </div>
          {p.localizacao && <div className="text-right text-sm"><div className="text-xs text-[var(--mut)]">Onde está</div>{p.localizacao}</div>}
        </div>

        <div className="mt-4 grid grid-cols-3 gap-2 text-center text-sm">
          <div><div className="text-xs text-[var(--mut)]">Preço venda</div>{brl(p.preco_venda)}</div>
          <div><div className="text-xs text-[var(--mut)]">Líquido est.</div>{brl(liq)}</div>
          <div><div className="text-xs text-[var(--mut)]">Custo rateado</div>{brl(custo)}</div>
        </div>
        {p.anuncio && (
          <div className="mt-3 text-sm">Anúncio: {/^https?:/.test(p.anuncio) ? <a className="underline" href={p.anuncio} target="_blank" rel="noreferrer">abrir</a> : p.anuncio}</div>
        )}
        {semAnuncio(p) && <AvisoSemAnuncio p={p} aoSalvar={() => feito("Anúncio salvo ✓")} />}
        {p.obs && <p className="mt-3 whitespace-pre-line text-sm text-[var(--mut)]">{p.obs}</p>}
      </div>

      {ok && <div className="card mt-3 bg-[var(--ok)]/15 text-sm font-medium">{ok}</div>}

      {modo === "" && (
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button className="btn py-3" disabled={p.qtd_atual === 0} onClick={() => setModo("baixa")}>− Dar baixa</button>
          <button className="btn-sec py-3" onClick={() => setModo("entrada")}>+ Entrada</button>
          <button className="btn-sec col-span-2" onClick={() => setModo("editar")}>Editar dados</button>
        </div>
      )}
      {(modo === "entrada" || modo === "baixa") && (
        <div className="mt-3">
          <MovimentoForm produto={p} modo={modo} custoUnit={custo} aoCancelar={() => setModo("")}
            aoSalvar={() => feito(modo === "baixa" ? "Baixa registrada ✓" : "Entrada registrada ✓")} />
        </div>
      )}
      {modo === "editar" && (
        <div className="mt-3">
          <ProdutoForm produto={p} aoSalvar={() => feito("Salvo ✓")} aoCancelar={() => setModo("")} />
          {perfil?.papel === "admin" && (
            <button className="mt-3 text-sm text-[var(--bad)] underline" onClick={apagar}>Apagar produto</button>
          )}
        </div>
      )}

      <details className="card mt-3">
        <summary className="cursor-pointer font-semibold">🧮 Calculadora de preço</summary>
        <Calculadora key={custo ?? "sem-custo"} custoInicial={custo} precoAtual={p.preco_venda}
          aoUsar={async (preco) => { await supabase.from("produtos").update({ preco_venda: preco }).eq("id", p.id); feito(`Preço atualizado pra ${brl(preco)} ✓`); }} />
      </details>

      <h2 className="titulo-secao">Histórico</h2>
      {movs.length === 0 ? (
        <div className="card text-sm text-[var(--mut)]">Sem movimentações.</div>
      ) : (
        <ul className="card divide-y divide-[var(--borda)] p-0">
          {movs.map((m) => (
            <li key={m.id} className="flex items-start gap-3 px-4 py-3">
              <span className={`w-9 text-right font-bold ${m.qtd > 0 ? "text-[var(--ok)]" : "text-[var(--bad)]"}`}>{m.qtd > 0 ? `+${m.qtd}` : m.qtd}</span>
              <div className="min-w-0 flex-1 text-sm">
                <div className="font-medium">{TIPOS[m.tipo]?.rotulo}</div>
                <div className="text-xs text-[var(--mut)]">
                  {[dataHora(m.criado_em), m.perfis?.nome,
                    m.preco_unit != null ? `vendido ${brl(m.preco_unit)}` : null,
                    m.liquido_unit != null ? `líq. ${brl(m.liquido_unit)}` : null,
                    m.liquido_unit != null && m.custo_unit != null ? `lucro ${brl((m.liquido_unit - m.custo_unit) * -m.qtd)}` : null,
                    m.pedido ? `pedido ${m.pedido}` : null].filter(Boolean).join(" · ")}
                </div>
                {m.obs && <div className="text-xs text-[var(--mut)]">{m.obs}</div>}
              </div>
              {perfil?.papel === "admin" && (
                <button className="text-xs text-[var(--mut)] underline" onClick={() => desfazer(m)}>desfazer</button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
