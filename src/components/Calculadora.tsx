"use client";

import { useState } from "react";
import { brl, numero } from "@/lib/formato";
import { useTaxaML } from "@/lib/dados";

// Preço de venda = (custo + lucro desejado) / (1 - taxa do ML)
export const precoPara = (custo: number, lucro: number, taxa: number) => Math.ceil(((custo + lucro) / (1 - taxa)) * 100) / 100;

type Props = { custoInicial?: number | null; precoAtual?: number | null; aoUsar?: (preco: number) => void };

export function Calculadora({ custoInicial, precoAtual, aoUsar }: Props) {
  const taxa = useTaxaML();
  const [custo, setCusto] = useState(custoInicial != null ? custoInicial.toFixed(2).replace(".", ",") : "");
  const [modo, setModo] = useState<"pct" | "reais">("pct");
  const [alvo, setAlvo] = useState("50");
  const [taxaTxt, setTaxaTxt] = useState("");

  const t = numero(taxaTxt) != null ? numero(taxaTxt)! / 100 : taxa;
  const c = numero(custo) ?? 0;
  const a = numero(alvo) ?? 0;
  const lucro = modo === "pct" ? (c * a) / 100 : a;
  const preco = c > 0 || lucro > 0 ? precoPara(c, lucro, t) : null;
  const lucroAtual = precoAtual != null ? precoAtual * (1 - t) - c : null;

  return (
    <div className="mt-3 flex flex-col gap-3 text-sm">
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="rotulo">Custo da unidade (R$)</label>
          <input className="campo" inputMode="decimal" value={custo} onChange={(e) => setCusto(e.target.value)} placeholder="0,00" />
        </div>
        <div>
          <label className="rotulo">Taxa ML (%)</label>
          <input className="campo" inputMode="decimal" value={taxaTxt} onChange={(e) => setTaxaTxt(e.target.value)} placeholder={String(Math.round(taxa * 100))} />
        </div>
      </div>
      <div>
        <label className="rotulo">Quanto quer ganhar</label>
        <div className="flex gap-2">
          <select className="campo w-auto" value={modo} onChange={(e) => setModo(e.target.value as "pct" | "reais")}>
            <option value="pct">% sobre o custo</option>
            <option value="reais">R$ por unidade</option>
          </select>
          <input className="campo" inputMode="decimal" value={alvo} onChange={(e) => setAlvo(e.target.value)} />
        </div>
      </div>

      <div className="rounded-xl bg-[var(--acc)]/15 p-3">
        <div className="text-xs text-[var(--mut)]">Preço sugerido no ML</div>
        <div className="text-2xl font-bold">{brl(preco)}</div>
        {preco != null && (
          <div className="text-xs text-[var(--mut)]">
            Recebe {brl(preco * (1 - t))} líquido · lucro {brl(preco * (1 - t) - c)} por unidade
          </div>
        )}
        {aoUsar && preco != null && (
          <button className="btn mt-2 w-full py-2" onClick={() => aoUsar(preco)}>Usar este preço no produto</button>
        )}
      </div>

      {c > 0 && (
        <div className="grid grid-cols-4 gap-1 text-center text-xs">
          {[0, 30, 50, 100].map((pct) => (
            <button key={pct} className="rounded-lg border border-[var(--borda)] p-1.5" onClick={() => { setModo("pct"); setAlvo(String(pct)); }}>
              <div className="text-[var(--mut)]">{pct === 0 ? "Empate" : `+${pct}%`}</div>
              <div className="font-semibold">{brl(precoPara(c, (c * pct) / 100, t))}</div>
            </button>
          ))}
        </div>
      )}

      {lucroAtual != null && (
        <p className={`text-xs ${lucroAtual >= 0 ? "text-[var(--ok)]" : "text-[var(--bad)]"}`}>
          No preço atual ({brl(precoAtual)}) você {lucroAtual >= 0 ? "lucra" : "perde"} {brl(Math.abs(lucroAtual))} por unidade.
        </p>
      )}
    </div>
  );
}
