import Link from "next/link";
import { CalendarClock, CheckCircle2, ClipboardList, Users, Plus, AlertTriangle, ChevronRight } from "lucide-react";
import { prisma } from "@/lib/db";
import { requirePageUser, MANAGERS } from "@/lib/auth";
import { fmt, fmtDate, startOfTodayUtc } from "@/lib/tz";
import { LIST_STATUS } from "@/lib/labels";
import { Stat, StatusBadge } from "@/components/ui";
import { pendingCompletion, sweepNotifications } from "@/lib/notifications";

export const metadata = { title: "Inicio" };

export default async function Dashboard() {
  const me = await requirePageUser(MANAGERS);
  await sweepNotifications();
  const today = startOfTodayUtc();
  const upcomingWhere = { status: "SCHEDULED" as const, startsAt: { gte: today } };
  const [upcomingCount, doneCount, pendingLists, upcoming, notifs, pendingDone] = await Promise.all([
    prisma.event.count({ where: upcomingWhere }),
    prisma.event.count({ where: { status: "DONE" } }),
    prisma.event.count({ where: { ...upcomingWhere, listStatus: { in: ["PENDING", "IN_PROGRESS"] } } }),
    prisma.event.findMany({
      where: upcomingWhere,
      orderBy: { startsAt: "asc" },
      take: 8,
      include: { _count: { select: { guests: true } } },
    }),
    prisma.notification.findMany({ where: { userId: me.id, readAt: null }, orderBy: { createdAt: "desc" }, take: 6 }),
    pendingCompletion(),
  ]);
  const guestAgg = await prisma.guest.count({ where: { event: upcomingWhere } });

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-muted">Hola, {me.name.split(" ")[0]}</p>
          <h1 className="text-4xl font-semibold">Panel de eventos</h1>
        </div>
        <Link href="/eventos/nuevo" className="btn-gold">
          <Plus className="size-4" /> Nuevo evento
        </Link>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Próximos eventos" value={upcomingCount} icon={<CalendarClock className="size-5" />} />
        <Stat label="Eventos realizados" value={doneCount} icon={<CheckCircle2 className="size-5" />} tone="ok" />
        <Stat label="Listados pendientes" value={pendingLists} icon={<ClipboardList className="size-5" />} tone="warn" />
        <Stat label="Invitados próximos" value={guestAgg} icon={<Users className="size-5" />} />
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <section className="card">
          <div className="flex items-center justify-between border-b border-line px-5 py-4">
            <h2 className="text-2xl font-semibold">Próximos eventos</h2>
            <Link href="/calendario" className="text-sm text-gold hover:underline">Ver calendario</Link>
          </div>
          {upcoming.length === 0 ? (
            <p className="px-5 py-10 text-center text-muted">No hay eventos programados.</p>
          ) : (
            <ul>
              {upcoming.map((e) => (
                <li key={e.id} className="border-b border-line/70 last:border-0">
                  <Link href={`/eventos/${e.id}`} className="flex items-center gap-4 px-5 py-3.5 hover:bg-cream">
                    <div className="flex w-14 shrink-0 flex-col items-center rounded-xl bg-gold-soft py-1.5">
                      <span className="font-serif text-2xl leading-none font-semibold">{fmt(e.startsAt, "dd")}</span>
                      <span className="text-[11px] font-medium tracking-wider text-gold uppercase">{fmt(e.startsAt, "MMM").replace(".", "")}</span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[16px] font-medium">{e.title}</div>
                      <div className="text-sm text-muted">
                        {fmtDate(e.startsAt)} · {fmt(e.startsAt, "HH:mm")} h · {e._count.guests || e.estimatedGuests || 0} invitados
                        {!e._count.guests && e.estimatedGuests ? " (estimados)" : ""}
                      </div>
                    </div>
                    <StatusBadge value={e.listStatus} label={`Listado ${LIST_STATUS[e.listStatus].toLowerCase()}`} />
                    <ChevronRight className="hidden size-4 text-muted sm:block" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card h-fit">
          <div className="border-b border-line px-5 py-4">
            <h2 className="text-2xl font-semibold">Avisos</h2>
          </div>
          <ul className="divide-y divide-line/70">
            {pendingDone.map((e) => (
              <li key={e.id}>
                <Link href={`/eventos/${e.id}`} className="flex gap-3 px-5 py-3 hover:bg-cream">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warn" />
                  <span className="text-[15px]">
                    <strong className="font-medium">{e.title}</strong> ({fmtDate(e.startsAt)}) todavía no fue marcado como realizado.
                  </span>
                </Link>
              </li>
            ))}
            {notifs.map((n) => (
              <li key={n.id}>
                <Link href={n.link || "#"} className="block px-5 py-3 hover:bg-cream">
                  <div className="text-[15px] font-medium">{n.title}</div>
                  {n.body && <div className="text-sm text-muted">{n.body}</div>}
                </Link>
              </li>
            ))}
            {!pendingDone.length && !notifs.length && <li className="px-5 py-8 text-center text-sm text-muted">Sin avisos pendientes.</li>}
          </ul>
        </section>
      </div>
    </div>
  );
}
