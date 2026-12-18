"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { casa } from "@/lib/formato";
import { ListaProdutos, type ProdutoComLote } from "@/components/ListaProdutos";
import { LeitorQR } from "@/components/LeitorQR";

export default function Produtos() {
  const [itens, setItens] = useState<ProdutoComLote[] | null>(null);
  const [busca, setBusca] = useState("");
  const [soEstoque, setSoEstoque] = useState(true);
  const [lendo, setLendo] = useState(false);
  const [aviso, setAviso] = useState("");
  const router = useRouter();

  const lido = useCallback(async (texto: string) => {
    setLendo(false);
    const sku = texto.toUpperCase();
    const { data } = await supabase.from("produtos").select("id").eq("sku", sku).maybeSingle();
    if (data) router.push(`/produtos/${data.id}#baixa`);
    else {
      setBusca(texto);
      setAviso(`Não achei o SKU ${sku} no app.`);
    }
  }, [router]);

  useEffect(() => {
    (async () => {
      const lista: ProdutoComLote[] = [];
      for (let de = 0; ; de += 1000) {
        const { data } = await supabase.from("produtos").select("*, lotes(nome)").order("descricao").range(de, de + 999);
        lista.push(...((data as ProdutoComLote[]) ?? []));
        if (!data || data.length < 1000) break;
      }
      setItens(lista);
    })();
  }, []);

  const filtrados = useMemo(
    () => (itens ?? [])
      .filter((p) => !soEstoque || p.qtd_atual > 0)
      .filter((p) => casa(busca, p.descricao, p.sku, p.marca, p.modelo, p.categoria, p.voltagem, p.lote_id, p.lotes?.nome, p.localizacao, p.anuncio)),
    [itens, busca, soEstoque],
  );
  const unidades = filtrados.reduce((t, p) => t + p.qtd_atual, 0);

  return (
    <div>
      <h1 className="text-xl font-bold">Buscar produto</h1>
      <div className="mt-3 flex gap-2">
        <input className="campo" type="search" placeholder="Nome, marca, modelo, SKU ou lote"
          value={busca} onChange={(e) => { setBusca(e.target.value); setAviso(""); }} />
        <button className="btn shrink-0 px-4" onClick={() => setLendo(true)} aria-label="Ler etiqueta QR">📷 QR</button>
      </div>
      {aviso && <p className="mt-2 text-sm text-[var(--bad)]">{aviso}</p>}
      {lendo && <LeitorQR aoLer={lido} aoFechar={() => setLendo(false)} />}
      <div className="mt-2 flex items-center justify-between text-sm text-[var(--mut)]">
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={soEstoque} onChange={(e) => setSoEstoque(e.target.checked)} /> Só o que tem em estoque
        </label>
        {itens && <span>{filtrados.length} itens · {unidades} un.</span>}
      </div>
      <div className="mt-3">
        {itens === null ? null : filtrados.length === 0 ? (
          <div className="card text-sm text-[var(--mut)]">Nada encontrado.</div>
        ) : (
          <ListaProdutos itens={filtrados.slice(0, 300)} />
        )}
        {filtrados.length > 300 && <p className="mt-2 text-center text-xs text-[var(--mut)]">Mostrando 300. Refine a busca.</p>}
      </div>
    </div>
  );
}
