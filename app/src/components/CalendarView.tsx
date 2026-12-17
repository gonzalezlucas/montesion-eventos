"use client";

import { memo, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import FullCalendar from "@fullcalendar/react";
import dayGridPlugin from "@fullcalendar/daygrid";
import timeGridPlugin from "@fullcalendar/timegrid";
import listPlugin from "@fullcalendar/list";
import interactionPlugin from "@fullcalendar/interaction";
import esLocale from "@fullcalendar/core/locales/es";
import type { EventInput, EventClickArg, EventHoveringArg } from "@fullcalendar/core";
import { EVENT_TYPES, EVENT_STATUS, LIST_STATUS, DIETS, DIET_KEYS, type EventTypeKey } from "@/lib/labels";
import { Salad } from "lucide-react";
import type { DateClickArg } from "@fullcalendar/interaction";
import { Plus } from "lucide-react";
import { formatInTimeZone } from "date-fns-tz";
import { api } from "@/lib/client";

const TZ = "America/Argentina/Buenos_Aires";
/** FullCalendar no convierte zonas horarias con nombre sin un plugin: se le pasa la hora local de Buenos Aires como si fuera UTC. */
const wall = (d: string) => formatInTimeZone(new Date(d), TZ, "yyyy-MM-dd'T'HH:mm:ss");

type E = { id: string; title: string; type: string; startsAt: string; endsAt: string | null; status: string; listStatus: string; estimatedGuests: number | null; contactName: string; hasSpecialDiets: boolean | null; diets: { total: number; byType: Record<string, number> }; _count: { guests: number } };
type Tip = { e: E; x: number; y: number; below: boolean };

const COLORS: Record<string, { bg: string; fg: string }> = {
  confirmed: { bg: "#e5f1e9", fg: "#2f6145" },
  pending: { bg: "#fbf0df", fg: "#8a5617" },
  DONE: { bg: "#ece9e4", fg: "#5d5853" },
  CANCELLED: { bg: "#f8e6e3", fg: "#9a3b32" },
};

export function CalendarView() {
  const [tip, setTip] = useState<Tip | null>(null);
  // Respaldo: si el mouse ya no está sobre un evento (o se desplaza la página), se cierra la ventanita.
  useEffect(() => {
    if (!tip) return;
    const move = (ev: MouseEvent) => { if (!(ev.target as Element | null)?.closest?.(".fc-event")) setTip(null); };
    const close = () => setTip(null);
    document.addEventListener("mousemove", move);
    window.addEventListener("scroll", close, true);
    return () => { document.removeEventListener("mousemove", move); window.removeEventListener("scroll", close, true); };
  }, [tip]);
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-4xl font-semibold">Calendario</h1>
        <Link href="/eventos/nuevo" className="btn-gold"><Plus className="size-4" /> Nuevo evento</Link>
      </div>
      <div className="flex flex-wrap gap-4 text-sm text-muted">
        <span className="flex items-center gap-1.5"><span className="size-3 rounded-full" style={{ background: COLORS.confirmed.fg }} /> Listado recibido o cerrado</span>
        <span className="flex items-center gap-1.5"><span className="size-3 rounded-full" style={{ background: COLORS.pending.fg }} /> Listado pendiente</span>
        <span className="flex items-center gap-1.5"><span className="size-3 rounded-full" style={{ background: COLORS.DONE.fg }} /> Realizado</span>
        <span className="flex items-center gap-1.5"><span className="size-3 rounded-full" style={{ background: COLORS.CANCELLED.fg }} /> Cancelado</span>
      </div>
      <Calendar onTip={setTip} />
      {tip && <EventTip {...tip} />}
    </div>
  );
}

