"use client";

import { useState } from "react";
import { supabase, type Lote } from "@/lib/supabase";
import { naoChegou, numero, STATUS_LOTE, sugerirCodigo } from "@/lib/formato";

type Props = { lote?: Lote; aoSalvar: (id: string) => void; aoCancelar?: () => void };

export function LoteForm({ lote, aoSalvar, aoCancelar }: Props) {
  const [f, setF] = useState({
    nome: lote?.nome ?? "",
    id: lote?.id ?? "",
    numero: lote?.numero ?? "",
    leilao: lote?.leilao ?? "Superbid Exchange",
    evento: lote?.evento ?? "",
    local: lote?.local ?? "",
    status: lote?.status ?? "Pago",
    data_compra: lote?.data_compra ?? "",
    valor_arremate: lote ? String(lote.valor_arremate ?? "") : "",
    taxas: lote ? String(lote.taxas ?? "") : "",
    frete: lote ? String(lote.frete ?? "") : "",
    obs: lote?.obs ?? "",
    planilha: lote?.planilha_id ?? "",
    previsao_chegada: lote?.previsao_chegada ?? "",
    rastreio: lote?.rastreio ?? "",
  });
  const [idMexido, setIdMexido] = useState(Boolean(lote));
  const [erro, setErro] = useState("");
  const [salvando, setSalvando] = useState(false);

  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const v = e.target.value;
    setF((o) => {
      const n = { ...o, [k]: v };
      if (k === "nome" && !idMexido) {
        n.id = sugerirCodigo(v);
        n.numero = v.match(/\d+/)?.[0] ?? o.numero;
      }
      return n;
    });
    if (k === "id") setIdMexido(true);
  };

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    setErro("");
    const id = f.id.trim().toUpperCase();
    if (!id) return setErro("Coloque um código pro lote (ex.: JUN-186).");
    const dados = {
      id,
      nome: f.nome.trim(),
      numero: f.numero.trim() || null,
      leilao: f.leilao.trim() || null,
      evento: f.evento.trim() || null,
      local: f.local.trim() || null,
      status: f.status,
      data_compra: f.data_compra || null,
      valor_arremate: numero(f.valor_arremate) ?? 0,
      taxas: numero(f.taxas) ?? 0,
      frete: numero(f.frete) ?? 0,
      obs: f.obs.trim() || null,
    };
    // aceita o link inteiro da planilha ou só o ID (só manda se foi preenchido, pra funcionar mesmo sem o sync-planilha.sql)
    const pl = f.planilha.trim();
    if (pl || lote?.planilha_id) Object.assign(dados, { planilha_id: pl.match(/\/d\/([\w-]+)/)?.[1] ?? (pl || null) });
    // previsão e rastreio: só manda se usou (funciona mesmo antes de rodar o lotes-a-caminho.sql)
    if (f.previsao_chegada || f.rastreio.trim() || lote?.previsao_chegada || lote?.rastreio)
      Object.assign(dados, { previsao_chegada: f.previsao_chegada || null, rastreio: f.rastreio.trim() || null });
    setSalvando(true);
    const { error } = lote
      ? await supabase.from("lotes").update(dados).eq("id", lote.id)
      : await supabase.from("lotes").insert(dados);
    setSalvando(false);
    if (error) return setErro(error.code === "23505" ? `Já existe um lote com o código ${id}.` : error.code === "PGRST204" ? "Falta rodar o lotes-a-caminho.sql no Supabase." : "Não deu pra salvar. Tenta de novo.");
    aoSalvar(id);
  }

  return (
    <form onSubmit={salvar} className="card flex flex-col gap-3">
      <div>
        <label className="rotulo">Nome do lote</label>
        <input className="campo" required placeholder="LOTE 186 - JUNDIAÍ-SP" value={f.nome} onChange={set("nome")} />
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="rotulo">Código curto</label>
          <input className="campo uppercase" required value={f.id} onChange={set("id")} placeholder="JUN-186" />
        </div>
        <div>
          <label className="rotulo">Nº do lote</label>
          <input className="campo" value={f.numero} onChange={set("numero")} />
        </div>
        <div>
          <label className="rotulo">Leilão / origem</label>
          <input className="campo" value={f.leilao} onChange={set("leilao")} />
        </div>
        <div>
          <label className="rotulo">Evento / ref.</label>
          <input className="campo" value={f.evento} onChange={set("evento")} />
        </div>
        <div>
          <label className="rotulo">Cidade</label>
          <input className="campo" value={f.local} onChange={set("local")} placeholder="Jundiaí/SP" />
        </div>
        <div>
          <label className="rotulo">Status</label>
          <select className="campo" value={f.status} onChange={set("status")}>
            {STATUS_LOTE.map((s) => <option key={s}>{s}</option>)}
          </select>
        </div>
        {naoChegou(f) && (
          <>
            <div>
              <label className="rotulo">Previsão de chegada</label>
              <input className="campo" type="date" value={f.previsao_chegada} onChange={set("previsao_chegada")} />
            </div>
            <div>
              <label className="rotulo">Rastreio / transportadora</label>
              <input className="campo" value={f.rastreio} onChange={set("rastreio")} placeholder="Código ou quem traz" />
            </div>
          </>
        )}
        <div>
          <label className="rotulo">Data da compra</label>
          <input className="campo" type="date" value={f.data_compra} onChange={set("data_compra")} />
        </div>
        <div>
          <label className="rotulo">Arremate (R$)</label>
          <input className="campo" inputMode="decimal" value={f.valor_arremate} onChange={set("valor_arremate")} />
        </div>
        <div>
          <label className="rotulo">Taxas / comissão (R$)</label>
          <input className="campo" inputMode="decimal" value={f.taxas} onChange={set("taxas")} />
        </div>
        <div>
          <label className="rotulo">Frete / retirada (R$)</label>
          <input className="campo" inputMode="decimal" value={f.frete} onChange={set("frete")} />
        </div>
      </div>
      <div>
        <label className="rotulo">Observações</label>
        <textarea className="campo" rows={2} value={f.obs} onChange={set("obs")} />
      </div>
      <div>
        <label className="rotulo">Planilha do Google (link) pra atualizar sozinha</label>
        <input className="campo" value={f.planilha} onChange={set("planilha")} placeholder="https://docs.google.com/spreadsheets/d/..." />
      </div>
      {erro && <p className="text-sm text-[var(--bad)]">{erro}</p>}
      <div className="flex gap-2">
        <button className="btn" disabled={salvando}>{salvando ? "Salvando..." : lote ? "Salvar" : "Criar lote"}</button>
        {aoCancelar && <button type="button" className="btn-sec" onClick={aoCancelar}>Cancelar</button>}
      </div>
    </form>
  );
}
