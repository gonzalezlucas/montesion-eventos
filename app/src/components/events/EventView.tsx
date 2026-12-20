"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Info, Users, LayoutGrid, Salad, Briefcase, ClipboardCheck, FileUp, Share2, History, FileDown, Pencil, ArrowLeft, CalendarClock, Wine, Receipt,
} from "lucide-react";
import { EVENT_STATUS, LIST_STATUS } from "@/lib/labels";
import { StatusBadge, cx } from "@/components/ui";
import type { EventVM, Counts } from "./types";
import { InfoTab } from "./InfoTab";
import { GuestsTab } from "./GuestsTab";
import { TablesTab } from "./TablesTab";
import { VendorsTab } from "./VendorsTab";
import { ShareTab } from "./ShareTab";
import { ImportTab } from "./ImportTab";
import { HistoryTab } from "./HistoryTab";
import { ReportsTab } from "./ReportsTab";
import { DietsTab } from "./DietsTab";
import { ExpensesTab } from "./ExpensesTab";
import { ScheduleBoard } from "@/components/schedule/ScheduleBoard";
import { EventStockBoard } from "@/components/stock/EventStockBoard";

export function EventView({ event, counts, tab }: { event: EventVM; counts: Counts; tab: string }) {
  const router = useRouter();
  const tabs = [
    ["info", "Información general", Info],
    ["invitados", "Listado de invitados", Users],
    ...(event.hasTables ? [["mesas", "Mesas", LayoutGrid] as const] : []),
    ["alimentacion", "Alimentación especial", Salad],
    ["proveedores", "Extras y proveedores", Briefcase],
    ["cronograma", "Cronograma", CalendarClock],
    ["bebidas", "Bebidas", Wine],
    ["gastos", "Gastos", Receipt],
    ["asistencia", "Control de asistencia", ClipboardCheck],
    ["importar", "Importar invitados", FileUp],
    ["compartir", "Compartir formulario", Share2],
    ["informes", "Informes", FileDown],
    ["historial", "Historial de actividad", History],
  ] as const;
  const go = (k: string) => router.replace(`/eventos/${event.id}?tab=${k}`, { scroll: false });
  const refresh = () => router.refresh();

  return (
    <>
      <div className="grid gap-5">
        <div>
          <Link href="/eventos" className="mb-2 inline-flex items-center gap-1 text-sm text-muted hover:text-ink">
            <ArrowLeft className="size-4" /> Eventos
          </Link>
          <div className="card flex flex-wrap items-center gap-4 p-5 sm:p-6">
            <div className="min-w-0 flex-1">
              <p className="text-xs tracking-[0.3em] text-gold uppercase">Montesion Eventos</p>
              <h1 className="mt-1 text-3xl leading-tight font-semibold sm:text-4xl">{event.title}</h1>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-muted">
                <span className="inline-block first-letter:uppercase">{event.dateLong}</span>
                <span>· {event.startTime} h</span>
                <StatusBadge value={event.status} label={EVENT_STATUS[event.status]} />
                <StatusBadge value={event.listStatus} label={`Listado ${LIST_STATUS[event.listStatus].toLowerCase()}`} />
              </div>
            </div>
            <div className="flex gap-2">
              {[
                ["Invitados", counts.guests],
                ...(event.hasTables ? [["Mesas", counts.tables] as const] : []),
                ["Personal externo", counts.vendors],
              ].map(([l, v]) => (
                <div key={l} className="min-w-20 rounded-xl bg-cream px-3 py-2 text-center">
                  <div className="font-serif text-2xl font-semibold">{v}</div>
                  <div className="text-xs text-muted">{l}</div>
                </div>
              ))}
            </div>
            <Link href={`/eventos/${event.id}/editar`} className="btn-outline btn-sm"><Pencil className="size-4" /> Editar</Link>
          </div>
        </div>

        <div className="-mx-3 overflow-x-auto px-3 sm:mx-0 sm:px-0">
          <div className="flex w-max gap-1 rounded-xl bg-surface p-1 ring-1 ring-line">
            {tabs.map(([k, l, Icon]) => (
              <button key={k} onClick={() => go(k)}
                className={cx("flex min-h-10 items-center gap-2 rounded-lg px-3 text-sm whitespace-nowrap", tab === k ? "bg-ink text-cream" : "text-ink/70 hover:bg-sand")}>
                <Icon className="size-4" strokeWidth={1.7} /> {l}
              </button>
            ))}
          </div>
        </div>

        {tab === "info" && <InfoTab event={event} counts={counts} onChange={refresh} />}
        {tab === "invitados" && <GuestsTab event={event} onChange={refresh} />}
        {tab === "mesas" && event.hasTables && <TablesTab event={event} onChange={refresh} />}
        {tab === "alimentacion" && <DietsTab event={event} onChange={refresh} />}
        {tab === "proveedores" && <VendorsTab event={event} onChange={refresh} />}
        {tab === "asistencia" && (
          <div className="card grid gap-4 p-6 sm:grid-cols-[1fr_auto] sm:items-center">
            <div>
              <h2 className="text-2xl font-semibold">Control de asistencia</h2>
              <p className="text-muted">
                {counts.present} de {counts.guests} invitados ingresaron · {counts.vendorsPresent} de {counts.vendors} proveedores.
              </p>
            </div>
            <Link href={`/asistencia/${event.id}`} className="btn-gold"><ClipboardCheck className="size-4" /> Abrir pantalla de recepción</Link>
          </div>
        )}
        {tab === "cronograma" && (
          <ScheduleBoard eventId={event.id} mode="admin" canImport contacts={[{ name: event.contactName, phone: event.contactPhone }, ...event.extraContacts]} disabled={event.status === "CANCELLED"} />
        )}
        {tab === "bebidas" && (
          <div className="grid gap-3">
            <div className="flex justify-end">
              <Link href={`/asistencia/${event.id}/bebidas`} className="btn-outline btn-sm"><Wine className="size-4" /> Abrir en la tablet</Link>
            </div>
            <EventStockBoard eventId={event.id} mode="admin" />
          </div>
        )}
        {tab === "gastos" && <ExpensesTab event={event} />}
        {tab === "importar" && <ImportTab event={event} onChange={refresh} />}
        {tab === "compartir" && <ShareTab event={event} onChange={refresh} />}
        {tab === "informes" && <ReportsTab event={event} counts={counts} />}
        {tab === "historial" && <HistoryTab event={event} />}
      </div>
    </>
  );
}
