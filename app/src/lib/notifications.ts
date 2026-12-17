import "server-only";
import { prisma } from "./db";
import { getSettings } from "./settings";
import { fmtDate } from "./tz";

export async function notifyManagers(n: {
  type: string;
  title: string;
  body?: string;
  eventId?: string | null;
  link?: string;
  dedupeKey?: string;
}) {
  const users = await prisma.user.findMany({
    where: { active: true, role: { in: ["ADMIN", "ORGANIZER"] } },
    select: { id: true },
  });
  if (!users.length) return;
  await prisma.notification.createMany({
    data: users.map((u) => ({
      userId: u.id,
      type: n.type,
      title: n.title,
      body: n.body,
      eventId: n.eventId ?? null,
      link: n.link,
      dedupeKey: n.dedupeKey ?? null,
    })),
    skipDuplicates: true,
  });
}

let lastSweep = 0;

/**
 * Genera avisos basados en el tiempo: eventos próximos, listados incompletos,
 * invitados sin mesa, mesas sobrecargadas y eventos pendientes de marcar como realizados.
 * Usa dedupeKey para no repetir avisos.
 */
export async function sweepNotifications(force = false) {
  if (!force && Date.now() - lastSweep < 10 * 60 * 1000) return;
  lastSweep = Date.now();
  const settings = await getSettings();
  const now = new Date();
  const horizon = new Date(now.getTime() + settings.upcomingDays * 864e5);

  const upcoming = await prisma.event.findMany({
    where: { status: "SCHEDULED", startsAt: { gte: now, lte: horizon } },
    include: {
      tables: { include: { _count: { select: { guests: true } } } },
      _count: { select: { guests: true } },
    },
  });

  for (const e of upcoming) {
    const link = `/eventos/${e.id}`;
    await notifyManagers({
      type: "UPCOMING",
      title: `Evento próximo: ${e.title}`,
      body: `Se realiza el ${fmtDate(e.startsAt)}.`,
      eventId: e.id,
      link,
      dedupeKey: `upcoming:${e.id}:${fmtDate(e.startsAt)}`,
    });
    if (e.listStatus === "PENDING" || e.listStatus === "IN_PROGRESS") {
      await notifyManagers({
        type: "LIST_INCOMPLETE",
        title: `Listado incompleto: ${e.title}`,
        body: `El evento es el ${fmtDate(e.startsAt)} y el listado todavía no fue recibido.`,
        eventId: e.id,
        link: `${link}?tab=compartir`,
        dedupeKey: `incomplete:${e.id}:${fmtDate(e.startsAt)}`,
      });
    }
    if (e.hasTables && e._count.guests > 0) {
      const withoutTable = await prisma.guest.count({ where: { eventId: e.id, tableId: null } });
      if (withoutTable > 0) {
        await notifyManagers({
          type: "NO_TABLE",
          title: `Invitados sin mesa: ${e.title}`,
          body: `${withoutTable} invitado(s) todavía no tienen mesa asignada.`,
          eventId: e.id,
          link: `${link}?tab=mesas`,
          dedupeKey: `notable:${e.id}:${new Date().toISOString().slice(0, 10)}`,
        });
      }
      const over = e.tables.filter((t) => {
        const cap = t.capacity ?? e.tableCapacity;
        return cap != null && t._count.guests > cap;
      });
      if (over.length) {
        await notifyManagers({
          type: "TABLE_OVER",
          title: `Mesas sobrecargadas: ${e.title}`,
          body: `Mesas que exceden la capacidad: ${over.map((t) => t.name || `Mesa ${t.number}`).join(", ")}.`,
          eventId: e.id,
          link: `${link}?tab=mesas`,
          dedupeKey: `over:${e.id}:${new Date().toISOString().slice(0, 10)}`,
        });
      }
    }
  }

  for (const e of await pendingCompletion()) {
    await notifyManagers({
      type: "PENDING_DONE",
      title: `¿Se realizó ${e.title}?`,
      body: `El evento del ${fmtDate(e.startsAt)} todavía figura como programado.`,
      eventId: e.id,
      link: `/eventos/${e.id}`,
      dedupeKey: `pendingdone:${e.id}`,
    });
  }
}

/** Eventos programados cuya finalización (o inicio) fue hace más de 24 h. */
export async function pendingCompletion() {
  const cutoff = new Date(Date.now() - 24 * 36e5);
  const candidates = await prisma.event.findMany({
    where: { status: "SCHEDULED", startsAt: { lte: cutoff } },
    orderBy: { startsAt: "asc" },
  });
  return candidates.filter((e) => (e.endsAt ?? e.startsAt) <= cutoff);
}
