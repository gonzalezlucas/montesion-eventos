import Link from "next/link";
import { Plus, Search, PartyPopper, Pencil } from "lucide-react";
import { prisma } from "@/lib/db";
import { requirePageUser, MANAGERS } from "@/lib/auth";
import { fmtDate, fmt, startOfTodayUtc } from "@/lib/tz";
import { EVENT_TYPES, EVENT_STATUS, LIST_STATUS } from "@/lib/labels";
import { StatusBadge, Empty } from "@/components/ui";
import { cx } from "@/lib/cx";
import type { Prisma } from "@/generated/prisma/client";

export const metadata = { title: "Eventos" };

const TABS = [
  ["proximos", "Próximos"],
  ["historial", "Realizados"],
  ["pasados", "Sin cerrar"],
  ["cancelados", "Cancelados"],
  ["todos", "Todos"],
] as const;

export default async function EventsPage({ searchParams }: { searchParams: Promise<{ tab?: string; q?: string }> }) {
  await requirePageUser(MANAGERS);
  const { tab = "proximos", q = "" } = await searchParams;
  const today = startOfTodayUtc();
  const where: Prisma.EventWhereInput = {};
  let orderBy: Prisma.EventOrderByWithRelationInput = { startsAt: "asc" };
  if (tab === "proximos") Object.assign(where, { status: "SCHEDULED", startsAt: { gte: today } });
  if (tab === "historial") (where.status = "DONE"), (orderBy = { startsAt: "desc" });
  if (tab === "pasados") Object.assign(where, { status: "SCHEDULED", startsAt: { lt: today } });
  if (tab === "cancelados") (where.status = "CANCELLED"), (orderBy = { startsAt: "desc" });
  if (tab === "todos") orderBy = { startsAt: "desc" };
  if (q.trim())
    where.OR = [
      { title: { contains: q.trim(), mode: "insensitive" } },
      { contactName: { contains: q.trim(), mode: "insensitive" } },
    ];
  const events = await prisma.event.findMany({ where, orderBy, take: 300, include: { _count: { select: { guests: true, vendors: true } } } });

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-4xl font-semibold">Eventos</h1>
        <Link href="/eventos/nuevo" className="btn-gold"><Plus className="size-4" /> Nuevo evento</Link>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex gap-1 overflow-x-auto rounded-xl bg-surface p-1 ring-1 ring-line">
          {TABS.map(([k, l]) => (
            <Link key={k} href={`/eventos?tab=${k}${q ? `&q=${encodeURIComponent(q)}` : ""}`}
              className={cx("rounded-lg px-3.5 py-2 text-sm whitespace-nowrap", tab === k ? "bg-ink text-cream" : "text-ink/70 hover:bg-sand")}>
              {l}
            </Link>
          ))}
        </div>
        <form className="relative min-w-60 flex-1" action="/eventos">
          <input type="hidden" name="tab" value={tab} />
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
          <input name="q" defaultValue={q} placeholder="Buscar por título o contacto" className="input pl-9" />
        </form>
      </div>
      <div className="card overflow-hidden">
        {events.length === 0 ? (
          <Empty icon={<PartyPopper className="size-10" />} title="No hay eventos" text="No se encontraron eventos para este filtro." />
        ) : (
          <div className="overflow-x-auto">
            <table className="table-base">
              <thead>
                <tr><th>Fecha</th><th>Evento</th><th className="hidden md:table-cell">Tipo</th><th>Invitados</th><th>Estado</th><th className="hidden sm:table-cell">Listado</th><th className="w-12"></th></tr>
              </thead>
              <tbody>
                {events.map((e) => (
                  <tr key={e.id} className="hover:bg-cream">
                    <td className="whitespace-nowrap">
                      <Link href={`/eventos/${e.id}`} className="block">{fmtDate(e.startsAt)}<span className="block text-xs text-muted">{fmt(e.startsAt, "HH:mm")} h</span></Link>
                    </td>
                    <td><Link href={`/eventos/${e.id}`} className="font-medium hover:text-gold">{e.title}</Link></td>
                    <td className="hidden text-muted md:table-cell">{EVENT_TYPES[e.type]}</td>
                    <td>{e._count.guests}{e.estimatedGuests ? <span className="text-muted"> / {e.estimatedGuests}</span> : null}</td>
                    <td><StatusBadge value={e.status} label={EVENT_STATUS[e.status]} /></td>
                    <td className="hidden sm:table-cell"><StatusBadge value={e.listStatus} label={LIST_STATUS[e.listStatus]} /></td>
                    <td><Link href={`/eventos/${e.id}/editar`} className="btn-ghost btn-sm" title="Editar datos del evento" aria-label={`Editar ${e.title}`}><Pencil className="size-4" /></Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
