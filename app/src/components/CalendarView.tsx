"use client";

import { useRouter } from "next/navigation";
import Link from "next/link";
import FullCalendar from "@fullcalendar/react";
import dayGridPlugin from "@fullcalendar/daygrid";
import timeGridPlugin from "@fullcalendar/timegrid";
import listPlugin from "@fullcalendar/list";
import interactionPlugin from "@fullcalendar/interaction";
import esLocale from "@fullcalendar/core/locales/es";
import type { EventInput, EventClickArg } from "@fullcalendar/core";
import type { DateClickArg } from "@fullcalendar/interaction";
import { Plus } from "lucide-react";
import { formatInTimeZone } from "date-fns-tz";
import { api } from "@/lib/client";

const TZ = "America/Argentina/Buenos_Aires";
/** FullCalendar no convierte zonas horarias con nombre sin un plugin: se le pasa la hora local de Buenos Aires como si fuera UTC. */
const wall = (d: string) => formatInTimeZone(new Date(d), TZ, "yyyy-MM-dd'T'HH:mm:ss");

type E = { id: string; title: string; startsAt: string; endsAt: string | null; status: string; listStatus: string; estimatedGuests: number | null; _count: { guests: number } };

const COLORS: Record<string, { bg: string; fg: string }> = {
  confirmed: { bg: "#e5f1e9", fg: "#2f6145" },
  pending: { bg: "#fbf0df", fg: "#8a5617" },
  DONE: { bg: "#ece9e4", fg: "#5d5853" },
  CANCELLED: { bg: "#f8e6e3", fg: "#9a3b32" },
};

export function CalendarView() {
  const router = useRouter();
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
                start: wall(e.startsAt),
                end: e.endsAt ? wall(e.endsAt) : undefined,
                backgroundColor: c.bg,
                textColor: c.fg,
                borderColor: c.bg,
                classNames: e.status === "CANCELLED" ? ["line-through"] : [],
              };
            });
          }}
          eventClick={(info: EventClickArg) => {
            info.jsEvent.preventDefault();
            router.push(`/eventos/${info.event.id}`);
          }}
          dateClick={(info: DateClickArg) => router.push(`/eventos/nuevo?fecha=${info.dateStr.slice(0, 10)}`)}
        />
      </div>
    </div>
  );
}
