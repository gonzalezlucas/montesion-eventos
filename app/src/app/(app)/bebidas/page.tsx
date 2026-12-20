import Link from "next/link";
import { Wine, CheckCircle2, ChevronRight } from "lucide-react";
import { prisma } from "@/lib/db";
import { requirePageUser, STOCK_STAFF } from "@/lib/auth";
import { fmt, fmtDate, startOfTodayUtc } from "@/lib/tz";
import { Empty } from "@/components/ui";
import { cx } from "@/lib/cx";

export const metadata = { title: "Bebidas" };

/** Inicio del empleado de bebidas: los eventos cercanos, cada uno con su parte de bebidas. */
export default async function StockStaffHome() {
  await requirePageUser(STOCK_STAFF);
  const today = startOfTodayUtc();
  const events = await prisma.event.findMany({
    where: { status: { not: "CANCELLED" }, startsAt: { gte: new Date(today.getTime() - 3 * 864e5), lt: new Date(today.getTime() + 15 * 864e5) } },
    orderBy: { startsAt: "asc" },
    select: { id: true, title: true, startsAt: true, stockOperations: { where: { type: "CLOSE", voidedAt: null }, select: { id: true }, take: 1 } },
  });
  const todayKey = fmt(new Date(), "yyyy-MM-dd");
  return (
    <div className="grid gap-5">
      <div>
        <h1 className="text-4xl font-semibold">Bebidas</h1>
        <p className="text-muted">Elegí el evento para completar el salón antes de la fiesta o hacer el conteo al terminar.</p>
      </div>
      {events.length === 0 ? (
        <div className="card"><Empty icon={<Wine className="size-10" />} title="No hay eventos cercanos" text="Se muestran los eventos de los últimos 3 días y los próximos 15." /></div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {events.map((e) => {
            const isToday = fmt(e.startsAt, "yyyy-MM-dd") === todayKey;
            const closed = e.stockOperations.length > 0;
            const past = e.startsAt < new Date();
            return (
              <Link key={e.id} href={`/asistencia/${e.id}/bebidas`}
                className={cx("card flex min-h-24 items-center gap-4 p-5 transition hover:border-gold-light active:scale-[0.99]", isToday && "border-gold-light ring-2 ring-gold-soft")}>
                <div className="flex w-16 shrink-0 flex-col items-center rounded-xl bg-gold-soft py-2">
                  <span className="font-serif text-3xl leading-none font-semibold">{fmt(e.startsAt, "dd")}</span>
                  <span className="text-xs font-medium tracking-wider text-gold uppercase">{fmt(e.startsAt, "MMM").replace(".", "")}</span>
                </div>
                <div className="min-w-0 flex-1">
                  {isToday && <span className="badge mb-1 bg-gold text-white">Hoy</span>}
                  <div className="truncate text-lg font-medium">{e.title}</div>
                  <div className="text-sm text-muted">{fmtDate(e.startsAt)} · {fmt(e.startsAt, "HH:mm")} h</div>
                  <div className="mt-1 text-sm">
                    {closed ? <span className="inline-flex items-center gap-1 text-ok"><CheckCircle2 className="size-4" /> Conteo final cargado</span>
                      : past ? <span className="text-warn">Falta el conteo final</span>
                      : <span className="text-muted">Completar el salón antes de la fiesta</span>}
                  </div>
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
