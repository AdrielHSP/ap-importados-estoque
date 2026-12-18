"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useAuth } from "@/components/Auth";
import { supabase } from "@/lib/supabase";
import { useTaxaML } from "@/lib/dados";

export default function PerfilPage() {
  const { perfil, recarregarPerfil, sair } = useAuth();
  const taxaAtual = useTaxaML();
  const [nome, setNome] = useState("");
  const [taxa, setTaxa] = useState("");
  const [salvo, setSalvo] = useState("");

  useEffect(() => {
    if (perfil) setNome(perfil.nome);
  }, [perfil]);
  useEffect(() => setTaxa(String(Math.round(taxaAtual * 1000) / 10)), [taxaAtual]);

  if (!perfil) return null;

  function aviso(qual: string) {
    setSalvo(qual);
    setTimeout(() => setSalvo(""), 2000);
  }

  async function salvarNome(e: React.FormEvent) {
    e.preventDefault();
    await supabase.from("perfis").update({ nome: nome.trim() }).eq("id", perfil!.id);
    await recarregarPerfil();
    aviso("nome");
  }

  async function salvarTaxa(e: React.FormEvent) {
    e.preventDefault();
    const v = Number(taxa.replace(",", "."));
    if (!Number.isFinite(v) || v < 0 || v >= 100) return;
    await supabase.from("config").update({ taxa_ml: v / 100, atualizado_em: new Date().toISOString() }).eq("id", 1);
    aviso("taxa");
  }

  return (
    <div>
      <h1 className="text-xl font-bold">Seu perfil</h1>

      <form onSubmit={salvarNome} className="card mt-4 flex flex-col gap-3">
        <label className="text-sm text-[var(--mut)]" htmlFor="nome">Seu nome (aparece no histórico)</label>
        <input id="nome" className="campo" value={nome} onChange={(e) => setNome(e.target.value)} required />
        <p className="text-sm text-[var(--mut)]">{perfil.email} · {perfil.papel === "admin" ? "Admin" : "Membro"}</p>
        <button className="btn self-start">{salvo === "nome" ? "Salvo!" : "Salvar"}</button>
      </form>

      {perfil.papel === "admin" && (
        <>
          <h2 className="titulo-secao">Taxa do Mercado Livre</h2>
          <form onSubmit={salvarTaxa} className="card flex flex-col gap-3">
            <p className="text-sm text-[var(--mut)]">
              Quanto some do preço de venda (comissão + frete + imposto). O líquido estimado é o preço menos essa taxa.
            </p>
            <div className="flex items-center gap-2">
              <input className="campo w-28" inputMode="decimal" value={taxa} onChange={(e) => setTaxa(e.target.value)} aria-label="Taxa em %" />
              <span className="text-lg">%</span>
            </div>
            <button className="btn self-start">{salvo === "taxa" ? "Salvo!" : "Salvar taxa"}</button>
          </form>

          <h2 className="titulo-secao">Administração</h2>
          <Link href="/admin" className="card block font-medium">Quem acessa o app →</Link>
        </>
      )}

      <div className="mt-8 flex flex-col gap-3">
        <Link href="/instalar" className="btn-sec">Como instalar no celular</Link>
        <button onClick={sair} className="btn-sec">Sair</button>
      </div>
    </div>
  );
}
