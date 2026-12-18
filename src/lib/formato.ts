import type { TipoMov } from "@/lib/supabase";

const fmtBRL = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
export const brl = (v: number | null | undefined) => (v == null || Number.isNaN(v) ? "—" : fmtBRL.format(v));

export const dataHora = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit" });
export const dataCurta = (d: string | null) => (d ? d.slice(0, 10).split("-").reverse().join("/") : "—");

// "R$ 1.234,56", "1234.56", "1.234,56" -> 1234.56
export function numero(v: unknown): number | null {
  if (v == null || v === "") return null;
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  let s = String(v).replace(/[R$\s]/g, "");
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

// Busca sem acento e sem diferenciar maiúscula
export const normal = (s: string | null | undefined) =>
  (s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export function casa(busca: string, ...campos: (string | null | undefined)[]) {
  const termos = normal(busca).split(/\s+/).filter(Boolean);
  const alvo = normal(campos.join(" "));
  return termos.every((t) => alvo.includes(t));
}

export const TIPOS: Record<TipoMov, { rotulo: string; sinal: 1 | -1; venda?: boolean }> = {
  entrada: { rotulo: "Entrada", sinal: 1 },
  devolucao: { rotulo: "Devolução", sinal: 1 },
  venda_ml: { rotulo: "Venda Mercado Livre", sinal: -1, venda: true },
  venda_direta: { rotulo: "Venda direta", sinal: -1, venda: true },
  defeito: { rotulo: "Defeito / perda", sinal: -1 },
  uso_proprio: { rotulo: "Uso próprio / brinde", sinal: -1 },
  ajuste: { rotulo: "Ajuste de contagem", sinal: -1 },
};

export const STATUS_LOTE = ["Avaliando", "Lance dado", "Arrematado", "Pago", "Aguardando retirada", "A caminho", "Retirado", "Em venda", "Encerrado"];
export const NAO_CHEGOU = ["Aguardando retirada", "A caminho"];
export const naoChegou = (l: { status: string }) => NAO_CHEGOU.includes(l.status);

// "Chega hoje", "Chega em 3 dias (22/12)", "Atrasado 2 dias"
// Link de rastreio: código dos Correios vira link pro site deles
export function linkRastreio(r: string | null | undefined) {
  const cod = r?.toUpperCase().match(/\b[A-Z]{2}\d{9}BR\b/)?.[0];
  return cod ? `https://rastreamento.correios.com.br/app/index.php?objetos=${cod}` : /^https?:/.test(r ?? "") ? r! : null;
}

export function previsao(d: string | null | undefined) {
  if (!d) return { txt: "Sem previsão de chegada", atrasado: false };
  const hoje = new Date().toLocaleDateString("sv-SE");
  const dias = Math.round((new Date(d + "T12:00").getTime() - new Date(hoje + "T12:00").getTime()) / 86400000);
  const dm = d.slice(5, 10).split("-").reverse().join("/");
  if (dias < 0) return { txt: `Atrasado ${-dias} dia${dias === -1 ? "" : "s"} (previsão ${dm})`, atrasado: true };
  if (dias === 0) return { txt: "Chega hoje", atrasado: false };
  if (dias === 1) return { txt: `Chega amanhã (${dm})`, atrasado: false };
  return { txt: `Chega em ${dias} dias (${dm})`, atrasado: false };
}
export const STATUS_PRODUTO = ["Em estoque", "Testado", "Anunciado", "Esgotado"];
export const CONDICOES = ["Novo", "Novo sem caixa", "Caixa avariada", "Não testado", "Testado OK", "Usado", "Incompleto", "Com defeito"];
export const VOLTAGENS = ["110V", "220V", "Bivolt", "Bateria/USB", "Não informado"];

// Código do lote a partir do nome: "LOTE 186 - JUNDIAÍ-SP" -> "JUN-186"
export function sugerirCodigo(nome: string) {
  const num = nome.match(/\d+/)?.[0] ?? "";
  const resto = normal(nome).replace(/lote|\d+|[^a-z ]/g, " ").trim().split(/\s+/)[0] ?? "";
  const sigla = resto.slice(0, 3).toUpperCase();
  return [sigla, num].filter(Boolean).join("-") || "LOTE";
}

// Produto com estoque que ainda não tem anúncio no ML (sem MLB/link e não marcado como "Anunciado").
export const semAnuncio = (p: { qtd_atual: number; anuncio: string | null; status: string }) =>
  p.qtd_atual > 0 && !p.anuncio?.trim() && p.status !== "Anunciado";
