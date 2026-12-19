import { z } from "zod";
import { prisma } from "@/lib/db";
import { route, ok, readJson, fail } from "@/lib/api";
import { requireApiUser, ALL_ROLES } from "@/lib/auth";
import { getEventOr404 } from "@/lib/events";
import { audit } from "@/lib/audit";
import { scheduleState } from "@/lib/scheduleServer";
import { TIME_RE } from "@/lib/schedule";
import { cleanName } from "@/lib/text";

const schema = z.object({
  time: z.string().regex(TIME_RE, "Elegí una hora válida.").optional(),
  title: z.string().trim().min(1, "Escribí la actividad.").max(120, "La actividad es demasiado larga.").optional(),
  notes: z.string().max(1000, "La anotación es demasiado larga.").optional().nullable(),
  done: z.boolean().optional(),
});

export const PATCH = route<{ id: string; sid: string }>(async (req, { params }) => {
  const me = await requireApiUser(ALL_ROLES);
  const { id, sid } = await params;
  await getEventOr404(id);
  const b = schema.parse(await readJson(req));
  const cur = await prisma.scheduleItem.findFirst({ where: { id: sid, eventId: id } });
  if (!cur) return fail(404, "Ese momento ya no existe en el cronograma.");
  const title = b.title !== undefined ? cleanName(b.title, 120) : undefined;
  if (title === "") return fail(400, "Escribí la actividad.");
  const u = await prisma.scheduleItem.update({
    where: { id: sid },
    data: {
      time: b.time, title,
      notes: b.notes !== undefined ? b.notes?.trim() || null : undefined,
      ...(b.done !== undefined ? { done: b.done, doneAt: b.done ? new Date() : null } : {}),
      updatedBy: me.name,
    },
  });
  const what =
    b.done !== undefined && b.time === undefined && b.title === undefined && b.notes === undefined
      ? `${b.done ? "Marcó como realizado" : "Desmarcó"}: ${u.time} ${u.title}`
      : b.notes !== undefined && b.time === undefined && b.title === undefined
        ? `Anotó en el cronograma (${u.time} ${u.title}): ${u.notes ?? "sin anotación"}`
        : `Editó el cronograma: ${u.time} ${u.title}`;
  await audit({ user: me, eventId: id, entity: "schedule", entityId: sid, action: what.slice(0, 300) });
  return ok(await scheduleState(id));
});

export const DELETE = route<{ id: string; sid: string }>(async (_req, { params }) => {
  const me = await requireApiUser(ALL_ROLES);
  const { id, sid } = await params;
  const cur = await prisma.scheduleItem.findFirst({ where: { id: sid, eventId: id } });
  if (!cur) return fail(404, "Ese momento ya no existe en el cronograma.");
  await prisma.scheduleItem.delete({ where: { id: sid } });
  await audit({ user: me, eventId: id, entity: "schedule", entityId: sid, action: `Quitó del cronograma: ${cur.time} ${cur.title}` });
  return ok(await scheduleState(id));
});
