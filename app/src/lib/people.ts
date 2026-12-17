import "server-only";
import { z } from "zod";
import { prisma } from "./db";
import { HttpError } from "./auth";
import { cleanName, searchKey, titleCase } from "./text";
import { ensureTable } from "./events";
import type { EntrySource } from "@/generated/prisma/client";

const nameField = (label: string) =>
  z.string().transform((s) => cleanName(s)).pipe(z.string().min(1, `Ingresá ${label}.`));

export const guestInput = z.object({
  firstName: nameField("el nombre"),
  lastName: nameField("el apellido"),
  tableNumber: z.union([z.coerce.number().int().min(1).max(999), z.null(), z.literal("")]).optional(),
  notes: z.string().max(500).optional().nullable(),
});

export const vendorInput = z.object({
  firstName: nameField("el nombre"),
  lastName: nameField("el apellido"),
  role: z.string().transform((s) => cleanName(s, 60)).pipe(z.string().min(1, "Indicá la profesión o función.")),
  phone: z.string().trim().max(30).optional().nullable(),
  notes: z.string().max(500).optional().nullable(),
});

export type GuestInput = z.infer<typeof guestInput>;

export async function createGuest(eventId: string, hasTables: boolean, g: GuestInput, source: EntrySource) {
  const firstName = titleCase(g.firstName);
  const lastName = titleCase(g.lastName);
  const tableId = hasTables && g.tableNumber ? await ensureTable(eventId, Number(g.tableNumber)) : null;
  return prisma.guest.create({
    data: { eventId, firstName, lastName, searchKey: searchKey(lastName, firstName), tableId, notes: g.notes || null, source },
    include: { table: true },
  });
}

export async function updateGuest(eventId: string, hasTables: boolean, guestId: string, g: Partial<GuestInput>) {
  const existing = await prisma.guest.findFirst({ where: { id: guestId, eventId } });
  if (!existing) throw new HttpError(404, "Invitado no encontrado.");
  const firstName = g.firstName !== undefined ? titleCase(g.firstName) : existing.firstName;
  const lastName = g.lastName !== undefined ? titleCase(g.lastName) : existing.lastName;
  let tableId = existing.tableId;
  if (g.tableNumber !== undefined) {
    tableId = hasTables && g.tableNumber ? await ensureTable(eventId, Number(g.tableNumber)) : null;
  }
  const updated = await prisma.guest.update({
    where: { id: guestId },
    data: {
      firstName,
      lastName,
      searchKey: searchKey(lastName, firstName),
      tableId,
      notes: g.notes !== undefined ? g.notes || null : existing.notes,
    },
    include: { table: true },
  });
  return { before: existing, after: updated };
}

export async function createVendor(eventId: string, v: z.infer<typeof vendorInput>, source: EntrySource) {
  const firstName = titleCase(v.firstName);
  const lastName = titleCase(v.lastName);
  return prisma.vendor.create({
    data: {
      eventId, firstName, lastName, searchKey: searchKey(lastName, firstName),
      role: v.role, phone: v.phone || null, notes: v.notes || null, source,
    },
  });
}

export function guestDTO(g: {
  id: string; firstName: string; lastName: string; tableId: string | null; notes: string | null;
  source: string; checkedInAt: Date | null; updatedAt: Date; createdAt: Date;
  table?: { number: number; name: string | null } | null;
}) {
  return {
    id: g.id,
    firstName: g.firstName,
    lastName: g.lastName,
    tableId: g.tableId,
    tableNumber: g.table?.number ?? null,
    tableName: g.table?.name ?? null,
    notes: g.notes,
    source: g.source,
    checkedInAt: g.checkedInAt,
    createdAt: g.createdAt,
  };
}

/** Bloqueo de recepción de datos desde el formulario público. */
export function assertFormOpen(listStatus: string) {
  if (listStatus === "CLOSED") throw new HttpError(423, "La recepción de datos para este evento está cerrada.");
}
