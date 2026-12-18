"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useAuth } from "@/components/Auth";
import { supabase, type LoteResumo, type Movimento, type Produto } from "@/lib/supabase";
import { brl, dataHora, naoChegou, semAnuncio, TIPOS } from "@/lib/formato";
import { CartaoLote } from "@/components/CartaoLote";

type MovComProduto = Movimento & { produtos: Pick<Produto, "id" | "descricao" | "sku"> | null };

export default function Inicio() {
  const { perfil } = useAuth();
  const [lotes, setLotes] = useState<LoteResumo[] | null>(null);
  const [movs, setMovs] = useState<MovComProduto[] | null>(null);
  const [pendentes, setPendentes] = useState(0);
  const [semAnun, setSemAnun] = useState<number | null>(null);

  useEffect(() => {
    if (perfil?.papel === "admin")
      supabase.from("perfis").select("id", { count: "exact", head: true }).eq("ativo", false)
        .then(({ count }) => setPendentes(count ?? 0));
  }, [perfil]);

  useEffect(() => {
    supabase.from("lotes_resumo").select("*").order("criado_em", { ascending: false })
      .then(({ data }) => setLotes((data as LoteResumo[]) ?? []));
    supabase.from("movimentos").select("*, produtos(id, descricao, sku)").order("criado_em", { ascending: false }).limit(8)
      .then(({ data }) => setMovs((data as MovComProduto[]) ?? []));
    supabase.from("produtos").select("qtd_atual, anuncio, status").gt("qtd_atual", 0)
      .then(({ data }) => setSemAnun((data ?? []).filter(semAnuncio).length));
  }, []);

  const todosAtivos = (lotes ?? []).filter((l) => l.status !== "Encerrado" && l.status !== "Avaliando");
  const aCaminho = todosAtivos.filter(naoChegou);
  const ativos = todosAtivos.filter((l) => !naoChegou(l));
  const soma = (f: (l: LoteResumo) => number) => ativos.reduce((t, l) => t + Number(f(l) || 0), 0);
  const primeiroNome = perfil?.nome?.split(" ")[0] || "";

  return (
    <div>
      <p className="text-lg">E aí{primeiroNome ? `, ${primeiroNome}` : ""}!</p>

      {pendentes > 0 && (
        <Link href="/admin" className="card mt-3 block border-l-4 border-[var(--acc)] text-sm">
          <b>{pendentes} pessoa(s)</b> pediram acesso ao app. Toque pra liberar ou recusar →
        </Link>
      )}

      <div className="mt-3 grid grid-cols-2 gap-2">
        <Numero rotulo="Unidades em estoque" valor={lotes ? String(soma((l) => l.em_estoque)) : "…"} />
        <Numero rotulo="Vendidas" valor={lotes ? String(soma((l) => l.vendidas)) : "…"} />
        <Numero rotulo="Vendido (bruto)" valor={lotes ? brl(soma((l) => l.vendido_bruto)) : "…"} />
        <Numero rotulo="Líquido recebido" valor={lotes ? brl(soma((l) => l.liquido_recebido)) : "…"} />
        <Numero rotulo="Lucro realizado" valor={lotes ? brl(soma((l) => l.lucro_realizado)) : "…"} />
        <Numero rotulo="Líquido a receber (est.)" valor={lotes ? brl(soma((l) => l.liquido_estimado_estoque)) : "…"} />
      </div>

      <div className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
        <Link href="/painel#mes" className="card p-3"><div className="text-xl">📊</div>Resumo do mês</Link>
        <Link href="/painel#encalhados" className="card p-3"><div className="text-xl">🐢</div>Encalhados</Link>
        <Link href="/painel#anuncio" className={`card p-3 ${semAnun ? "border-2 border-[var(--bad)] text-[var(--bad)]" : ""}`}>
          <div className="text-xl font-bold">{semAnun ?? "…"}</div>Sem anúncio
        </Link>
      </div>

      <Link href="/produtos" className="card mt-3 flex items-center gap-3 text-[var(--mut)]">
        <span className="text-lg">🔎</span> Buscar produto pra dar baixa…
      </Link>

      {aCaminho.length > 0 && (
        <>
          <h2 className="titulo-secao">🚚 Ainda não chegaram</h2>
          <ul className="flex flex-col gap-2">{aCaminho.map((l) => <CartaoLote key={l.id} l={l} />)}</ul>
        </>
      )}

      <h2 className="titulo-secao">Lotes ativos</h2>
      {lotes === null ? null : ativos.length === 0 ? (
        <div className="card text-sm text-[var(--mut)]">
          Nenhum lote ainda. <Link href="/importar" className="underline">Importe uma planilha</Link> ou{" "}
          <Link href="/lotes" className="underline">crie um lote</Link>.
        </div>
      ) : (
        <ul className="flex flex-col gap-2">
          {ativos.slice(0, 6).map((l) => <CartaoLote key={l.id} l={l} />)}
        </ul>
      )}

      <h2 className="titulo-secao">Últimas movimentações</h2>
      {movs === null ? null : movs.length === 0 ? (
        <div className="card text-sm text-[var(--mut)]">Nada movimentado ainda.</div>
      ) : (
        <ul className="card divide-y divide-[var(--borda)] p-0">
          {movs.map((m) => (
            <li key={m.id}>
              <Link href={`/produtos/${m.produto_id}`} className="flex items-center gap-3 px-4 py-3">
                <span className={`w-10 text-right font-bold ${m.qtd > 0 ? "text-[var(--ok)]" : "text-[var(--bad)]"}`}>
                  {m.qtd > 0 ? `+${m.qtd}` : m.qtd}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{m.produtos?.descricao ?? "Produto"}</span>
                  <span className="block text-xs text-[var(--mut)]">{TIPOS[m.tipo]?.rotulo} · {dataHora(m.criado_em)}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Numero({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div className="card p-3">
      <div className="text-xs text-[var(--mut)]">{rotulo}</div>
      <div className="mt-0.5 text-lg font-bold">{valor}</div>
    </div>
  );
}
