import { z } from "zod";
import { prisma } from "@/lib/db";
import { route, ok, readJson, fail } from "@/lib/api";
import { requireApiUser, ALL_ROLES } from "@/lib/auth";
import { getEventOr404 } from "@/lib/events";
import { audit } from "@/lib/audit";
import { scheduleState } from "@/lib/scheduleServer";
import { parseScheduleText, TIME_RE } from "@/lib/schedule";
import { cleanName } from "@/lib/text";

export const GET = route<{ id: string }>(async (_req, { params }) => {
  await requireApiUser(ALL_ROLES);
  const { id } = await params;
  await getEventOr404(id);
  return ok(await scheduleState(id));
});

const itemSchema = z.object({
  time: z.string().regex(TIME_RE, "Elegí una hora válida."),
  title: z.string().trim().min(1, "Escribí la actividad.").max(120, "La actividad es demasiado larga."),
  notes: z.string().max(1000, "La anotación es demasiado larga.").optional().nullable(),
});
const schema = z.union([
  z.object({ action: z.literal("add") }).extend(itemSchema.shape),
  z.object({ action: z.literal("import"), text: z.string().max(20000), replace: z.boolean().default(false) }),
  z.object({ action: z.literal("reset-done") }),
]);

export const POST = route<{ id: string }>(async (req, { params }) => {
  const me = await requireApiUser(ALL_ROLES);
  const { id } = await params;
  await getEventOr404(id);
  const body = schema.parse(await readJson(req));

  if (body.action === "add") {
    const title = cleanName(body.title, 120);
    if (!title) return fail(400, "Escribí la actividad.");
    const it = await prisma.scheduleItem.create({
      data: { eventId: id, time: body.time, title, notes: body.notes?.trim() || null, updatedBy: me.name },
    });
    await audit({ user: me, eventId: id, entity: "schedule", entityId: it.id, action: `Agregó al cronograma: ${it.time} ${it.title}` });
  } else if (body.action === "import") {
    if (me.role === "RECEPTION") return fail(403, "No tenés permisos para esta acción.");
    const parsed = parseScheduleText(body.text);
    if (!parsed.length) return fail(400, "No se encontraron horarios. Cada línea debe empezar con la hora, por ejemplo «20:00hs Llegada de invitados».");
    await prisma.$transaction(async (tx) => {
      if (body.replace) await tx.scheduleItem.deleteMany({ where: { eventId: id } });
      await tx.scheduleItem.createMany({ data: parsed.map((p) => ({ eventId: id, time: p.time, title: cleanName(p.title, 120), updatedBy: me.name })) });
    });
    await audit({ user: me, eventId: id, entity: "schedule", action: `${body.replace ? "Reemplazó" : "Completó"} el cronograma desde texto (${parsed.length} momentos)` });
  } else {
    await prisma.scheduleItem.updateMany({ where: { eventId: id, done: true }, data: { done: false, doneAt: null, updatedBy: me.name } });
    await audit({ user: me, eventId: id, entity: "schedule", action: "Desmarcó todos los momentos realizados del cronograma" });
  }
  return ok(await scheduleState(id));
});
