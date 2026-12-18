"use client";

import { useState } from "react";
import { supabase, type Produto, type TipoMov } from "@/lib/supabase";
import { brl, numero, TIPOS } from "@/lib/formato";
import { liquido, useTaxaML } from "@/lib/dados";

type Props = { produto: Produto; modo: "entrada" | "baixa"; custoUnit?: number | null; aoSalvar: () => void; aoCancelar: () => void };

export function MovimentoForm({ produto, modo, custoUnit, aoSalvar, aoCancelar }: Props) {
  const taxa = useTaxaML();
  const opcoes = (Object.keys(TIPOS) as TipoMov[]).filter((t) => (modo === "entrada" ? TIPOS[t].sinal > 0 : TIPOS[t].sinal < 0));
  const [tipo, setTipo] = useState<TipoMov>(opcoes[0]);
  const [qtd, setQtd] = useState(1);
  const [preco, setPreco] = useState(produto.preco_venda != null ? String(produto.preco_venda).replace(".", ",") : "");
  const [liq, setLiq] = useState("");
  const [pedido, setPedido] = useState("");
  const [obs, setObs] = useState("");
  const [erro, setErro] = useState("");
  const [salvando, setSalvando] = useState(false);

  const venda = TIPOS[tipo].venda;
  const max = modo === "baixa" ? produto.qtd_atual : 9999;
  const liqAuto = tipo === "venda_ml" ? liquido(numero(preco), taxa) : numero(preco);

  const liqFinal = numero(liq) ?? liqAuto;
  const lucro = liqFinal != null && custoUnit != null ? (liqFinal - custoUnit) * qtd : null;

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    setErro("");
    if (qtd < 1) return setErro("Quantidade tem que ser pelo menos 1.");
    if (modo === "baixa" && qtd > produto.qtd_atual) return setErro(`Só tem ${produto.qtd_atual} em estoque.`);
    setSalvando(true);
    const { error } = await supabase.from("movimentos").insert({
      produto_id: produto.id,
      tipo,
      qtd: TIPOS[tipo].sinal * qtd,
      preco_unit: venda ? numero(preco) : null,
      liquido_unit: venda ? liqFinal : null,
      pedido: pedido.trim() || null,
      obs: obs.trim() || null,
    });
    setSalvando(false);
    if (error) return setErro(/insuficiente/.test(error.message) ? "Estoque insuficiente pra essa baixa." : "Não deu pra salvar. Tenta de novo.");
    aoSalvar();
  }

  return (
    <form onSubmit={salvar} className="card flex flex-col gap-3 border-2 border-[var(--acc)]">
      <div className="font-semibold">{modo === "entrada" ? "Dar entrada" : "Dar baixa"}</div>
      <div className="flex flex-wrap gap-2">
        {opcoes.map((t) => (
          <button type="button" key={t} onClick={() => setTipo(t)}
            className={`chip border px-3 py-1.5 text-sm ${tipo === t ? "border-[var(--btn)] bg-[var(--btn)] text-[var(--btn-txt)]" : "border-[var(--borda)]"}`}>
            {TIPOS[t].rotulo}
          </button>
        ))}
      </div>
      <div>
        <label className="rotulo">Quantidade</label>
        <div className="flex items-center gap-3">
          <button type="button" className="btn-sec h-11 w-11 p-0 text-xl" onClick={() => setQtd(Math.max(1, qtd - 1))}>−</button>
          <input className="campo w-20 text-center text-lg font-bold" inputMode="numeric" value={qtd}
            onChange={(e) => setQtd(Math.max(0, Math.floor(Number(e.target.value) || 0)))} />
          <button type="button" className="btn-sec h-11 w-11 p-0 text-xl" onClick={() => setQtd(Math.min(max, qtd + 1))}>+</button>
          {modo === "baixa" && <span className="text-sm text-[var(--mut)]">de {produto.qtd_atual}</span>}
        </div>
      </div>
      {venda && (
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="rotulo">Vendido por (R$ un.)</label>
            <input className="campo" inputMode="decimal" value={preco} onChange={(e) => setPreco(e.target.value)} />
          </div>
          <div>
            <label className="rotulo">Líquido recebido (un.)</label>
            <input className="campo" inputMode="decimal" value={liq} onChange={(e) => setLiq(e.target.value)} placeholder={liqAuto != null ? brl(liqAuto) : ""} />
          </div>
          <div className="col-span-2">
            <label className="rotulo">{tipo === "venda_ml" ? "Nº do pedido ML" : "Cliente / referência"}</label>
            <input className="campo" value={pedido} onChange={(e) => setPedido(e.target.value)} />
          </div>
          {lucro != null && (
            <div className="col-span-2 text-sm">
              Lucro nessa baixa: <b className={lucro >= 0 ? "text-[var(--ok)]" : "text-[var(--bad)]"}>{brl(lucro)}</b>
              <span className="text-[var(--mut)]"> (líquido {brl(liqFinal)} − custo {brl(custoUnit)} por un.)</span>
            </div>
          )}
        </div>
      )}
      <div>
        <label className="rotulo">Observação</label>
        <input className="campo" value={obs} onChange={(e) => setObs(e.target.value)} />
      </div>
      {erro && <p className="text-sm text-[var(--bad)]">{erro}</p>}
      <div className="flex gap-2">
        <button className="btn" disabled={salvando || (modo === "baixa" && produto.qtd_atual === 0)}>
          {salvando ? "Salvando..." : modo === "entrada" ? `Dar entrada de ${qtd}` : `Dar baixa de ${qtd}`}
        </button>
        <button type="button" className="btn-sec" onClick={aoCancelar}>Cancelar</button>
      </div>
    </form>
  );
}
