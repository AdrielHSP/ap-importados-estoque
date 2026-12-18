import Link from "next/link";
import type { LoteResumo } from "@/lib/supabase";
import { brl } from "@/lib/formato";

export function CartaoLote({ l }: { l: LoteResumo }) {
  const pct = l.unidades ? Math.round((100 * (l.unidades - l.em_estoque)) / l.unidades) : 0;
  return (
    <li>
      <Link href={`/lotes/${encodeURIComponent(l.id)}`} className="card block">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="truncate font-semibold">{l.nome}</div>
            <div className="text-xs text-[var(--mut)]">{l.id} · {l.status}{l.local ? ` · ${l.local}` : ""}</div>
          </div>
          <div className="text-right">
            <div className="font-bold">{l.em_estoque}<span className="text-xs font-normal text-[var(--mut)]">/{l.unidades}</span></div>
            <div className="text-[11px] text-[var(--mut)]">em estoque</div>
          </div>
        </div>
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-[var(--borda)]">
          <div className="h-full bg-[var(--acc)]" style={{ width: `${pct}%` }} />
        </div>
        <div className="mt-1 flex justify-between text-[11px] text-[var(--mut)]">
          <span>{pct}% saiu</span>
          <span>Custo {brl(l.custo_total)} · Recebido {brl(l.liquido_recebido)}</span>
        </div>
      </Link>
    </li>
  );
}
