"use client";

import { cx } from "@/lib/cx";

export const AR_PREFIX = "+54 9";

/** Quita el prefijo de Argentina (+54 9 / 549 / 54) para mostrar solo el número local. */
export function stripArPrefix(full: string): string {
  const s = (full || "").trim();
  const m = s.match(/^(?:\+|00)?\s*54[\s-]*9?[\s-]*(.*)$/);
  return m ? m[1] : s;
}

/** Celular argentino: el +54 9 queda fijo y solo se escribe característica y número. */
export function PhoneInput({ value, onChange, required, className }: {
  value: string; onChange: (v: string) => void; required?: boolean; className?: string;
}) {
  const local = stripArPrefix(value);
  return (
    <div className={cx("flex min-h-11 w-full items-center overflow-hidden rounded-xl border border-line bg-surface text-[15px] text-ink transition focus-within:border-gold-light focus-within:ring-3 focus-within:ring-gold-soft", className)}>
      <span className="flex shrink-0 select-none items-center self-stretch whitespace-nowrap border-r border-line bg-cream px-3 text-muted">{AR_PREFIX}</span>
      <input
        className="w-full min-w-0 bg-transparent px-3 py-2 outline-none placeholder:text-muted/60"
        type="tel" inputMode="tel" required={required}
        placeholder="291 412-3456"
        value={local}
        onChange={(e) => {
          const t = stripArPrefix(e.target.value);
          onChange(t.trim() ? `${AR_PREFIX} ${t}` : "");
        }}
      />
    </div>
  );
}
