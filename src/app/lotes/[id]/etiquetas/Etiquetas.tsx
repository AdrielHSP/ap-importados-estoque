"use client";

import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { supabase, type Produto } from "@/lib/supabase";
import { todosProdutos } from "@/lib/dados";

type Etiqueta = { p: Produto; svg: string };

// Etiquetas com QR do SKU pra imprimir e colar nos produtos. O leitor da aba Buscar lê esse QR.
export function Etiquetas() {
  const params = useParams<{ id: string }>();
  const id = decodeURIComponent(params.id);
  const router = useRouter();
  const [nome, setNome] = useState("");
  const [todas, setTodas] = useState<Etiqueta[] | null>(null);
  const [soEstoque, setSoEstoque] = useState(true);
  const [porUnidade, setPorUnidade] = useState(true);

  useEffect(() => {
    supabase.from("lotes").select("nome").eq("id", id).maybeSingle().then(({ data }) => setNome(data?.nome ?? id));
    todosProdutos({ lote: id }).then(async (lista) => {
      const comSku = lista.filter((p) => p.sku);
      setTodas(await Promise.all(comSku.map(async (p) => ({ p, svg: await QRCode.toString(p.sku!, { type: "svg", margin: 0, errorCorrectionLevel: "M" }) }))));
    });
  }, [id]);

  const lista = (todas ?? []).filter((e) => !soEstoque || e.p.qtd_atual > 0)
    .flatMap((e) => Array.from({ length: porUnidade ? Math.max(1, soEstoque ? e.p.qtd_atual : e.p.qtd_inicial) : 1 }, () => e));

  return (
    <div>
      <div className="print:hidden">
        <button onClick={() => router.back()} className="text-sm text-[var(--mut)]">← Voltar</button>
        <h1 className="mt-1 text-xl font-bold">Etiquetas · {nome}</h1>
        <div className="card mt-3 flex flex-col gap-2 text-sm">
          <label className="flex items-center gap-2"><input type="checkbox" checked={soEstoque} onChange={(e) => setSoEstoque(e.target.checked)} /> Só o que tem em estoque</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={porUnidade} onChange={(e) => setPorUnidade(e.target.checked)} /> Uma etiqueta por unidade</label>
          <p className="text-[var(--mut)]">{lista.length} etiquetas · folha A4, 3 por linha. No celular, “Imprimir” também deixa salvar em PDF.</p>
          <button className="btn self-start" onClick={() => window.print()} disabled={!lista.length}>Imprimir</button>
        </div>
      </div>

      <div className="etiquetas mt-4 grid grid-cols-3 gap-2 print:mt-0 print:gap-0">
        {lista.map((e, i) => (
          <div key={`${e.p.id}-${i}`} className="flex items-center gap-2 overflow-hidden rounded-lg border border-dashed border-[var(--borda)] bg-white p-2 text-black print:rounded-none">
            <div className="h-16 w-16 shrink-0" dangerouslySetInnerHTML={{ __html: e.svg }} />
            <div className="min-w-0 text-[10px] leading-tight">
              <div className="whitespace-nowrap text-[11px] font-bold tracking-tight">{e.p.sku}</div>
              <div className="line-clamp-3">{e.p.descricao}</div>
              {e.p.voltagem && <div className="font-semibold">{e.p.voltagem}</div>}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
