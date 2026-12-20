import Link from "next/link";
import { ClipboardCheck, Users, CalendarClock, Wine } from "lucide-react";
import { prisma } from "@/lib/db";
import { requirePageUser, ALL_ROLES } from "@/lib/auth";
import { fmt, fmtDate, startOfTodayUtc } from "@/lib/tz";
import { Empty } from "@/components/ui";
import { cx } from "@/lib/cx";

export const metadata = { title: "Control de asistencia / Cronograma" };

export default async function AttendanceIndex() {
  await requirePageUser(ALL_ROLES);
  const today = startOfTodayUtc();
  const from = new Date(today.getTime() - 864e5);
  const to = new Date(today.getTime() + 15 * 864e5);
  const events = await prisma.event.findMany({
    where: { status: "SCHEDULED", startsAt: { gte: from, lt: to } },
    orderBy: { startsAt: "asc" },
    include: { _count: { select: { guests: true, vendors: true, scheduleItems: true } } },
  });
  const present = await prisma.guest.groupBy({ by: ["eventId"], where: { eventId: { in: events.map((e) => e.id) }, checkedInAt: { not: null } }, _count: true });
  const pmap = new Map(present.map((p) => [p.eventId, p._count]));
  const todayKey = fmt(new Date(), "yyyy-MM-dd");
  return (
    <div className="grid gap-5">
      <div>
        <h1 className="text-4xl font-semibold">Control de asistencia / Cronograma</h1>
        <p className="text-muted">Elegí el evento y después si querés ver los invitados, el cronograma o las bebidas.</p>
      </div>
      {events.length === 0 ? (
        <div className="card"><Empty icon={<ClipboardCheck className="size-10" />} title="No hay eventos próximos" text="Se muestran los eventos programados de ayer a los próximos 15 días." /></div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {events.map((e) => {
            const isToday = fmt(e.startsAt, "yyyy-MM-dd") === todayKey;
            return (
              <div key={e.id} className={cx("card grid gap-4 p-5", isToday && "border-gold-light ring-2 ring-gold-soft")}>
                <div className="flex items-center gap-4">
                  <div className="flex w-16 shrink-0 flex-col items-center rounded-xl bg-gold-soft py-2">
                    <span className="font-serif text-3xl leading-none font-semibold">{fmt(e.startsAt, "dd")}</span>
                    <span className="text-xs font-medium tracking-wider text-gold uppercase">{fmt(e.startsAt, "MMM").replace(".", "")}</span>
                  </div>
                  <div className="min-w-0 flex-1">
                    {isToday && <span className="badge mb-1 bg-gold text-white">Hoy</span>}
                    <div className="truncate text-lg font-medium">{e.title}</div>
                    <div className="text-sm text-muted">{fmtDate(e.startsAt)} · {fmt(e.startsAt, "HH:mm")} h</div>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <Link href={`/asistencia/${e.id}`} className="flex min-h-16 items-center gap-3 rounded-2xl bg-ink px-4 text-cream transition hover:opacity-90 active:scale-[0.98]">
                    <Users className="size-6 shrink-0" />
                    <span className="min-w-0"><span className="block font-medium">Invitados</span><span className="block truncate text-xs opacity-75">{pmap.get(e.id) ?? 0}/{e._count.guests} presentes</span></span>
                  </Link>
                  <Link href={`/asistencia/${e.id}/cronograma`} className="flex min-h-16 items-center gap-3 rounded-2xl bg-gold px-4 text-white transition hover:opacity-90 active:scale-[0.98]">
                    <CalendarClock className="size-6 shrink-0" />
                    <span className="min-w-0"><span className="block font-medium">Cronograma</span><span className="block truncate text-xs opacity-85">{e._count.scheduleItems ? `${e._count.scheduleItems} momentos` : "Sin cargar"}</span></span>
                  </Link>
                  <Link href={`/asistencia/${e.id}/bebidas`} className="col-span-2 flex min-h-12 items-center gap-3 rounded-2xl bg-surface px-4 text-ink ring-1 ring-line transition hover:bg-sand active:scale-[0.98]">
                    <Wine className="size-6 shrink-0 text-gold" />
                    <span className="font-medium">Bebidas</span><span className="truncate text-sm text-muted">Completar el salón · cierre del evento</span>
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
