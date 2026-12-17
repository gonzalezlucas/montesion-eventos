"use client";

import { Salad } from "lucide-react";
import { DIETS, DIET_KEYS, dietText, type DietKey } from "@/lib/labels";
import { cx } from "@/lib/cx";

export type DietValue = { dietTypes: string[]; dietNotes: string };

/** Botones para marcar uno o más tipos de alimentación especial, con aclaración. */
export function DietFields({ value, onChange }: { value: DietValue; onChange: (v: DietValue) => void }) {
  const toggle = (k: DietKey) =>
    onChange({ ...value, dietTypes: value.dietTypes.includes(k) ? value.dietTypes.filter((x) => x !== k) : [...value.dietTypes, k] });
  const needsNote = value.dietTypes.includes("ALLERGY") || value.dietTypes.includes("OTHER");
  return (
    <div className="grid gap-3">
      <div>
        <span className="label">Tipo de alimentación</span>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {DIET_KEYS.map((k) => {
            const on = value.dietTypes.includes(k);
            return (
              <button key={k} type="button" onClick={() => toggle(k)} aria-pressed={on}
                className={cx("btn min-h-11 border text-[15px]", on ? "border-gold bg-gold-soft text-ink" : "border-line bg-surface text-ink/75 hover:border-gold-light")}>
                {DIETS[k]}
              </button>
            );
          })}
        </div>
      </div>
      <label className="block">
        <span className="label">Aclaración {needsNote ? "" : "(opcional)"}</span>
        <input className="input" maxLength={300} required={needsNote} placeholder="Ej.: alergia al maní, sin TACC estricto"
          value={value.dietNotes} onChange={(e) => onChange({ ...value, dietNotes: e.target.value })} />
      </label>
    </div>
  );
}

/** Ícono discreto que indica alimentación especial; el detalle aparece al pasar el dedo o el mouse. */
export function DietBadge({ types, notes, className }: { types?: string[] | null; notes?: string | null; className?: string }) {
  if (!types?.length) return null;
  const text = dietText(types, notes);
  return (
    <span title={`Alimentación especial: ${text}`} aria-label={`Alimentación especial: ${text}`}
      className={cx("inline-flex items-center gap-1 align-middle text-ok", className)}>
      <Salad className="size-4 shrink-0" />
    </span>
  );
}
