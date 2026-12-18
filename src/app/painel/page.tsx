"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { supabase, type Movimento, type Produto } from "@/lib/supabase";
import { brl, semAnuncio } from "@/lib/formato";
import { ListaProdutos, type ProdutoComLote } from "@/components/ListaProdutos";
import { Calculadora } from "@/components/Calculadora";

const ABAS = [
  { id: "mes", rotulo: "Resumo do mês" },
  { id: "encalhados", rotulo: "Encalhados" },
  { id: "anuncio", rotulo: "Sem anúncio" },
  { id: "calc", rotulo: "Calculadora" },
] as const;
type Aba = (typeof ABAS)[number]["id"];

export default function Painel() {
  const [aba, setAba] = useState<Aba>("mes");
  useEffect(() => {
    const ler = () => {
      const h = window.location.hash.slice(1);
      if (ABAS.some((a) => a.id === h)) setAba(h as Aba);
    };
    ler();
    window.addEventListener("hashchange", ler);
    return () => window.removeEventListener("hashchange", ler);
  }, []);
  function trocar(a: Aba) {
    setAba(a);
    history.replaceState(null, "", `#${a}`);
  }

  return (
    <div>
      <h1 className="text-xl font-bold">Painel</h1>
      <div className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1">
        {ABAS.map((a) => (
          <button key={a.id} onClick={() => trocar(a.id)}
            className={`shrink-0 rounded-full px-4 py-2 text-sm font-medium ${aba === a.id ? "bg-[var(--pri)] text-white" : "bg-[var(--card)] text-[var(--mut)]"}`}>
            {a.rotulo}
          </button>
        ))}
      </div>
      <div className="mt-3">
        {aba === "mes" && <ResumoMes />}
        {aba === "encalhados" && <Encalhados />}
        {aba === "anuncio" && <SemAnuncioLista />}
        {aba === "calc" && <div className="card"><h2 className="font-semibold">Calculadora de preço</h2><Calculadora /></div>}
      </div>
    </div>
  );
}

/* ---------- Resumo do mês ---------- */

type Venda = Pick<Movimento, "qtd" | "preco_unit" | "liquido_unit" | "custo_unit" | "criado_em" | "produto_id"> & {
  produtos: Pick<Produto, "descricao" | "sku"> | null;
};
const mesDe = (iso: string) => new Date(iso).toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" }).slice(0, 7);
const nomeMes = (m: string) => {
  const [a, mm] = m.split("-").map(Number);
  const n = new Date(a, mm - 1, 15).toLocaleDateString("pt-BR", { month: "short" }).replace(".", "");
  return `${n}/${String(a).slice(2)}`;
};

