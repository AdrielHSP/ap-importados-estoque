import { normal, numero } from "@/lib/formato";

export type Celula = string | number | boolean | Date | null | undefined;
export type Campo =
  | "descricao" | "sku" | "lote" | "marca" | "modelo" | "voltagem" | "categoria" | "qtd"
  | "preco_venda" | "referencia" | "condicao" | "localizacao" | "anuncio" | "obs";

// Ordem importa: o primeiro campo que casar fica com a coluna
export const CAMPOS: { campo: Campo; rotulo: string; padrao: RegExp }[] = [
  { campo: "sku", rotulo: "SKU", padrao: /^sku\b|^cod(igo)? interno/ },
  { campo: "lote", rotulo: "Lote (código)", padrao: /^(id )?lote$/ },
  { campo: "descricao", rotulo: "Produto", padrao: /^produto|^descricao|^item$|^nome/ },
  { campo: "marca", rotulo: "Marca", padrao: /^marca/ },
  { campo: "modelo", rotulo: "Modelo", padrao: /^modelo|^cod(igo|\.)? (do )?produto/ },
  { campo: "voltagem", rotulo: "Voltagem", padrao: /^voltagem|^tensao/ },
  { campo: "categoria", rotulo: "Categoria", padrao: /^categoria/ },
  { campo: "qtd", rotulo: "Quantidade", padrao: /^qtd|^quant/ },
  { campo: "preco_venda", rotulo: "Preço de venda", padrao: /^preco( de)? venda|^preco$|^valor de venda/ },
  { campo: "referencia", rotulo: "Menor preço ML", padrao: /^referencia|menor preco|mais barato|\+ barato/ },
  { campo: "condicao", rotulo: "Condição", padrao: /^condicao|^status do teste/ },
  { campo: "localizacao", rotulo: "Onde está", padrao: /^localiza|^onde|^caixa|^prateleira/ },
  { campo: "anuncio", rotulo: "Anúncio (MLB)", padrao: /^nosso anuncio|^mlb|^link do anuncio|^anuncio ml/ },
  { campo: "obs", rotulo: "Observações", padrao: /^obs/ },
];

export type Mapa = Partial<Record<Campo, number>>;

const limpar = (c: Celula) => normal(c == null ? "" : String(c)).replace(/\s+/g, " ").trim();

// Acha a linha de cabeçalho (a primeira das 15 primeiras com coluna de produto) e mapeia as colunas
export function detectar(linhas: Celula[][]): { cab: number; mapa: Mapa; titulos: string[] } | null {
  for (let i = 0; i < Math.min(15, linhas.length); i++) {
    const titulos = linhas[i].map(limpar);
    if (!titulos.some((t) => /^produto|^descricao|^item$/.test(t))) continue;
    const mapa: Mapa = {};
    const usadas = new Set<number>();
    for (const { campo, padrao } of CAMPOS) {
      const col = titulos.findIndex((t, j) => t && !usadas.has(j) && padrao.test(t));
      if (col >= 0) {
        mapa[campo] = col;
        usadas.add(col);
      }
    }
    return { cab: i, mapa, titulos: linhas[i].map((c) => (c == null ? "" : String(c).replace(/\s+/g, " ").trim())) };
  }
  return null;
}

export type Linha = {
  descricao: string;
  sku: string | null;
  lote: string | null;
  marca: string | null;
  modelo: string | null;
  voltagem: string | null;
  categoria: string | null;
  qtd: number;
  preco_venda: number | null;
  referencia: number | null;
  condicao: string | null;
  localizacao: string | null;
  anuncio: string | null;
  obs: string | null;
};

export function montar(linhas: Celula[][], cab: number, mapa: Mapa): Linha[] {
  const txt = (r: Celula[], c: Campo) => {
    const i = mapa[c];
    if (i == null) return null;
    const v = r[i];
    if (v == null) return null;
    const s = (v instanceof Date ? v.toISOString().slice(0, 10) : String(v)).trim();
    return s || null;
  };
  const num = (r: Celula[], c: Campo) => (mapa[c] == null ? null : numero(r[mapa[c]!]));
  const saida: Linha[] = [];
  for (const r of linhas.slice(cab + 1)) {
    const descricao = txt(r, "descricao");
    if (!descricao || /^(sub)?total|^taxa/i.test(descricao)) continue;
    const q = num(r, "qtd");
    // Linha de rodapé (sem quantidade, SKU nem preço) não é produto
    if (mapa.qtd != null && q == null && !txt(r, "sku") && num(r, "preco_venda") == null) continue;
    saida.push({
      descricao,
      sku: txt(r, "sku")?.toUpperCase() ?? null,
      lote: txt(r, "lote")?.toUpperCase() ?? null,
      marca: txt(r, "marca"),
      modelo: txt(r, "modelo"),
      voltagem: txt(r, "voltagem"),
      categoria: txt(r, "categoria"),
      qtd: q == null ? 1 : Math.max(0, Math.round(q)),
      preco_venda: num(r, "preco_venda"),
      referencia: num(r, "referencia"),
      condicao: txt(r, "condicao"),
      localizacao: txt(r, "localizacao"),
      anuncio: txt(r, "anuncio"),
      obs: txt(r, "obs"),
    });
  }
  return saida;
}

// Texto colado do Google Planilhas / Excel (separado por TAB)
export function lerColado(texto: string): Celula[][] {
  return texto.replace(/\r/g, "").split("\n").filter((l) => l.trim()).map((l) => l.split("\t"));
}

// CSV simples (; ou ,) com aspas
export function lerCSV(texto: string): Celula[][] {
  const t = texto.replace(/^\uFEFF/, "");
  const sep = (t.split("\n")[0].match(/;/g)?.length ?? 0) >= (t.split("\n")[0].match(/,/g)?.length ?? 0) ? ";" : ",";
  const linhas: string[][] = [];
  let linha: string[] = [], campo = "", aspas = false;
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (aspas) {
      if (ch === '"' && t[i + 1] === '"') { campo += '"'; i++; }
      else if (ch === '"') aspas = false;
      else campo += ch;
    } else if (ch === '"') aspas = true;
    else if (ch === sep) { linha.push(campo); campo = ""; }
    else if (ch === "\n") { linha.push(campo.replace(/\r$/, "")); linhas.push(linha); linha = []; campo = ""; }
    else campo += ch;
  }
  if (campo || linha.length) { linha.push(campo); linhas.push(linha); }
  return linhas.filter((l) => l.some((c) => c.trim()));
}
