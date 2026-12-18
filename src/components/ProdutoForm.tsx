"use client";

import { useEffect, useState } from "react";
import { supabase, type Lote, type Produto } from "@/lib/supabase";
import { brl, CONDICOES, numero, STATUS_PRODUTO, VOLTAGENS } from "@/lib/formato";
import { enviarFoto, liquido, useTaxaML } from "@/lib/dados";

type Props = { produto?: Produto; loteInicial?: string; aoSalvar: (id: string) => void; aoCancelar?: () => void };

// Próximo SKU do lote: JUN-186 -> JUN186-001, JUN186-002...
export async function proximoSku(loteId: string) {
  const prefixo = loteId.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
  const { data } = await supabase.from("produtos").select("sku").like("sku", `${prefixo}-%`);
  const max = (data ?? []).reduce((m, r) => Math.max(m, Number(String(r.sku).split("-").pop()) || 0), 0);
  return `${prefixo}-${String(max + 1).padStart(3, "0")}`;
}

export function ProdutoForm({ produto, loteInicial, aoSalvar, aoCancelar }: Props) {
  const taxa = useTaxaML();
  const [lotes, setLotes] = useState<Pick<Lote, "id" | "nome">[]>([]);
  const [f, setF] = useState({
    descricao: produto?.descricao ?? "",
    lote_id: produto?.lote_id ?? loteInicial ?? "",
    sku: produto?.sku ?? "",
    marca: produto?.marca ?? "",
    modelo: produto?.modelo ?? "",
    categoria: produto?.categoria ?? "",
    voltagem: produto?.voltagem ?? "",
    condicao: produto?.condicao ?? "Não testado",
    status: produto?.status ?? "Em estoque",
    localizacao: produto?.localizacao ?? "",
    preco_venda: produto?.preco_venda != null ? String(produto.preco_venda) : "",
    referencia: produto?.referencia != null ? String(produto.referencia) : "",
    anuncio: produto?.anuncio ?? "",
    obs: produto?.obs ?? "",
    qtd: "1",
  });
  const [foto, setFoto] = useState<File | null>(null);
  const [erro, setErro] = useState("");
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    supabase.from("lotes").select("id,nome").order("criado_em", { ascending: false }).then(({ data }) => setLotes(data ?? []));
  }, []);

  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setF((o) => ({ ...o, [k]: e.target.value }));

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    setErro("");
    const qtd = Math.max(0, Math.floor(Number(f.qtd) || 0));
    let sku = f.sku.trim().toUpperCase();
    if (!sku && f.lote_id) sku = await proximoSku(f.lote_id);
    const dados = {
      descricao: f.descricao.trim(),
      lote_id: f.lote_id || null,
      sku: sku || null,
      marca: f.marca.trim() || null,
      modelo: f.modelo.trim() || null,
      categoria: f.categoria.trim() || null,
      voltagem: f.voltagem || null,
      condicao: f.condicao || null,
      status: f.status,
      localizacao: f.localizacao.trim() || null,
      preco_venda: numero(f.preco_venda),
      referencia: numero(f.referencia),
      anuncio: f.anuncio.trim() || null,
      obs: f.obs.trim() || null,
      atualizado_em: new Date().toISOString(),
    };
    setSalvando(true);
    if (produto) {
      const { error } = await supabase.from("produtos").update(dados).eq("id", produto.id);
      setSalvando(false);
      if (error) return setErro(error.code === "23505" ? `O SKU ${sku} já existe.` : "Não deu pra salvar.");
      return aoSalvar(produto.id);
    }
    const { data, error } = await supabase.from("produtos").insert(dados).select("id").single();
    if (error || !data) {
      setSalvando(false);
      return setErro(error?.code === "23505" ? `O SKU ${sku} já existe.` : "Não deu pra salvar.");
    }
    if (qtd > 0) await supabase.from("movimentos").insert({ produto_id: data.id, tipo: "entrada", qtd, obs: "Cadastro" });
    if (foto) await enviarFoto(data.id, foto).catch(() => {});
    setSalvando(false);
    aoSalvar(data.id);
  }

  const liq = liquido(numero(f.preco_venda), taxa);

  return (
    <form onSubmit={salvar} className="card flex flex-col gap-3">
      <div>
        <label className="rotulo">Produto</label>
        <input className="campo" required value={f.descricao} onChange={set("descricao")} placeholder="Escova Secadora Britânia Soft BEC07" />
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div className="col-span-2">
          <label className="rotulo">Lote</label>
          <select className="campo" value={f.lote_id} onChange={set("lote_id")}>
            <option value="">Sem lote</option>
            {lotes.map((l) => <option key={l.id} value={l.id}>{l.nome} ({l.id})</option>)}
          </select>
        </div>
        {!produto && (
          <div>
            <label className="rotulo">Quantidade</label>
            <input className="campo" inputMode="numeric" value={f.qtd} onChange={set("qtd")} />
          </div>
        )}
        <div>
          <label className="rotulo">SKU {produto ? "" : "(vazio = automático)"}</label>
          <input className="campo uppercase" value={f.sku} onChange={set("sku")} />
        </div>
        <div>
          <label className="rotulo">Marca</label>
          <input className="campo" value={f.marca} onChange={set("marca")} />
        </div>
        <div>
          <label className="rotulo">Modelo</label>
          <input className="campo" value={f.modelo} onChange={set("modelo")} />
        </div>
        <div>
          <label className="rotulo">Voltagem</label>
          <select className="campo" value={f.voltagem} onChange={set("voltagem")}>
            <option value="">—</option>
            {VOLTAGENS.map((v) => <option key={v}>{v}</option>)}
          </select>
        </div>
        <div>
          <label className="rotulo">Categoria</label>
          <input className="campo" value={f.categoria} onChange={set("categoria")} />
        </div>
        <div>
          <label className="rotulo">Condição</label>
          <select className="campo" value={f.condicao} onChange={set("condicao")}>
            {CONDICOES.map((v) => <option key={v}>{v}</option>)}
          </select>
        </div>
        <div>
          <label className="rotulo">Situação</label>
          <select className="campo" value={f.status} onChange={set("status")}>
            {STATUS_PRODUTO.map((v) => <option key={v}>{v}</option>)}
          </select>
        </div>
        <div>
          <label className="rotulo">Preço de venda (R$)</label>
          <input className="campo" inputMode="decimal" value={f.preco_venda} onChange={set("preco_venda")} />
        </div>
        <div>
          <label className="rotulo">Menor preço ML (R$)</label>
          <input className="campo" inputMode="decimal" value={f.referencia} onChange={set("referencia")} />
        </div>
        <div>
          <label className="rotulo">Onde está (caixa)</label>
          <input className="campo" value={f.localizacao} onChange={set("localizacao")} placeholder="Caixa 3" />
        </div>
        <div>
          <label className="rotulo">Anúncio (MLB)</label>
          <input className="campo" value={f.anuncio} onChange={set("anuncio")} placeholder="MLB..." />
        </div>
      </div>
      {liq != null && <p className="text-sm text-[var(--mut)]">Líquido estimado: <b>{brl(liq)}</b> por unidade (taxa {Math.round(taxa * 100)}%)</p>}
      <div>
        <label className="rotulo">Observações</label>
        <textarea className="campo" rows={2} value={f.obs} onChange={set("obs")} />
      </div>
      {!produto && (
        <label className="btn-sec cursor-pointer">
          {foto ? `📷 ${foto.name}` : "📷 Tirar foto (opcional)"}
          <input type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => setFoto(e.target.files?.[0] ?? null)} />
        </label>
      )}
      {erro && <p className="text-sm text-[var(--bad)]">{erro}</p>}
      <div className="flex gap-2">
        <button className="btn" disabled={salvando}>{salvando ? "Salvando..." : produto ? "Salvar" : "Cadastrar"}</button>
        {aoCancelar && <button type="button" className="btn-sec" onClick={aoCancelar}>Cancelar</button>}
      </div>
    </form>
  );
}
