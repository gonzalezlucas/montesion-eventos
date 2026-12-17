"use client";

import { FileSpreadsheet, FileText } from "lucide-react";
import type { EventVM, Counts } from "./types";

export const REPORTS = [
  ["all", "Listado completo de invitados"],
  ["alpha", "Listado por orden alfabético"],
  ["tables", "Listado organizado por mesas"],
  ["present", "Invitados presentes"],
  ["absent", "Invitados ausentes"],
  ["vendors", "Proveedores externos"],
  ["diets", "Alimentación especial (por mesa, para cocina)"],
  ["report", "Informe final del evento"],
] as const;

export function ReportsTab({ event, counts }: { event: EventVM; counts: Counts }) {
  const pct = counts.guests ? Math.round((counts.present / counts.guests) * 100) : 0;
  return (
    <div className="grid gap-5 lg:grid-cols-[320px_1fr]">
      <section className="card h-fit p-5">
        <h2 className="mb-3 text-2xl font-semibold">Resumen de asistencia</h2>
        {[
          ["Invitados", counts.guests],
          ["Presentes", counts.present],
          ["Ausentes", counts.absent],
          ["Asistencia", `${pct}%`],
          ["Proveedores", counts.vendors],
        ].map(([l, v]) => (
          <div key={l} className="flex justify-between border-b border-line/60 py-2.5 last:border-0">
            <span className="text-muted">{l}</span><span className="font-serif text-xl font-semibold">{v}</span>
          </div>
        ))}
      </section>
      <section className="card">
        <h2 className="border-b border-line px-5 py-4 text-2xl font-semibold">Descargar informes</h2>
        <ul className="divide-y divide-line/60">
          {REPORTS.filter(([k]) => k !== "tables" || event.hasTables).map(([k, l]) => (
            <li key={k} className="flex flex-wrap items-center gap-2 px-5 py-3">
              <span className="mr-auto">{l}</span>
              <a className="btn-outline btn-sm" href={`/api/events/${event.id}/export?kind=${k}&format=xlsx`}><FileSpreadsheet className="size-4 text-ok" /> Excel</a>
              <a className="btn-outline btn-sm" href={`/api/events/${event.id}/export?kind=${k}&format=pdf`}><FileText className="size-4 text-bad" /> PDF</a>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
