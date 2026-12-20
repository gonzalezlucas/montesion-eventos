// Gráficos de barras simples (una sola serie), sin JavaScript: se pueden usar en páginas del servidor.
// El detalle de cada barra aparece al pasar el mouse (o al tocarla en la tablet).

import { cx } from "@/lib/cx";

export type Bar = { key: string; label: string; value: number; display: string; tip?: React.ReactNode };

/** Barras verticales: para series en el tiempo (meses). */
export function VBars({ items, height = 150, empty = "Sin datos." }: { items: Bar[]; height?: number; empty?: string }) {
  const max = Math.max(0, ...items.map((i) => i.value));
  if (max <= 0) return <p className="py-10 text-center text-muted">{empty}</p>;
  return (
    <div className="flex items-end gap-1.5" style={{ height: height + 44 }}>
      {items.map((i) => (
        <div key={i.key} tabIndex={0} className="group relative flex h-full flex-1 flex-col items-center justify-end gap-1 outline-none">
          <span className="text-[11px] whitespace-nowrap text-muted tabular-nums">{i.value > 0 ? i.display : ""}</span>
          <div
            className="w-full max-w-12 rounded-t-[4px] bg-gold-light transition group-hover:bg-gold group-focus:bg-gold"
            style={{ height: `${(Math.max(0, i.value) / max) * height}px`, minHeight: i.value > 0 ? 4 : 0 }}
          />
          <span className="text-[11px] text-muted">{i.label}</span>
          {i.tip && (
            <div className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-1 hidden w-max max-w-56 -translate-x-1/2 rounded-xl bg-ink px-3 py-2 text-xs text-cream shadow-lg group-hover:block group-focus:block">
              {i.tip}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

/** Barras horizontales: para comparar rubros o productos. */
export function HBars({ items, total, empty = "Sin datos.", limit }: { items: Bar[]; total?: number; empty?: string; limit?: number }) {
  const shown = limit ? items.slice(0, limit) : items;
  const max = Math.max(0, ...shown.map((i) => i.value));
  if (!shown.length || max <= 0) return <p className="py-6 text-muted">{empty}</p>;
  return (
    <ul className="grid gap-3">
      {shown.map((i) => (
        <li key={i.key} className="group relative" tabIndex={0}>
          <div className="mb-1 flex justify-between gap-3 text-sm">
            <span className="truncate">{i.label}</span>
            <span className="shrink-0 font-medium tabular-nums">
              {i.display}
              {total ? <span className="font-normal text-muted"> · {Math.round((i.value / total) * 100)}%</span> : null}
            </span>
          </div>
          <div className="h-2 rounded-full bg-sand">
            <div className={cx("h-2 rounded-full bg-gold transition group-hover:bg-ink")} style={{ width: `${(Math.max(0, i.value) / max) * 100}%` }} />
          </div>
          {i.tip && (
            <div className="pointer-events-none absolute top-full right-0 z-20 mt-1 hidden w-max max-w-64 rounded-xl bg-ink px-3 py-2 text-xs text-cream shadow-lg group-hover:block group-focus:block">
              {i.tip}
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}
