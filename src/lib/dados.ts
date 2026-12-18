"use client";

import { useEffect, useState } from "react";
import { supabase, type Produto } from "@/lib/supabase";

export const TAXA_PADRAO = 0.35;

let taxaCache: number | null = null;

// Taxa do ML guardada no banco (Perfil > Taxa do Mercado Livre)
export function useTaxaML() {
  const [taxa, setTaxa] = useState(taxaCache ?? TAXA_PADRAO);
  useEffect(() => {
    supabase.from("config").select("taxa_ml").eq("id", 1).maybeSingle().then(({ data }) => {
      if (data?.taxa_ml != null) {
        taxaCache = Number(data.taxa_ml);
        setTaxa(taxaCache);
      }
    });
  }, []);
  return taxa;
}

export const liquido = (preco: number | null | undefined, taxa: number) => (preco == null ? null : preco * (1 - taxa));

// Supabase devolve no máximo 1000 linhas por vez; isso busca tudo
export async function todosProdutos(filtro?: { lote?: string }) {
  const lista: Produto[] = [];
  for (let de = 0; ; de += 1000) {
    let q = supabase.from("produtos").select("*").order("sku", { nullsFirst: false }).range(de, de + 999);
    if (filtro?.lote) q = q.eq("lote_id", filtro.lote);
    const { data, error } = await q;
    if (error) throw error;
    lista.push(...((data as Produto[]) ?? []));
    if (!data || data.length < 1000) break;
  }
  return lista;
}

// Planilha .csv que abre no Excel e no Google Sheets (separador ; e BOM pra acento)
export function baixarCSV(nome: string, linhas: (string | number | null | undefined)[][]) {
  const esc = (v: string | number | null | undefined) => {
    if (v == null) return "";
    const s = typeof v === "number" ? String(v).replace(".", ",") : v;
    return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = "\uFEFF" + linhas.map((l) => l.map(esc).join(";")).join("\r\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = nome;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Diminui a foto (máx. 1200px, JPEG) antes de subir, pra economizar dados e espaço
async function comprimir(arq: File): Promise<Blob> {
  const img = await createImageBitmap(arq);
  const escala = Math.min(1, 1200 / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = Math.round(img.width * escala);
  c.height = Math.round(img.height * escala);
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  return new Promise((ok) => c.toBlob((b) => ok(b ?? arq), "image/jpeg", 0.8));
}

export async function enviarFoto(produtoId: string, arq: File) {
  const blob = await comprimir(arq);
  const caminho = `${produtoId}/${Date.now()}.jpg`;
  const { error } = await supabase.storage.from("fotos").upload(caminho, blob, { contentType: "image/jpeg", upsert: true });
  if (error) throw error;
  const url = supabase.storage.from("fotos").getPublicUrl(caminho).data.publicUrl;
  await supabase.from("produtos").update({ foto_url: url, atualizado_em: new Date().toISOString() }).eq("id", produtoId);
  return url;
}
