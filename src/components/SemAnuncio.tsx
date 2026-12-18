"use client";

import { useState } from "react";
import { supabase, type Produto } from "@/lib/supabase";

// Faixa vermelha no produto sem anúncio, com campo pra colar o MLB/link na hora.
export function AvisoSemAnuncio({ p, aoSalvar }: { p: Produto; aoSalvar: (anuncio: string) => void }) {
  const [v, setV] = useState("");
  const [salvando, setSalvando] = useState(false);
  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    const anuncio = v.trim();
    if (!anuncio) return;
    setSalvando(true);
    const { error } = await supabase.from("produtos").update({ anuncio, status: p.status === "Em estoque" || p.status === "Testado" ? "Anunciado" : p.status }).eq("id", p.id);
    setSalvando(false);
    if (!error) aoSalvar(anuncio);
  }
  const busca = `https://lista.mercadolivre.com.br/${encodeURIComponent(p.descricao)}`;
  return (
    <form onSubmit={salvar} className="mt-3 rounded-xl border-2 border-[var(--bad)] bg-[var(--bad)]/10 p-3">
      <div className="text-sm font-bold text-[var(--bad)]">● Sem anúncio no Mercado Livre</div>
      <div className="mt-2 flex gap-2">
        <input className="campo" placeholder="Cole o MLB ou o link do anúncio" value={v} onChange={(e) => setV(e.target.value)} />
        <button className="btn shrink-0 px-4" disabled={salvando || !v.trim()}>Salvar</button>
      </div>
      <a className="mt-2 inline-block text-xs underline" href={busca} target="_blank" rel="noreferrer">Ver concorrentes no ML</a>
    </form>
  );
}
