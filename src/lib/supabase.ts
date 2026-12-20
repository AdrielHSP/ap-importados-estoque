import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";

export const supabaseConfigurado = Boolean(url && key);

// Cliente único no navegador. A segurança fica no banco (RLS), então a chave pública é segura aqui.
export const supabase = createClient(url || "http://localhost", key || "sem-chave", {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
});

export type Perfil = {
  id: string;
  nome: string;
  email: string;
  papel: "admin" | "membro";
  ativo: boolean;
  criado_em: string;
};

export type Lote = {
  id: string;
  nome: string;
  numero: string | null;
  leilao: string | null;
  evento: string | null;
  local: string | null;
  status: string;
  data_compra: string | null;
  valor_arremate: number;
  taxas: number;
  frete: number;
  obs: string | null;
  planilha_id: string | null;
  previsao_chegada?: string | null;
  rastreio?: string | null;
  criado_em: string;
};

export type LoteResumo = Lote & {
  custo_total: number;
  unidades: number;
  em_estoque: number;
  produtos: number;
  custo_unit: number | null;
  vendidas: number;
  liquido_recebido: number;
  liquido_estimado_estoque: number;
  vendido_bruto: number;
  lucro_realizado: number;
};

export type Produto = {
  id: string;
  sku: string | null;
  lote_id: string | null;
  descricao: string;
  marca: string | null;
  modelo: string | null;
  categoria: string | null;
  voltagem: string | null;
  condicao: string | null;
  status: string;
  localizacao: string | null;
  preco_venda: number | null;
  referencia: number | null;
  anuncio: string | null;
  foto_url: string | null;
  qtd_inicial: number;
  qtd_atual: number;
  obs: string | null;
  criado_em: string;
  atualizado_em: string;
};

export type Movimento = {
  id: string;
  produto_id: string;
  tipo: TipoMov;
  qtd: number;
  preco_unit: number | null;
  liquido_unit: number | null;
  custo_unit: number | null;
  pedido: string | null;
  obs: string | null;
  feito_por: string | null;
  criado_em: string;
};

export type TipoMov = "entrada" | "venda_ml" | "venda_direta" | "defeito" | "devolucao" | "uso_proprio" | "ajuste";

export type ContaBanco = {
  id: string;
  nome: string;
  saldo: number;
  atualizado_em: string;
  criado_em: string;
};

export type ContaPagar = {
  id: string;
  descricao: string;
  valor: number;
  vencimento: string | null;
  paga: boolean;
  paga_em: string | null;
  conta_id: string | null;
  obs: string | null;
  criado_em: string;
};

export type Gasto = {
  id: string;
  descricao: string;
  valor: number;
  data: string;
  categoria: string | null;
  conta_id: string | null;
  obs: string | null;
  criado_em: string;
};
