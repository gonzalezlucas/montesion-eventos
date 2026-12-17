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
export async function ensureTable(eventId: string, number: number | null | undefined) {
  if (number == null || !Number.isFinite(number) || number < 1 || number > 999) return null;
  const n = Math.floor(number);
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
  // Actualizar nombres provistos
  for (let i = 0; i < names.length; i++) {
    const name = names[i]?.trim();
    if (name) await prisma.eventTable.updateMany({ where: { eventId, number: i + 1 }, data: { name } });
  }
}

export async function eventCounts(eventId: string) {
  const [guests, present, vendors, vendorsPresent, tables] = await Promise.all([
    prisma.guest.count({ where: { eventId } }),
    prisma.guest.count({ where: { eventId, checkedInAt: { not: null } } }),
    prisma.vendor.count({ where: { eventId } }),
    prisma.vendor.count({ where: { eventId, checkedInAt: { not: null } } }),
    prisma.eventTable.count({ where: { eventId } }),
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