/** Calendario aislado: abrir o cerrar la ventanita no lo vuelve a dibujar (si no, se pierde el evento de salida del mouse). */
const Calendar = memo(function Calendar({ onTip }: { onTip: (t: Tip | null) => void }) {
  const router = useRouter();
  const setTip = onTip;
  return (
      <div className="card p-3 sm:p-5">
        <FullCalendar
          plugins={[dayGridPlugin, timeGridPlugin, listPlugin, interactionPlugin]}
          locale={esLocale}
          timeZone="UTC"
          initialView="dayGridMonth"
          headerToolbar={{ left: "prev,next today", center: "title", right: "dayGridMonth,timeGridWeek,listMonth" }}
          buttonText={{ today: "Hoy", month: "Mes", week: "Semana", list: "Listado" }}
          height="auto"
          firstDay={1}
          nextDayThreshold="09:00:00"
          dayMaxEvents={3}
          eventTimeFormat={{ hour: "2-digit", minute: "2-digit", hour12: false }}
          noEventsContent="No hay eventos en este período"
          events={async (info: { start: Date; end: Date }) => {
            const pad = 864e5; // el rango llega en "hora local como UTC"; se amplía un día por lado
            const list = await api<E[]>(`/api/events?start=${new Date(info.start.getTime() - pad).toISOString()}&end=${new Date(info.end.getTime() + pad).toISOString()}`);
            return list.map((e): EventInput => {
              const key = e.status !== "SCHEDULED" ? e.status : e.listStatus === "RECEIVED" || e.listStatus === "CLOSED" ? "confirmed" : "pending";
              const c = COLORS[key];
              return {
                id: e.id,
                title: `${e.title} · ${e._count.guests || e.estimatedGuests || 0} inv.`,
                extendedProps: { data: e },
                start: wall(e.startsAt),
                end: e.endsAt ? wall(e.endsAt) : undefined,
                backgroundColor: c.bg,
                textColor: c.fg,
                borderColor: c.bg,
                classNames: e.status === "CANCELLED" ? ["line-through"] : [],
              };
            });
          }}
          eventMouseEnter={(info: EventHoveringArg) => {
            const r = info.el.getBoundingClientRect();
            const below = r.top < 220;
            setTip({ e: info.event.extendedProps.data as E, x: Math.min(Math.max(r.left + r.width / 2, 150), window.innerWidth - 150), y: below ? r.bottom + 8 : r.top - 8, below });
          }}
          eventMouseLeave={() => setTip(null)}
          eventClick={(info: EventClickArg) => {
            info.jsEvent.preventDefault();
            setTip(null);
            router.push(`/eventos/${info.event.id}`);
          }}
          dateClick={(info: DateClickArg) => router.push(`/eventos/nuevo?fecha=${info.dateStr.slice(0, 10)}`)}
        />
      </div>
  );
});

const time = (d: string) => formatInTimeZone(new Date(d), TZ, "HH:mm");

function EventTip({ e, x, y, below }: Tip) {
  const loaded = e._count.guests;
  return (
    <div role="tooltip" className="pointer-events-none fixed z-50 w-[280px] rounded-xl border border-line bg-surface p-3.5 text-sm shadow-xl"
      style={{ left: x, top: y, transform: `translate(-50%, ${below ? "0" : "-100%"})` }}>
      <div className="text-xs tracking-wider text-gold uppercase">{EVENT_TYPES[e.type as EventTypeKey] ?? ""}</div>
      <div className="font-serif text-lg leading-tight font-semibold text-ink">{e.title}</div>
      <div className="mt-1.5 grid gap-0.5 text-ink/80">
        <span>{formatInTimeZone(new Date(e.startsAt), TZ, "dd/MM/yyyy")} · {time(e.startsAt)}{e.endsAt ? ` a ${time(e.endsAt)}` : ""} h</span>
        <span>Invitados aprox.: <strong>{e.estimatedGuests ?? "—"}</strong>{loaded ? ` · ${loaded} cargados` : ""}</span>
        <span>Contacto: {e.contactName}</span>
        <span className="text-muted">{EVENT_STATUS[e.status as keyof typeof EVENT_STATUS]} · Listado {LIST_STATUS[e.listStatus as keyof typeof LIST_STATUS]?.toLowerCase()}</span>
        <span className={`mt-1 flex items-start gap-1.5 ${e.diets.total ? "text-ok" : "text-muted"}`}>
          <Salad className="mt-0.5 size-4 shrink-0" />
          {e.diets.total
            ? <span><strong>Alimentación especial: {e.diets.total} invitado{e.diets.total === 1 ? "" : "s"}</strong><br />{DIET_KEYS.filter((k) => e.diets.byType[k]).map((k) => `${DIETS[k]}: ${e.diets.byType[k]}`).join(" · ")}</span>
            : e.hasSpecialDiets === false ? "Sin alimentación especial" : "Alimentación especial: sin responder"}
        </span>
      </div>
    </div>
  );
}
