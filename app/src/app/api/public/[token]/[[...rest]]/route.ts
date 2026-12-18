import { z } from "zod";
import { prisma } from "@/lib/db";
import { handle, ok, fail, readJson, checkOrigin } from "@/lib/api";
import { HttpError } from "@/lib/auth";
import { createGuest, createVendor, guestInput, updateGuest, vendorInput, guestDTO } from "@/lib/people";
import { audit } from "@/lib/audit";
import { notifyManagers } from "@/lib/notifications";
import { searchKey, titleCase } from "@/lib/text";
import { fmtDate } from "@/lib/tz";
import { assertTablesExist, formClosedReason } from "@/lib/events";

type Ctx = { params: Promise<{ token: string; rest?: string[] }> };
const ACTOR = "Cliente (formulario web)";
const MAX_GUESTS = 3000;

async function resolve(token: string) {
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) throw new HttpError(404, "El enlace no es válido.");
  const link = await prisma.submissionLink.findUnique({ where: { token }, include: { event: true } });
  if (!link || !link.active) throw new HttpError(404, "Este enlace no es válido o fue desactivado. Comunicate con Montesion Eventos.");
  if (link.expiresAt && link.expiresAt < new Date()) throw new HttpError(410, "Este enlace venció. Comunicate con Montesion Eventos para recibir uno nuevo.");
  const closed = formClosedReason(link.event);
  if (closed) throw new HttpError(410, `${closed} La carga de datos para este evento ya no está disponible.`);
  return link;
}

function assertWritable(listStatus: string) {
  if (listStatus === "CLOSED") throw new HttpError(423, "La recepción de datos para este evento está cerrada. Comunicate con Montesion Eventos si necesitás hacer cambios.");
}

/** Registra modificaciones: marca el listado en preparación o avisa si ya había sido enviado. */
async function touched(eventId: string, listStatus: string, title: string, what: string) {
  if (listStatus === "PENDING") await prisma.event.update({ where: { id: eventId }, data: { listStatus: "IN_PROGRESS" } });
  await audit({ actor: ACTOR, eventId, action: what, entity: "form" });
  if (listStatus === "RECEIVED") {
    const hour = new Date().toISOString().slice(0, 13);
    await notifyManagers({
      type: "LIST_MODIFIED",
      title: `El cliente modificó el listado: ${title}`,
      body: `Se registraron cambios después de haber enviado el listado (${what}).`,
      eventId,
      link: `/eventos/${eventId}?tab=historial`,
      dedupeKey: `modified:${eventId}:${hour}`,
    });
  }
}

async function snapshot(eventId: string) {
  const [event, guests, vendors, tables] = await Promise.all([
    prisma.event.findUniqueOrThrow({ where: { id: eventId } }),
    prisma.guest.findMany({ where: { eventId }, include: { table: true }, orderBy: [{ createdAt: "desc" }] }),
    prisma.vendor.findMany({ where: { eventId }, orderBy: [{ createdAt: "desc" }] }),
    prisma.eventTable.findMany({ where: { eventId }, orderBy: { number: "asc" }, select: { number: true, name: true, _count: { select: { guests: true } } } }),
  ]);
  return {
    event: {
      title: event.title,
      date: fmtDate(event.startsAt),
      startsAt: event.startsAt,
      hasTables: event.hasTables,
      listStatus: event.listStatus,
      tableCount: event.tableCount,
      hasSpecialDiets: event.hasSpecialDiets,
    },
    tables: tables
      .filter((t) => !event.tableCount || t.number <= event.tableCount || t._count.guests > 0)
      .map((t) => ({ number: t.number, name: t.name })),
    guests: guests.map((g) => {
      const d = guestDTO(g);
      return { id: d.id, firstName: d.firstName, lastName: d.lastName, tableNumber: d.tableNumber, tableName: d.tableName, dietTypes: d.dietTypes, dietNotes: d.dietNotes };
    }),
    vendors: vendors.map((v) => ({ id: v.id, firstName: v.firstName, lastName: v.lastName, role: v.role, phone: v.phone, notes: v.notes })),
  };
}

