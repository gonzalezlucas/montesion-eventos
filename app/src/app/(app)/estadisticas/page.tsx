import Link from "next/link";
import { prisma } from "@/lib/db";
import { requirePageUser, MANAGERS } from "@/lib/auth";
import { fmtDate, zonedToUtc, fmt } from "@/lib/tz";
import { EVENT_TYPES, EVENT_STATUS } from "@/lib/labels";
import { Stat, StatusBadge } from "@/components/ui";
import { BarChart3, Users, CheckCircle2, Percent } from "lucide-react";

export const metadata = { title: "Estadísticas" };

export default async function StatsPage({ searchParams }: { searchParams: Promise<{ anio?: string }> }) {
  await requirePageUser(MANAGERS);
  const { anio } = await searchParams;
  const year = Number(anio) || Number(fmt(new Date(), "yyyy"));
  const from = zonedToUtc(`${year}-01-01`, "00:00");
  const to = zonedToUtc(`${year + 1}-01-01`, "00:00");
  const events = await prisma.event.findMany({
    where: { startsAt: { gte: from, lt: to } },
    orderBy: { startsAt: "desc" },
    include: { _count: { select: { guests: true, vendors: true } } },
  });
  const presentBy = await prisma.guest.groupBy({ by: ["eventId"], where: { eventId: { in: events.map((e) => e.id) }, checkedInAt: { not: null } }, _count: true });
  const pmap = new Map(presentBy.map((p) => [p.eventId, p._count]));
  const done = events.filter((e) => e.status === "DONE");
  const guestsDone = done.reduce((a, e) => a + e._count.guests, 0);
  const presentDone = done.reduce((a, e) => a + (pmap.get(e.id) ?? 0), 0);
  const byType = Object.entries(EVENT_TYPES).map(([k, l]) => [l, events.filter((e) => e.type === k && e.status !== "CANCELLED").length] as const).filter(([, n]) => n > 0);
  const maxType = Math.max(1, ...byType.map(([, n]) => n));
  const byMonth = Array.from({ length: 12 }, (_, m) => events.filter((e) => e.status !== "CANCELLED" && Number(fmt(e.startsAt, "M")) === m + 1).length);
  const maxMonth = Math.max(1, ...byMonth);
  const months = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-4xl font-semibold">Estadísticas</h1>
        <div className="flex gap-1 rounded-xl bg-surface p-1 ring-1 ring-line">
          {[year - 1, year, year + 1].map((y) => (
            <Link key={y} href={`/estadisticas?anio=${y}`} className={y === year ? "rounded-lg bg-ink px-3 py-1.5 text-sm text-cream" : "rounded-lg px-3 py-1.5 text-sm text-ink/70 hover:bg-sand"}>{y}</Link>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label={`Eventos ${year}`} value={events.filter((e) => e.status !== "CANCELLED").length} icon={<BarChart3 className="size-5" />} />
        <Stat label="Eventos realizados" value={done.length} icon={<CheckCircle2 className="size-5" />} tone="ok" />
        <Stat label="Invitados en eventos realizados" value={guestsDone} icon={<Users className="size-5" />} />
        <Stat label="Asistencia promedio" value={`${guestsDone ? Math.round((presentDone / guestsDone) * 100) : 0}%`} icon={<Percent className="size-5" />} tone="ok" />
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="card p-5">
          <h2 className="mb-4 text-2xl font-semibold">Eventos por mes</h2>
          <div className="flex h-44 items-end gap-1.5">
            {byMonth.map((n, i) => (
              <div key={i} className="flex flex-1 flex-col items-center gap-1">
                <span className="text-xs text-muted">{n || ""}</span>
                <div className="w-full rounded-t-md bg-gold-light" style={{ height: `${(n / maxMonth) * 120}px`, minHeight: n ? 4 : 0 }} />
                <span className="text-[11px] text-muted">{months[i]}</span>
              </div>
            ))}
          </div>
        </section>
        <section className="card p-5">
          <h2 className="mb-4 text-2xl font-semibold">Por tipo de evento</h2>
          {byType.length === 0 ? <p className="text-muted">Sin datos.</p> : (
            <ul className="grid gap-3">
              {byType.map(([l, n]) => (
                <li key={l}>
                  <div className="mb-1 flex justify-between text-sm"><span>{l}</span><span className="font-medium">{n}</span></div>
                  <div className="h-2 rounded-full bg-sand"><div className="h-2 rounded-full bg-gold" style={{ width: `${(n / maxType) * 100}%` }} /></div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
      <section className="card overflow-x-auto">
        <h2 className="border-b border-line px-5 py-4 text-2xl font-semibold">Resumen por evento</h2>
        <table className="table-base">
          <thead><tr><th>Fecha</th><th>Evento</th><th>Estado</th><th>Invitados</th><th>Presentes</th><th>Ausentes</th><th>Proveedores</th><th>Asistencia</th></tr></thead>
          <tbody>
            {events.map((e) => {
              const p = pmap.get(e.id) ?? 0;
              return (
                <tr key={e.id} className="hover:bg-cream">
                  <td className="whitespace-nowrap">{fmtDate(e.startsAt)}</td>
                  <td><Link href={`/eventos/${e.id}?tab=informes`} className="font-medium hover:text-gold">{e.title}</Link></td>
                  <td><StatusBadge value={e.status} label={EVENT_STATUS[e.status]} /></td>
                  <td>{e._count.guests}</td><td>{p}</td><td>{e._count.guests - p}</td><td>{e._count.vendors}</td>
                  <td>{e._count.guests ? `${Math.round((p / e._count.guests) * 100)}%` : "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
    </div>
  );
}
