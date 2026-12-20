"use client";

import { Minus, Plus } from "lucide-react";
import { cx } from "@/components/ui";
import { fQty, parseQty, round2 } from "@/lib/stock";

/** Cantidad con botones − / + grandes, pensada para usar con el dedo en la tablet. */
export function QtyInput({
  value, onChange, big = false, placeholder, invalid = false, label, disabled = false,
}: { value: string; onChange: (v: string) => void; big?: boolean; placeholder?: string; invalid?: boolean; label: string; disabled?: boolean }) {
  const step = (d: number) => {
    const cur = parseQty(value) ?? 0;
    onChange(fQty(Math.max(0, round2(cur + d))).replace(/\./g, ""));
  };
  const btn = cx("flex shrink-0 items-center justify-center rounded-lg border border-line bg-surface text-ink/80 active:scale-95 disabled:opacity-40", big ? "size-12" : "size-9");
  return (
    <div className="flex items-center gap-1.5">
      <button type="button" className={btn} onClick={() => step(-1)} disabled={disabled || (parseQty(value) ?? 0) <= 0} aria-label={`Restar uno a ${label}`}>
        <Minus className="size-4" />
      </button>
      <input
        className={cx("input text-center tabular-nums", big ? "min-h-12 w-20 text-lg" : "min-h-9 w-16 px-1", invalid && "border-bad ring-3 ring-bad-soft")}
        inputMode="decimal"
        value={value}
        placeholder={placeholder}
        aria-label={label}
        disabled={disabled}
        onFocus={(e) => e.currentTarget.select()}
        onChange={(e) => onChange(e.target.value.replace(/[^\d.,]/g, ""))}
      />
      <button type="button" className={btn} onClick={() => step(1)} disabled={disabled} aria-label={`Sumar uno a ${label}`}>
        <Plus className="size-4" />
      </button>
    </div>
  );
}
