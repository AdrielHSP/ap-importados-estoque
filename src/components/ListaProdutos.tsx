import Link from "next/link";
import type { Produto } from "@/lib/supabase";
import { brl, semAnuncio } from "@/lib/formato";

export type ProdutoComLote = Produto & { lotes?: { nome: string } | null };

export function ListaProdutos({ itens, mostrarLote = true }: { itens: ProdutoComLote[]; mostrarLote?: boolean }) {
  return (
    <ul className="card divide-y divide-[var(--borda)] overflow-hidden p-0">
      {itens.map((p) => (
        <li key={p.id} className={`flex items-center gap-2 border-l-4 pr-2 ${semAnuncio(p) ? "border-[var(--bad)]" : "border-transparent"}`}>
          <Link href={`/produtos/${p.id}`} className="flex min-w-0 flex-1 items-center gap-3 px-4 py-3">
            {p.foto_url && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={p.foto_url} alt="" className="h-10 w-10 shrink-0 rounded-xl object-cover" loading="lazy" />
            )}
            <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-lg font-bold ${p.qtd_atual > 0 ? "bg-[var(--acc)]/20 text-[var(--acc-txt)]" : "bg-[var(--borda)] text-[var(--mut)]"}`}>
              {p.qtd_atual}
            </span>
            <span className="min-w-0 flex-1">
              <span className={`block truncate text-sm font-medium ${p.qtd_atual === 0 ? "text-[var(--mut)] line-through" : ""}`}>{p.descricao}</span>
              {semAnuncio(p) && <span className="text-[10px] font-bold tracking-wide text-[var(--bad)]">● SEM ANÚNCIO</span>}
              <span className="block truncate text-xs text-[var(--mut)]">
                {[p.sku, p.voltagem, mostrarLote ? p.lotes?.nome : null, p.preco_venda != null ? brl(p.preco_venda) : null].filter(Boolean).join(" · ")}
              </span>
            </span>
          </Link>
          {p.qtd_atual > 0 && (
            <Link href={`/produtos/${p.id}#baixa`} className="chip shrink-0 border border-[var(--borda)] px-3 py-1.5 text-sm">Baixa</Link>
          )}
        </li>
      ))}
    </ul>
  );
}
