"use client";

import { useState } from "react";
import { enviarFoto } from "@/lib/dados";

// Foto do produto: toca pra tirar/trocar (abre a câmera no celular)
export function Foto({ produtoId, url, aoMudar }: { produtoId: string; url: string | null; aoMudar: (url: string) => void }) {
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState("");

  async function escolher(e: React.ChangeEvent<HTMLInputElement>) {
    const arq = e.target.files?.[0];
    if (!arq) return;
    setErro("");
    setEnviando(true);
    try {
      aoMudar(await enviarFoto(produtoId, arq));
    } catch {
      setErro("Não deu pra enviar a foto.");
    }
    setEnviando(false);
  }

  return (
    <label className="relative block cursor-pointer overflow-hidden rounded-xl bg-[var(--borda)]">
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="Foto do produto" className="aspect-[4/3] w-full object-cover" />
      ) : (
        <div className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-1 text-[var(--mut)]">
          <span className="text-3xl">📷</span>
          <span className="text-sm">Tirar foto</span>
        </div>
      )}
      {url && !enviando && <span className="absolute bottom-2 right-2 chip bg-black/60 text-white">Trocar foto</span>}
      {enviando && <span className="absolute inset-0 flex items-center justify-center bg-black/40 text-white">Enviando...</span>}
      {erro && <span className="absolute inset-x-0 bottom-0 bg-[var(--bad)] p-1 text-center text-xs text-white">{erro}</span>}
      <input type="file" accept="image/*" capture="environment" className="hidden" onChange={escolher} />
    </label>
  );
}
