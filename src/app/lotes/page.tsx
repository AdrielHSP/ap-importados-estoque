"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { supabase, type LoteResumo } from "@/lib/supabase";
import { casa, naoChegou } from "@/lib/formato";
import { CartaoLote } from "@/components/CartaoLote";
import { LoteForm } from "@/components/LoteForm";

export default function Lotes() {
  const router = useRouter();
  const [lotes, setLotes] = useState<LoteResumo[] | null>(null);
  const [busca, setBusca] = useState("");
  const [novo, setNovo] = useState(false);
  const [mostrarEncerrados, setMostrarEncerrados] = useState(false);

  useEffect(() => {
    supabase.from("lotes_resumo").select("*").order("criado_em", { ascending: false })
      .then(({ data }) => setLotes((data as LoteResumo[]) ?? []));
  }, []);

  const lista = (lotes ?? [])
    .filter((l) => mostrarEncerrados || busca || l.status !== "Encerrado")
    .filter((l) => casa(busca, l.nome, l.id, l.numero, l.local, l.evento, l.leilao));
  const encerrados = (lotes ?? []).filter((l) => l.status === "Encerrado").length;
  const aCaminho = lista.filter(naoChegou);
  const chegaram = lista.filter((l) => !naoChegou(l));

  return (
    <div>
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold">Lotes</h1>
        {!novo && <button className="btn py-2" onClick={() => setNovo(true)}>+ Novo lote</button>}
      </div>

      {novo && (
        <div className="mt-3">
          <LoteForm aoSalvar={(id) => router.push(`/lotes/${encodeURIComponent(id)}`)} aoCancelar={() => setNovo(false)} />
        </div>
      )}

      <input className="campo mt-3" type="search" placeholder="Buscar por nome, número ou cidade (ex.: 186, Jundiaí)"
        value={busca} onChange={(e) => setBusca(e.target.value)} />

      {lotes === null ? null : lista.length === 0 ? (
        <div className="card mt-3 text-sm text-[var(--mut)]">{busca ? "Nenhum lote com esse nome." : "Nenhum lote ainda."}</div>
      ) : (
        <>
          {aCaminho.length > 0 && (
            <>
              <h2 className="titulo-secao">🚚 Ainda não chegaram ({aCaminho.length})</h2>
              <ul className="flex flex-col gap-2">{aCaminho.map((l) => <CartaoLote key={l.id} l={l} />)}</ul>
              {chegaram.length > 0 && <h2 className="titulo-secao">Já chegaram</h2>}
            </>
          )}
          <ul className={`flex flex-col gap-2 ${aCaminho.length ? "" : "mt-3"}`}>
            {chegaram.map((l) => <CartaoLote key={l.id} l={l} />)}
          </ul>
        </>
      )}

      {encerrados > 0 && !busca && (
        <button className="mt-4 text-sm text-[var(--mut)] underline" onClick={() => setMostrarEncerrados(!mostrarEncerrados)}>
          {mostrarEncerrados ? "Esconder" : "Mostrar"} {encerrados} lote(s) encerrado(s)
        </button>
      )}
    </div>
  );
}