export const GET = handle(async (_req: Request, { params }: Ctx) => {
  const { token, rest = [] } = await params;
  if (rest.length) return fail(404, "No encontrado.");
  const link = await resolve(token);
  await prisma.submissionLink.update({ where: { id: link.id }, data: { lastAccessAt: new Date() } });
  return ok(await snapshot(link.eventId), { headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" } });
});

export const POST = handle(async (req: Request, { params }: Ctx) => {
  checkOrigin(req);
  const { token, rest = [] } = await params;
  const link = await resolve(token);
  const e = link.event;
  const [section, sub] = rest;
  assertWritable(e.listStatus);

  if (section === "guests" && !sub) {
    if ((await prisma.guest.count({ where: { eventId: e.id } })) >= MAX_GUESTS) return fail(400, "Se alcanzó el máximo de invitados permitidos.");
    const g = await createGuest(e.id, e.hasTables, guestInput.parse(await readJson(req)), "FORM");
    await touched(e.id, e.listStatus, e.title, `agregó a ${g.lastName}, ${g.firstName}`);
    return ok(await snapshot(e.id));
  }
  if (section === "guests" && sub === "bulk") {
    const { guests } = z.object({ guests: z.array(guestInput).min(1).max(1000) }).parse(await readJson(req));
    const current = await prisma.guest.count({ where: { eventId: e.id } });
    if (current + guests.length > MAX_GUESTS) return fail(400, "Se superaría el máximo de invitados permitidos.");
    if (e.hasTables) await assertTablesExist(e.id, guests.map((g) => (g.tableNumber ? Number(g.tableNumber) : null)));
    for (const g of guests) await createGuest(e.id, e.hasTables, g, "FORM");
    await touched(e.id, e.listStatus, e.title, `cargó ${guests.length} invitados con carga múltiple`);
    return ok(await snapshot(e.id));
  }
  if (section === "vendors" && !sub) {
    const v = await createVendor(e.id, vendorInput.parse(await readJson(req)), "FORM");
    await touched(e.id, e.listStatus, e.title, `agregó al proveedor ${v.lastName}, ${v.firstName} (${v.role})`);
    return ok(await snapshot(e.id));
  }
  if (section === "diets" && !sub) {
    const { answer } = z.object({ answer: z.boolean() }).parse(await readJson(req));
    if (e.hasSpecialDiets !== answer) {
      await prisma.event.update({ where: { id: e.id }, data: { hasSpecialDiets: answer } });
      if (!answer) await prisma.guest.updateMany({ where: { eventId: e.id }, data: { dietTypes: [], dietNotes: null } });
      await touched(e.id, e.listStatus, e.title, `indicó que ${answer ? "hay" : "no hay"} invitados con alimentación especial`);
    }
    return ok(await snapshot(e.id));
  }
  if (section === "submit") {
    const [guestCount, vendorCount, previous] = await Promise.all([
      prisma.guest.count({ where: { eventId: e.id } }),
      prisma.vendor.count({ where: { eventId: e.id } }),
      prisma.submission.count({ where: { eventId: e.id } }),
    ]);
    if (guestCount === 0) return fail(400, "Agregá al menos un invitado antes de finalizar.");
    if (e.hasSpecialDiets == null) return fail(400, "Respondé si hay invitados con alimentación especial antes de finalizar.");
    const dietCount = await prisma.guest.count({ where: { eventId: e.id, NOT: { dietTypes: { isEmpty: true } } } });
    if (e.hasSpecialDiets && dietCount === 0) return fail(400, "Indicaste que hay invitados con alimentación especial: marcá al menos uno antes de finalizar.");
    await prisma.submission.create({ data: { eventId: e.id, linkId: link.id, guestCount, vendorCount, isModification: previous > 0 } });
    await prisma.event.update({ where: { id: e.id }, data: { listStatus: "RECEIVED" } });
    await audit({ actor: ACTOR, eventId: e.id, action: `${previous ? "Volvió a enviar" : "Finalizó y envió"} el listado (${guestCount} invitados, ${vendorCount} proveedores)`, entity: "form" });
    await notifyManagers({
      type: previous ? "LIST_MODIFIED" : "LIST_RECEIVED",
      title: previous ? `Listado actualizado: ${e.title}` : `Listado recibido: ${e.title}`,
      body: `${guestCount} invitados y ${vendorCount} proveedores.${dietCount ? ` ${dietCount} con alimentación especial.` : ""}`,
      eventId: e.id,
      link: `/eventos/${e.id}?tab=invitados`,
    });
    return ok(await snapshot(e.id));
  }
  return fail(404, "No encontrado.");
});

export const PATCH = handle(async (req: Request, { params }: Ctx) => {
  checkOrigin(req);
  const { token, rest = [] } = await params;
  const link = await resolve(token);
  const e = link.event;
  assertWritable(e.listStatus);
  const [section, id] = rest;
  if (!id || !/^[0-9a-f-]{36}$/i.test(id)) return fail(404, "No encontrado.");
  if (section === "guests") {
    const input = guestInput.partial().parse(await readJson(req));
    const { after } = await updateGuest(e.id, e.hasTables, id, input);
    const what = input.dietTypes !== undefined && input.firstName === undefined
      ? `actualizó la alimentación especial de ${after.lastName}, ${after.firstName}`
      : `editó a ${after.lastName}, ${after.firstName}`;
    await touched(e.id, e.listStatus, e.title, what);
    return ok(await snapshot(e.id));
  }
  if (section === "vendors") {
    const v = vendorInput.parse(await readJson(req));
    const existing = await prisma.vendor.findFirst({ where: { id, eventId: e.id } });
    if (!existing) return fail(404, "Proveedor no encontrado.");
    const firstName = titleCase(v.firstName), lastName = titleCase(v.lastName);
    await prisma.vendor.update({
      where: { id },
      data: { firstName, lastName, searchKey: searchKey(lastName, firstName), role: v.role, phone: v.phone || null, notes: v.notes || null },
    });
    await touched(e.id, e.listStatus, e.title, `editó al proveedor ${lastName}, ${firstName}`);
    return ok(await snapshot(e.id));
  }
  return fail(404, "No encontrado.");
});

export const DELETE = handle(async (req: Request, { params }: Ctx) => {
  checkOrigin(req);
  const { token, rest = [] } = await params;
  const link = await resolve(token);
  const e = link.event;
  assertWritable(e.listStatus);
  const [section, id] = rest;
  if (!id || !/^[0-9a-f-]{36}$/i.test(id)) return fail(404, "No encontrado.");
  if (section === "guests") {
    const g = await prisma.guest.findFirst({ where: { id, eventId: e.id } });
    if (!g) return fail(404, "Invitado no encontrado.");
    if (g.checkedInAt) return fail(400, "No se puede eliminar un invitado que ya ingresó.");
    await prisma.guest.delete({ where: { id } });
    await touched(e.id, e.listStatus, e.title, `eliminó a ${g.lastName}, ${g.firstName}`);
    return ok(await snapshot(e.id));
  }
  if (section === "vendors") {
    const v = await prisma.vendor.findFirst({ where: { id, eventId: e.id } });
    if (!v) return fail(404, "Proveedor no encontrado.");
    await prisma.vendor.delete({ where: { id } });
    await touched(e.id, e.listStatus, e.title, `eliminó al proveedor ${v.lastName}, ${v.firstName}`);
    return ok(await snapshot(e.id));
  }
  return fail(404, "No encontrado.");
});
