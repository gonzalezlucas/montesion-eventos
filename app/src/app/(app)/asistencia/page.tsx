import Link from "next/link";
import { ClipboardCheck, ChevronRight } from "lucide-react";
import { prisma } from "@/lib/db";
import { requirePageUser } from "@/lib/auth";
import { fmt, fmtDate, startOfTodayUtc } from "@/lib/tz";
import { Empty } from "@/components/ui";
import { cx } from "@/lib/cx";

export const metadata = { title: "Control de asistencia" };

export default async function AttendanceIndex() {
  await requirePageUser();
  const today = startOfTodayUtc();
  const from = new Date(today.getTime() - 864e5);
  const to = new Date(today.getTime() + 15 * 864e5);
  const events = await prisma.event.findMany({
    where: { status: "SCHEDULED", startsAt: { gte: from, lt: to } },
    orderBy: { startsAt: "asc" },
    include: { _count: { select: { guests: true, vendors: true } } },
  });
  const present = await prisma.guest.groupBy({ by: ["eventId"], where: { eventId: { in: events.map((e) => e.id) }, checkedInAt: { not: null } }, _count: true });
  const pmap = new Map(present.map((p) => [p.eventId, p._count]));
  const todayKey = fmt(new Date(), "yyyy-MM-dd");
  return (
    <div className="grid gap-5">
      <div>
        <h1 className="text-4xl font-semibold">Control de asistencia</h1>
        <p className="text-muted">Elegí el evento para abrir la pantalla de recepción.</p>
      </div>
      {events.length === 0 ? (
        <div className="card"><Empty icon={<ClipboardCheck className="size-10" />} title="No hay eventos próximos" text="Se muestran los eventos programados de ayer a los próximos 15 días." /></div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {events.map((e) => {
            const isToday = fmt(e.startsAt, "yyyy-MM-dd") === todayKey;
            return (
              <Link key={e.id} href={`/asistencia/${e.id}`} className={cx("card flex items-center gap-4 p-5 transition hover:border-gold-light hover:shadow-md", isToday && "border-gold-light ring-2 ring-gold-soft")}>
                <div className="flex w-16 shrink-0 flex-col items-center rounded-xl bg-gold-soft py-2">
                  <span className="font-serif text-3xl leading-none font-semibold">{fmt(e.startsAt, "dd")}</span>
                  <span className="text-xs font-medium tracking-wider text-gold uppercase">{fmt(e.startsAt, "MMM").replace(".", "")}</span>
                </div>
                <div className="min-w-0 flex-1">
                  {isToday && <span className="badge mb-1 bg-gold text-white">Hoy</span>}
                  <div className="truncate text-lg font-medium">{e.title}</div>
                  <div className="text-sm text-muted">{fmtDate(e.startsAt)} · {fmt(e.startsAt, "HH:mm")} h · {pmap.get(e.id) ?? 0}/{e._count.guests} presentes</div>
                </div>
                <ChevronRight className="size-5 text-muted" />
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
