"use client";

import { useEffect, useState } from "react";
import { History, ClipboardCheck } from "lucide-react";
import { api, fDateTime } from "@/lib/client";
import { Empty, Spinner, cx } from "@/components/ui";
import type { EventVM } from "./types";

type Item = { id: string; at: string; actor: string; action: string; kind: string };

export function HistoryTab({ event }: { event: EventVM }) {
  const [items, setItems] = useState<Item[] | null>(null);
  const [kind, setKind] = useState<"all" | "audit" | "attendance">("all");
  useEffect(() => { api<Item[]>(`/api/events/${event.id}/history`).then(setItems).catch(() => setItems([])); }, [event.id]);
  if (!items) return <div className="card flex justify-center p-10"><Spinner /></div>;
  const list = items.filter((i) => kind === "all" || i.kind === kind);
  return (
    <div className="card">
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-5 py-3">
        <h2 className="mr-auto text-2xl font-semibold">Historial de actividad</h2>
        <select className="input w-auto" value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>
          <option value="all">Toda la actividad</option>
          <option value="audit">Cambios y acciones</option>
          <option value="attendance">Ingresos registrados</option>
        </select>
      </div>
      {list.length === 0 ? <Empty icon={<History className="size-10" />} title="Sin actividad" /> : (
        <ul className="divide-y divide-line/60">
          {list.map((i) => (
            <li key={i.id} className="flex gap-3 px-5 py-3">
              <span className={cx("mt-1 flex size-7 shrink-0 items-center justify-center rounded-full", i.kind === "attendance" ? "bg-ok-soft text-ok" : "bg-gold-soft text-gold")}>
                {i.kind === "attendance" ? <ClipboardCheck className="size-3.5" /> : <History className="size-3.5" />}
              </span>
              <div>
                <div className="text-[15px]">{i.action}</div>
                <div className="text-sm text-muted">{i.actor} · {fDateTime(i.at)}</div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
