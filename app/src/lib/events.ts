import "server-only";
import { prisma } from "./db";
import { HttpError, type SessionUser } from "./auth";

export async function getEventOr404(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new HttpError(404, "Evento no encontrado.");
  const e = await prisma.event.findUnique({ where: { id } });
  if (!e) throw new HttpError(404, "Evento no encontrado.");
  return e;
}

/** Busca o crea la mesa con ese número para el evento. */
/** Verifica que las mesas indicadas existan o estén dentro de la cantidad configurada para el evento. */
export async function assertTablesExist(eventId: string, numbers: (number | null | undefined)[]) {
  const wanted = [...new Set(numbers.filter((n): n is number => n != null && Number.isFinite(n)).map((n) => Math.floor(n)))];
  if (!wanted.length) return;
  const e = await prisma.event.findUnique({ where: { id: eventId }, select: { tableCount: true } });
  if (!e?.tableCount) return;
  const existing = new Set((await prisma.eventTable.findMany({ where: { eventId, number: { in: wanted } }, select: { number: true } })).map((t) => t.number));
  const bad = wanted.filter((n) => n > e.tableCount! && !existing.has(n)).sort((a, b) => a - b);
  if (bad.length)
    throw new HttpError(400, `${bad.length === 1 ? `La mesa ${bad[0]} no existe` : `Las mesas ${bad.slice(0, 5).join(", ")}${bad.length > 5 ? "…" : ""} no existen`}: el evento tiene ${e.tableCount} mesas.`);
}

export async function ensureTable(eventId: string, number: number | null | undefined) {
  if (number == null || !Number.isFinite(number) || number < 1 || number > 999) return null;
  const n = Math.floor(number);
  await assertTablesExist(eventId, [n]);
  const t = await prisma.eventTable.upsert({
    where: { eventId_number: { eventId, number: n } },
    create: { eventId, number: n },
    update: {},
  });
  return t.id;
}

/** Crea las mesas iniciales según la configuración del evento. */
export async function syncInitialTables(eventId: string, count: number | null, names: string[] = []) {
  if (!count || count < 1) return;
  const existing = await prisma.eventTable.findMany({ where: { eventId } });
  const have = new Set(existing.map((t) => t.number));
  const data = [];
  for (let i = 1; i <= Math.min(count, 300); i++) {
    if (!have.has(i)) data.push({ eventId, number: i, name: names[i - 1]?.trim() || null });
  }
  if (data.length) await prisma.eventTable.createMany({ data, skipDuplicates: true });
  // Si se redujo la cantidad, quitar las mesas sobrantes que estén vacías
  await prisma.eventTable.deleteMany({ where: { eventId, number: { gt: Math.min(count, 300) }, guests: { none: {} } } });
  // Actualizar nombres provistos
  for (let i = 0; i < names.length; i++) {
    const name = names[i]?.trim();
    if (name) await prisma.eventTable.updateMany({ where: { eventId, number: i + 1 }, data: { name } });
  }
}

export async function eventCounts(eventId: string) {
  const ev = await prisma.event.findUnique({ where: { id: eventId }, select: { tableCount: true } });
  const tableWhere = ev?.tableCount ? { eventId, OR: [{ number: { lte: ev.tableCount } }, { guests: { some: {} } }] } : { eventId };
  const [guests, present, vendors, vendorsPresent, tables] = await Promise.all([
    prisma.guest.count({ where: { eventId } }),
    prisma.guest.count({ where: { eventId, checkedInAt: { not: null } } }),
    prisma.vendor.count({ where: { eventId } }),
    prisma.vendor.count({ where: { eventId, checkedInAt: { not: null } } }),
    prisma.eventTable.count({ where: tableWhere }),
  ]);
  return { guests, present, absent: guests - present, vendors, vendorsPresent, tables };
}

export function tableLabel(t: { number: number; name: string | null } | null | undefined) {
  if (!t) return "";
  return t.name ? `${t.name}` : `Mesa ${t.number}`;
}

export function actorName(u: SessionUser | null) {
  return u?.name ?? "Sistema";
}

/** Fin efectivo del evento: hora de finalización o, si no tiene, 6 horas después del inicio. */
export function eventEnd(e: { startsAt: Date; endsAt: Date | null }) {
  return e.endsAt ?? new Date(e.startsAt.getTime() + 6 * 36e5);
}

/** El enlace para clientes deja de funcionar cuando el evento termina o deja de estar programado. */
export function formClosedReason(e: { status: string; startsAt: Date; endsAt: Date | null }): string | null {
  if (e.status === "DONE") return "El evento ya fue realizado.";
  if (e.status === "CANCELLED") return "El evento fue cancelado.";
  if (eventEnd(e) < new Date()) return "El evento ya finalizó.";
  return null;
}
