"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import readXlsxFile from "read-excel-file/universal-single-thread";
import { supabase, type Lote } from "@/lib/supabase";
import { brl, sugerirCodigo } from "@/lib/formato";
import { CAMPOS, detectar, lerColado, lerCSV, montar, type Celula, type Mapa } from "@/lib/importar";

type Aba = { nome: string; linhas: Celula[][] };

export default function Importar() {
  const [abas, setAbas] = useState<Aba[]>([]);
  const [aba, setAba] = useState(0);
  const [colado, setColado] = useState("");
  const [cab, setCab] = useState(0);
  const [mapa, setMapa] = useState<Mapa>({});
  const [titulos, setTitulos] = useState<string[]>([]);
  const [lotes, setLotes] = useState<Pick<Lote, "id" | "nome">[]>([]);
  const [destino, setDestino] = useState<string>("novo"); // "novo" | "coluna" | id do lote
  const [novoNome, setNovoNome] = useState("");
  const [novoId, setNovoId] = useState("");
  const [pularExistentes, setPularExistentes] = useState(true);
  const [msg, setMsg] = useState("");
  const [erro, setErro] = useState("");
  const [indo, setIndo] = useState(false);

  useEffect(() => {
    supabase.from("lotes").select("id,nome").order("criado_em", { ascending: false }).then(({ data }) => setLotes(data ?? []));
  }, []);

  function usarLinhas(linhas: Celula[][], nomeArquivo?: string) {
    setErro("");
    setMsg("");
    const d = detectar(linhas);
    if (!d) {
      setTitulos([]);
      return setErro("Não achei a coluna de produto. A planilha precisa ter um cabeçalho com “Produto” ou “Descrição”.");
    }
    setCab(d.cab);
    setMapa(d.mapa);
    setTitulos(d.titulos);
    if (d.mapa.lote != null) setDestino("coluna");
    if (nomeArquivo) {
      const n = nomeArquivo.replace(/\.(xlsx|csv)$/i, "").replace(/[-_]+/g, " ").trim().toUpperCase();
      setNovoNome(n);
      setNovoId(sugerirCodigo(n));
    }
  }

  async function abrirArquivo(e: React.ChangeEvent<HTMLInputElement>) {
    const arq = e.target.files?.[0];
    if (!arq) return;
    try {
      let lidas: Aba[];
      if (/\.csv$/i.test(arq.name)) lidas = [{ nome: arq.name, linhas: lerCSV(await arq.text()) }];
      else {
        const sheets = await readXlsxFile(arq);
        lidas = sheets.map((s) => ({ nome: s.sheet, linhas: s.data as Celula[][] }));
      }
      // Começa pela primeira aba que tenha coluna de produto
      const i = Math.max(0, lidas.findIndex((a) => detectar(a.linhas)));
      setAbas(lidas);
      setAba(i);
      usarLinhas(lidas[i].linhas, arq.name);
    } catch {
      setErro("Não consegui ler esse arquivo. Use .xlsx ou .csv.");
    }
  }

  function trocarAba(i: number) {
    setAba(i);
    usarLinhas(abas[i].linhas);
  }

  function usarColado() {
    const linhas = lerColado(colado);
    setAbas([{ nome: "Colado", linhas }]);
    setAba(0);
    usarLinhas(linhas);
  }

  const linhasAtuais = abas[aba]?.linhas ?? [];
  const itens = titulos.length ? montar(linhasAtuais, cab, mapa) : [];
  const unidades = itens.reduce((t, i) => t + i.qtd, 0);

  async function importar() {
    setErro("");
    setMsg("");
    if (!itens.length) return;
    setIndo(true);
    try {
      // 1) Lote(s)
      let loteFixo: string | null = null;
      if (destino === "novo") {
        const id = novoId.trim().toUpperCase();
        if (!id || !novoNome.trim()) throw new Error("Preencha nome e código do lote novo.");
        const { error } = await supabase.from("lotes").upsert({ id, nome: novoNome.trim() }, { onConflict: "id", ignoreDuplicates: true });
        if (error) throw error;
        loteFixo = id;
      } else if (destino !== "coluna") loteFixo = destino;

      if (destino === "coluna") {
        const codigos = [...new Set(itens.map((i) => i.lote).filter(Boolean))] as string[];
        if (codigos.length) {
          const { error } = await supabase.from("lotes").upsert(codigos.map((c) => ({ id: c, nome: c })), { onConflict: "id", ignoreDuplicates: true });
          if (error) throw error;
        }
      }

      // 2) SKUs: pula os que já existem e gera os que faltam
      const { data: existentes } = await supabase.from("produtos").select("sku").not("sku", "is", null);
      const usados = new Set((existentes ?? []).map((r) => String(r.sku)));
      const contador: Record<string, number> = {};
      const proximo = (lote: string) => {
        const pre = lote.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
        if (contador[pre] == null) {
          contador[pre] = [...usados].filter((s) => s.startsWith(pre + "-")).reduce((m, s) => Math.max(m, Number(s.split("-").pop()) || 0), 0);
        }
        let s: string;
        do s = `${pre}-${String(++contador[pre]).padStart(3, "0")}`; while (usados.has(s));
        usados.add(s);
        return s;
      };

      let pulados = 0;
      const novos: { dados: Record<string, unknown>; qtd: number }[] = [];
      for (const i of itens) {
        const lote = loteFixo ?? i.lote;
        let sku = i.sku;
        if (sku && usados.has(sku)) {
          if (pularExistentes) { pulados++; continue; }
          sku = null;
        }
        if (!sku && lote) sku = proximo(lote);
        if (sku) usados.add(sku);
        novos.push({
          qtd: i.qtd,
          dados: {
            descricao: i.descricao, sku, lote_id: lote, marca: i.marca, modelo: i.modelo, voltagem: i.voltagem,
            categoria: i.categoria, preco_venda: i.preco_venda, referencia: i.referencia, condicao: i.condicao,
            localizacao: i.localizacao, anuncio: i.anuncio, obs: i.obs,
          },
        });
      }

      // 3) Produtos + entrada de estoque, em blocos
      for (let k = 0; k < novos.length; k += 200) {
        const bloco = novos.slice(k, k + 200);
        const { data, error } = await supabase.from("produtos").insert(bloco.map((b) => b.dados)).select("id");
        if (error) throw error;
        const movs = (data ?? []).map((p, j) => ({ produto_id: p.id, tipo: "entrada", qtd: bloco[j].qtd, obs: "Importado da planilha" }))
          .filter((m) => m.qtd > 0);
        if (movs.length) {
          const { error: e2 } = await supabase.from("movimentos").insert(movs);
          if (e2) throw e2;
        }
      }
      setMsg(`${novos.length} produtos importados${pulados ? ` (${pulados} já existiam e foram pulados)` : ""}.`);
      setAbas([]);
      setTitulos([]);
      setColado("");
      if (loteFixo) setDestino(loteFixo);
      supabase.from("lotes").select("id,nome").order("criado_em", { ascending: false }).then(({ data }) => setLotes(data ?? []));
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Deu erro na importação.");
    }
    setIndo(false);
  }

  return (
    <div>
      <h1 className="text-xl font-bold">Importar planilha</h1>
      <p className="mt-1 text-sm text-[var(--mut)]">
        Puxa os produtos de uma planilha (.xlsx ou .csv) ou de um trecho copiado do Google Planilhas. Cada item entra com a quantidade da planilha.
      </p>

      {msg && (
        <div className="card mt-3 text-sm font-medium">
          ✓ {msg}{" "}
          {destino !== "novo" && destino !== "coluna" && <Link className="underline" href={`/lotes/${encodeURIComponent(destino)}`}>Ver lote</Link>}
        </div>
      )}

      <div className="card mt-3 flex flex-col gap-3">
        <label className="btn-sec cursor-pointer">
          Escolher arquivo
          <input type="file" accept=".xlsx,.csv" className="hidden" onChange={abrirArquivo} />
        </label>
        <div className="text-center text-xs text-[var(--mut)]">ou cole aqui (selecione as células com o cabeçalho e copie)</div>
        <textarea className="campo font-mono text-xs" rows={3} value={colado} onChange={(e) => setColado(e.target.value)}
          placeholder={"#\tProduto\tMarca\tVoltagem\tQtd\tPreço de venda\n1\tEscova ...\tBritânia\tBivolt\t1\tR$ 129,00"} />
        {colado.trim() && <button className="btn-sec" onClick={usarColado}>Ler o que colei</button>}
      </div>

      {abas.length > 1 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {abas.map((a, i) => (
            <button key={a.nome} onClick={() => trocarAba(i)}
              className={`chip border px-3 py-1.5 text-sm ${i === aba ? "border-[var(--btn)] bg-[var(--btn)] text-[var(--btn-txt)]" : "border-[var(--borda)]"}`}>
              {a.nome}
            </button>
          ))}
        </div>
      )}

      {erro && <p className="card mt-3 text-sm text-[var(--bad)]">{erro}</p>}

      {titulos.length > 0 && (
        <>
          <h2 className="titulo-secao">Colunas</h2>
          <div className="card grid grid-cols-2 gap-2">
            {CAMPOS.map(({ campo, rotulo }) => (
              <div key={campo}>
                <label className="rotulo">{rotulo}</label>
                <select className="campo py-2 text-sm" value={mapa[campo] ?? ""}
                  onChange={(e) => setMapa({ ...mapa, [campo]: e.target.value === "" ? undefined : Number(e.target.value) })}>
                  <option value="">—</option>
                  {titulos.map((t, i) => t && <option key={i} value={i}>{t}</option>)}
                </select>
              </div>
            ))}
          </div>

          <h2 className="titulo-secao">Vai pra qual lote?</h2>
          <div className="card flex flex-col gap-3">
            <select className="campo" value={destino} onChange={(e) => setDestino(e.target.value)}>
              <option value="novo">Criar lote novo</option>
              {mapa.lote != null && <option value="coluna">Usar a coluna “Lote” da planilha</option>}
              {lotes.map((l) => <option key={l.id} value={l.id}>{l.nome} ({l.id})</option>)}
            </select>
            {destino === "novo" && (
              <div className="grid grid-cols-3 gap-2">
                <input className="campo col-span-2" placeholder="LOTE 168 - GOIÂNIA-GO" value={novoNome}
                  onChange={(e) => { setNovoNome(e.target.value); setNovoId(sugerirCodigo(e.target.value)); }} />
                <input className="campo uppercase" placeholder="GYN-168" value={novoId} onChange={(e) => setNovoId(e.target.value)} />
              </div>
            )}
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={pularExistentes} onChange={(e) => setPularExistentes(e.target.checked)} />
              Pular itens cujo SKU já está no app
            </label>
          </div>

          <h2 className="titulo-secao">Prévia: {itens.length} produtos · {unidades} unidades</h2>
          <ul className="card divide-y divide-[var(--borda)] p-0 text-sm">
            {itens.slice(0, 8).map((i, k) => (
              <li key={k} className="flex gap-3 px-4 py-2">
                <span className="w-6 font-bold">{i.qtd}</span>
                <span className="min-w-0 flex-1 truncate">{i.descricao}</span>
                <span className="text-[var(--mut)]">{[i.voltagem, i.preco_venda != null ? brl(i.preco_venda) : null].filter(Boolean).join(" · ")}</span>
              </li>
            ))}
            {itens.length > 8 && <li className="px-4 py-2 text-xs text-[var(--mut)]">+ {itens.length - 8} produtos</li>}
          </ul>

          <button className="btn mt-4 w-full py-3" disabled={indo || itens.length === 0} onClick={importar}>
            {indo ? "Importando..." : `Importar ${itens.length} produtos`}
          </button>
        </>
      )}
    </div>
  );
}
