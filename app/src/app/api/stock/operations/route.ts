import { z } from "zod";
import { prisma } from "@/lib/db";
import { route, ok, readJson, fail } from "@/lib/api";
import { requireApiUser, ALL_ROLES } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { createOperation, listOperations, saveAliases } from "@/lib/stockServer";
import { OP_LABEL, round2 } from "@/lib/stock";

const uuid = z.string().regex(/^[0-9a-f-]{36}$/i, "Producto inválido.");
const qty = z.number({ error: "Revisá las cantidades." }).min(0, "Las cantidades no pueden ser negativas.").max(1_000_000, "Revisá las cantidades.").transform(round2);
const positive = qty.refine((v) => v > 0, "Las cantidades tienen que ser mayores a cero.");
const notes = z.string().max(500, "La nota es demasiado larga.").optional().nullable();
const eventId = z.string().regex(/^[0-9a-f-]{36}$/i, "Evento inválido.");

const schema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("PURCHASE"), notes,
    lines: z.array(z.object({ productId: uuid, quantity: positive, unitCost: qty.optional().nullable() })).min(1, "Cargá al menos un producto.").max(500),
    // Cómo figuraba cada producto en la factura, para reconocerlo solo la próxima vez.
    aliases: z.array(z.object({ text: z.string().max(200), productId: uuid, factor: positive })).max(500).optional(),
  }),
  z.object({ type: z.literal("PREP"), eventId, notes, lines: z.array(z.object({ productId: uuid, quantity: positive })).min(1, "No hay nada para pasar al salón.").max(500) }),
  z.object({ type: z.literal("TRANSFER"), notes, lines: z.array(z.object({ productId: uuid, quantity: positive })).min(1, "Cargá al menos un producto.").max(500) }),
  z.object({ type: z.literal("CLOSE"), eventId, notes, lines: z.array(z.object({ productId: uuid, counted: qty, restock: qty })).min(1, "Cargá el conteo del salón.").max(500) }),
  z.object({ type: z.literal("ADJUST"), notes, lines: z.array(z.object({ productId: uuid, warehouse: z.enum(["SALON", "RANCHO"]), counted: qty })).min(1, "Cargá al menos un producto.").max(1000) }),
]);

// Recepción (el personal en la tablet) puede completar el salón y cargar el cierre del evento.
const STAFF_TYPES = new Set(["PREP", "CLOSE"]);

export const GET = route(async (req) => {
  const me = await requireApiUser(ALL_ROLES);
  const sp = new URL(req.url).searchParams;
  const ev = sp.get("eventId");
  if (me.role === "RECEPTION" && !ev) return fail(403, "No tenés permisos para esta acción.");
  const type = sp.get("type");
  const operations = await listOperations(
    me,
    {
      ...(ev ? { eventId: ev } : {}),
      ...(type && type in OP_LABEL ? { type: type as keyof typeof OP_LABEL } : {}),
    },
    Math.min(300, Number(sp.get("limit")) || 100),
  );
  return ok({ operations });
});

export const POST = route(async (req) => {
  const me = await requireApiUser(ALL_ROLES);
  const b = schema.parse(await readJson(req));
  if (me.role === "RECEPTION" && !STAFF_TYPES.has(b.type)) return fail(403, "No tenés permisos para esta acción.");
  let ev: { id: string; title: string; status: string } | null = null;
  if ("eventId" in b) {
    ev = await prisma.event.findUnique({ where: { id: b.eventId }, select: { id: true, title: true, status: true } });
    if (!ev) return fail(404, "Evento no encontrado.");
    if (ev.status === "CANCELLED") return fail(400, "El evento está cancelado.");
  }
  const id = await createOperation(me, b);
  if (b.type === "PURCHASE" && b.aliases?.length) await saveAliases(b.aliases);
  await audit({
    user: me, eventId: ev?.id, entity: "stock", entityId: id,
    action: `${OP_LABEL[b.type]}: ${b.lines.length} producto${b.lines.length === 1 ? "" : "s"}${ev ? ` (${ev.title})` : ""}`,
  });
  return ok({ id });
});
