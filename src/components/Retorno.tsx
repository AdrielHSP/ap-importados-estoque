import type { LoteResumo } from "@/lib/supabase";
import { brl } from "@/lib/formato";

// Quanto do custo do lote já voltou em dinheiro líquido.
export function retorno(l: LoteResumo) {
  const custo = Number(l.custo_total ?? 0);
  const recebido = Number(l.liquido_recebido ?? 0);
  if (custo <= 0) return null;
  return { pct: (100 * recebido) / custo, pago: recebido >= custo, falta: custo - recebido, sobra: recebido - custo };
}

export function SeloPago() {
  return (
    <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-[var(--ok)] px-2 py-0.5 text-[11px] font-bold text-white">
      ✓ SE PAGOU
    </span>
  );
}

export function BarraRetorno({ l, grande = false }: { l: LoteResumo; grande?: boolean }) {
  const r = retorno(l);
  if (!r) return <div className="mt-3 text-[11px] text-[var(--mut)]">Cadastre o custo do lote pra ver quando ele se paga.</div>;
  return (
    <div className="mt-3">
      <div className={`${grande ? "h-3" : "h-2"} overflow-hidden rounded-full bg-[var(--borda)]`}>
        <div className={`h-full ${r.pago ? "bg-[var(--ok)]" : "bg-[var(--acc)]"}`} style={{ width: `${Math.min(100, r.pct)}%` }} />
      </div>
      <div className={`mt-1 flex justify-between ${grande ? "text-xs" : "text-[11px]"}`}>
        {r.pago ? (
          <>
            <span className="font-semibold text-[var(--ok)]">Se pagou! {Math.round(r.pct)}% do custo de volta</span>
            <span className="font-semibold text-[var(--ok)]">+{brl(r.sobra)} de lucro</span>
          </>
        ) : (
          <>
            <span className="text-[var(--mut)]">{Math.round(r.pct)}% do custo voltou</span>
            <span className="text-[var(--mut)]">Faltam {brl(r.falta)}</span>
          </>
        )}
      </div>
    </div>
  );
}
