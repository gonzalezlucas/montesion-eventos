"use client";

import { useEffect, useState } from "react";
import { VENDOR_ROLES } from "@/lib/labels";
import { Field } from "@/components/ui";

export type VendorValues = { lastName: string; firstName: string; role: string; phone: string; notes: string };
export const emptyVendor: VendorValues = { lastName: "", firstName: "", role: "Fotógrafo", phone: "", notes: "" };

export function VendorFields({ value, onChange }: { value: VendorValues; onChange: (v: VendorValues) => void }) {
  const isOther = !VENDOR_ROLES.slice(0, -1).includes(value.role);
  const [other, setOther] = useState(isOther && value.role !== "Otro" ? value.role : "");
  useEffect(() => {
    if (!VENDOR_ROLES.slice(0, -1).includes(value.role) && value.role !== "Otro") setOther(value.role);
  }, [value.role]);
  const set = (k: keyof VendorValues, v: string) => onChange({ ...value, [k]: v });
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label="Apellido"><input className="input" required value={value.lastName} onChange={(e) => set("lastName", e.target.value)} /></Field>
      <Field label="Nombre"><input className="input" required value={value.firstName} onChange={(e) => set("firstName", e.target.value)} /></Field>
      <Field label="Profesión o función">
        <select className="input" value={isOther ? "Otro" : value.role} onChange={(e) => set("role", e.target.value === "Otro" ? other || "Otro" : e.target.value)}>
          {VENDOR_ROLES.map((r) => <option key={r}>{r}</option>)}
        </select>
      </Field>
      {isOther ? (
        <Field label="¿Cuál?"><input className="input" required value={other} onChange={(e) => { setOther(e.target.value); set("role", e.target.value || "Otro"); }} /></Field>
      ) : (
        <Field label="Número de celular"><input className="input" type="tel" inputMode="tel" value={value.phone} onChange={(e) => set("phone", e.target.value)} /></Field>
      )}
      {isOther && <Field label="Número de celular"><input className="input" type="tel" inputMode="tel" value={value.phone} onChange={(e) => set("phone", e.target.value)} /></Field>}
      <Field label="Observaciones (opcional)" className={isOther ? "" : "sm:col-span-2"}><input className="input" value={value.notes} onChange={(e) => set("notes", e.target.value)} /></Field>
    </div>
  );
}
