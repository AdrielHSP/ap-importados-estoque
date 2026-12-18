import Link from "next/link";
import type { LoteResumo } from "@/lib/supabase";
import { brl, naoChegou, previsao } from "@/lib/formato";
import { BarraRetorno, retorno, SeloPago } from "@/components/Retorno";

export function CartaoLote({ l }: { l: LoteResumo }) {
  const pago = retorno(l)?.pago;
  const caminho = naoChegou(l);
  const pv = previsao(l.previsao_chegada);
  return (
    <li>
      <Link href={`/lotes/${encodeURIComponent(l.id)}`} className={`card block ${pago ? "border-2 border-[var(--ok)]" : caminho ? "border-2 border-dashed border-[var(--acc)]" : ""}`}>
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="truncate font-semibold">{l.nome}</span>
              {pago && <SeloPago />}
            </div>
            <div className="text-xs text-[var(--mut)]">{l.id} · {l.status}{l.local ? ` · ${l.local}` : ""}</div>
          </div>
          <div className="text-right">
            <div className="font-bold">{l.em_estoque}<span className="text-xs font-normal text-[var(--mut)]">/{l.unidades}</span></div>
            <div className="text-[11px] text-[var(--mut)]">em estoque</div>
          </div>
        </div>
        {caminho && (
          <div className={`mt-2 flex items-center gap-2 text-xs font-semibold ${pv.atrasado ? "text-[var(--bad)]" : "text-[var(--acc-txt)]"}`}>
            <span className="rounded-full bg-[var(--acc)] px-2 py-0.5 text-[11px] font-bold text-white">🚚 {l.status.toUpperCase()}</span>
            {pv.txt}
          </div>
        )}
        <BarraRetorno l={l} />
        <div className="mt-1 text-[11px] text-[var(--mut)]">
          Custo {brl(l.custo_total)} · Recebido {brl(l.liquido_recebido)} · {l.vendidas} {l.vendidas === 1 ? "vendida" : "vendidas"}
        </div>
      </Link>
    </li>
  );
}
