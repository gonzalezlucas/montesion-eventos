"use client";

const HOURS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, "0"));
const MINUTES = ["00", "15", "30", "45"];

/** Selector de hora con minutos en intervalos de 15 (00, 15, 30, 45). Valor "HH:mm" o "" si es opcional. */
export function TimeSelect({ value, onChange, optional, required, label }: { value: string; onChange: (v: string) => void; optional?: boolean; required?: boolean; label?: string }) {
  const [h, m] = value ? value.split(":") : ["", ""];
  const minute = MINUTES.includes(m) ? m : m ? MINUTES[Math.min(3, Math.round(Number(m) / 15))] : "00";
  return (
    <div className="flex items-center gap-1.5" role="group" aria-label={label}>
      <select className="input px-2" value={h} required={required} aria-label="Hora"
        onChange={(e) => onChange(e.target.value ? `${e.target.value}:${minute}` : "")}>
        {(optional || !h) && <option value="">{optional ? "--" : "Hora"}</option>}
        {HOURS.map((x) => <option key={x} value={x}>{x}</option>)}
      </select>
      <span className="text-muted">:</span>
      <select className="input px-2" value={h ? minute : ""} disabled={!h} aria-label="Minutos"
        onChange={(e) => onChange(`${h}:${e.target.value}`)}>
        {!h && <option value="">--</option>}
        {MINUTES.map((x) => <option key={x} value={x}>{x}</option>)}
      </select>
    </div>
  );
}