function ResumoMes() {
  const [vendas, setVendas] = useState<Venda[] | null>(null);
  const [mes, setMes] = useState(mesDe(new Date().toISOString()));

  useEffect(() => {
    (async () => {
      const lista: Venda[] = [];
      for (let de = 0; ; de += 1000) {
        const { data } = await supabase.from("movimentos")
          .select("qtd, preco_unit, liquido_unit, custo_unit, criado_em, produto_id, produtos(descricao, sku)")
          .in("tipo", ["venda_ml", "venda_direta"]).order("criado_em").range(de, de + 999);
        lista.push(...((data as unknown as Venda[]) ?? []));
        if (!data || data.length < 1000) break;
      }
      setVendas(lista);
    })();
  }, []);

  const meses = useMemo(() => {
    const m = new Map<string, { un: number; bruto: number; liq: number; lucro: number }>();
    // últimos 6 meses sempre aparecem, mesmo zerados
    const d = new Date();
    for (let i = 5; i >= 0; i--) m.set(mesDe(new Date(d.getFullYear(), d.getMonth() - i, 15).toISOString()), { un: 0, bruto: 0, liq: 0, lucro: 0 });
    for (const v of vendas ?? []) {
      const k = mesDe(v.criado_em);
      const t = m.get(k) ?? { un: 0, bruto: 0, liq: 0, lucro: 0 };
      const q = -v.qtd;
      t.un += q;
      t.bruto += q * Number(v.preco_unit ?? 0);
      t.liq += q * Number(v.liquido_unit ?? 0);
      t.lucro += q * (Number(v.liquido_unit ?? 0) - Number(v.custo_unit ?? 0));
      m.set(k, t);
    }
    return [...m.entries()].sort(([a], [b]) => a.localeCompare(b)).slice(-12);
  }, [vendas]);

  const atual = meses.find(([k]) => k === mes)?.[1] ?? { un: 0, bruto: 0, liq: 0, lucro: 0 };
  const i = meses.findIndex(([k]) => k === mes);
  const anterior = i > 0 ? meses[i - 1][1] : null;
  const maxLiq = Math.max(1, ...meses.map(([, t]) => Math.max(t.liq, 0)));
  const top = useMemo(() => {
    const m = new Map<string, { nome: string; un: number; lucro: number }>();
    for (const v of vendas ?? []) {
      if (mesDe(v.criado_em) !== mes) continue;
      const t = m.get(v.produto_id) ?? { nome: v.produtos?.descricao ?? "Produto", un: 0, lucro: 0 };
      t.un += -v.qtd;
      t.lucro += -v.qtd * (Number(v.liquido_unit ?? 0) - Number(v.custo_unit ?? 0));
      m.set(v.produto_id, t);
    }
    return [...m.entries()].sort(([, a], [, b]) => b.un - a.un || b.lucro - a.lucro).slice(0, 5);
  }, [vendas, mes]);

  if (vendas === null) return null;
  const variacao = anterior && anterior.liq > 0 ? Math.round(((atual.liq - anterior.liq) / anterior.liq) * 100) : null;

  return (
    <div className="flex flex-col gap-3">
      <div className="card">
        <div className="flex h-36 items-end gap-2">
          {meses.map(([k, t]) => (
            <button key={k} onClick={() => setMes(k)} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
              <span className="text-[10px] text-[var(--mut)]">{t.liq > 0 ? Math.round(t.liq) : ""}</span>
              <span className={`w-full max-w-10 rounded-t-md ${k === mes ? "bg-[var(--acc)]" : "bg-[var(--borda)]"}`}
                style={{ height: `${Math.max(3, (Math.max(t.liq, 0) / maxLiq) * 100)}%` }} />
              <span className={`text-[11px] ${k === mes ? "font-bold" : "text-[var(--mut)]"}`}>{nomeMes(k)}</span>
            </button>
          ))}
        </div>
        <p className="mt-2 text-center text-[11px] text-[var(--mut)]">Líquido recebido por mês. Toque num mês pra ver os detalhes.</p>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <Caixinha r={`Vendidas em ${nomeMes(mes)}`} v={`${atual.un} un.`} />
        <Caixinha r="Vendido (bruto)" v={brl(atual.bruto)} />
        <Caixinha r="Líquido recebido" v={brl(atual.liq)} extra={variacao != null ? `${variacao >= 0 ? "▲" : "▼"} ${Math.abs(variacao)}% vs mês anterior` : undefined} />
        <Caixinha r="Lucro" v={brl(atual.lucro)} cor={atual.lucro >= 0 ? "text-[var(--ok)]" : "text-[var(--bad)]"} />
      </div>

      <div className="card">
        <h2 className="font-semibold">Mais vendidos em {nomeMes(mes)}</h2>
        {top.length === 0 ? <p className="mt-2 text-sm text-[var(--mut)]">Nenhuma venda nesse mês.</p> : (
          <ol className="mt-2 flex flex-col gap-1.5 text-sm">
            {top.map(([id, t], n) => (
              <li key={id}>
                <Link href={`/produtos/${id}`} className="flex items-center gap-2">
                  <span className="w-5 text-[var(--mut)]">{n + 1}.</span>
                  <span className="min-w-0 flex-1 truncate">{t.nome}</span>
                  <span className="shrink-0 text-xs text-[var(--mut)]">{t.un} un. · {brl(t.lucro)}</span>
                </Link>
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}

function Caixinha({ r, v, cor = "", extra }: { r: string; v: string; cor?: string; extra?: string }) {
  return (
    <div className="card p-3">
      <div className="text-xs text-[var(--mut)]">{r}</div>
      <div className={`mt-0.5 text-lg font-bold ${cor}`}>{v}</div>
      {extra && <div className="text-[11px] text-[var(--mut)]">{extra}</div>}
    </div>
  );
}

/* ---------- Encalhados ---------- */

type Giro = { id: string; parado_desde: string; ultima_venda: string | null };

function Encalhados() {
  const [itens, setItens] = useState<(ProdutoComLote & { dias: number; vendeu: boolean })[] | null>(null);
  const [erro, setErro] = useState("");
  const [corte, setCorte] = useState(30);

  useEffect(() => {
    (async () => {
      const { data: g, error } = await supabase.from("produtos_giro").select("id, parado_desde, ultima_venda").gt("qtd_atual", 0);
      if (error) return setErro("Falta rodar o arquivo supabase/novidades.sql no Supabase.");
      const giro = new Map((g as Giro[]).map((x) => [x.id, x]));
      const { data } = await supabase.from("produtos").select("*, lotes(nome)").gt("qtd_atual", 0);
      const agora = Date.now();
      setItens(((data as ProdutoComLote[]) ?? []).map((p) => {
        const x = giro.get(p.id);
        const desde = x?.parado_desde ?? p.criado_em;
        return { ...p, dias: Math.floor((agora - new Date(desde).getTime()) / 86400000), vendeu: Boolean(x?.ultima_venda) };
      }).sort((a, b) => b.dias - a.dias));
    })();
  }, []);

  if (erro) return <div className="card text-sm text-[var(--bad)]">{erro}</div>;
  if (itens === null) return null;
  const lista = itens.filter((p) => p.dias >= corte);
  const parado = lista.reduce((s, p) => s + p.qtd_atual * Number(p.preco_venda ?? 0), 0);
  const faixas = [30, 60, 90].map((d) => ({ d, n: itens.filter((p) => p.dias >= d).length }));

  return (
    <div>
      <div className="grid grid-cols-3 gap-2">
        {faixas.map(({ d, n }) => (
          <button key={d} onClick={() => setCorte(d)}
            className={`card p-3 text-center ${corte === d ? "ring-2 ring-[var(--acc)]" : ""}`}>
            <div className={`text-2xl font-bold ${n > 0 ? (d >= 90 ? "text-[var(--bad)]" : "text-[var(--acc-txt)]") : ""}`}>{n}</div>
            <div className="text-[11px] text-[var(--mut)]">+{d} dias parado</div>
          </button>
        ))}
      </div>
      <p className="mt-3 text-sm text-[var(--mut)]">
        {lista.length === 0 ? `Nenhum produto parado há mais de ${corte} dias. 👏` :
          `${lista.length} produto(s) sem vender há ${corte}+ dias, ${brl(parado)} parados em estoque. Conta a partir da última venda (ou da entrada, se nunca vendeu).`}
      </p>
      {lista.length > 0 && (
        <ul className="card mt-2 divide-y divide-[var(--borda)] p-0">
          {lista.map((p) => (
            <li key={p.id}>
              <Link href={`/produtos/${p.id}`} className="flex items-center gap-3 px-4 py-3">
                <span className={`w-12 shrink-0 text-center text-sm font-bold ${p.dias >= 90 ? "text-[var(--bad)]" : "text-[var(--acc-txt)]"}`}>{p.dias}d</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{p.descricao}</span>
                  <span className="block truncate text-xs text-[var(--mut)]">
                    {[p.sku, `${p.qtd_atual} un.`, brl(p.preco_venda), p.vendeu ? "já vendeu antes" : "nunca vendeu"].join(" · ")}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/* ---------- Sem anúncio ---------- */

function SemAnuncioLista() {
  const [itens, setItens] = useState<ProdutoComLote[] | null>(null);
  useEffect(() => {
    supabase.from("produtos").select("*, lotes(nome)").gt("qtd_atual", 0).order("descricao")
      .then(({ data }) => setItens(((data as ProdutoComLote[]) ?? []).filter(semAnuncio)));
  }, []);
  if (itens === null) return null;
  const valor = itens.reduce((s, p) => s + p.qtd_atual * Number(p.preco_venda ?? 0), 0);
  return (
    <div>
      <p className="text-sm text-[var(--mut)]">
        {itens.length === 0 ? "Tudo que tem em estoque está anunciado. 🎉" :
          <><b className="text-[var(--bad)]">{itens.length} produto(s)</b> com estoque e sem anúncio ({brl(valor)} parados). Toque num produto e cole o MLB ou o link do anúncio.</>}
      </p>
      {itens.length > 0 && <div className="mt-2"><ListaProdutos itens={itens} /></div>}
    </div>
  );
}
