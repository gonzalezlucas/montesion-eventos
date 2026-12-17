import { z } from "zod";
import { prisma } from "@/lib/db";
import { route, ok, readJson } from "@/lib/api";
import { requireApiUser, MANAGERS } from "@/lib/auth";
import { getEventOr404 } from "@/lib/events";
import { audit } from "@/lib/audit";
import { zonedToUtc, fmtDate } from "@/lib/tz";

const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("done") }),
  z.object({ action: z.literal("cancel") }),
  z.object({ action: z.literal("reopen") }),
  z.object({ action: z.literal("remind"), hours: z.number().int().min(1).max(24 * 14).default(24) }),
  z.object({
    action: z.literal("reschedule"),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Ingresá la nueva fecha."),
    startTime: z.string().regex(/^\d{2}:\d{2}$/, "Ingresá el horario."),
    endTime: z.string().regex(/^\d{2}:\d{2}$/).optional().or(z.literal("")),
  }),
  z.object({ action: z.literal("listStatus"), listStatus: z.enum(["PENDING", "IN_PROGRESS", "RECEIVED", "CLOSED"]) }),
]);

export const POST = route<{ id: string }>(async (req, { params }) => {
  const me = await requireApiUser(MANAGERS);
  const { id } = await params;
  const e = await getEventOr404(id);
  const body = schema.parse(await readJson(req));
  let action = "";
  switch (body.action) {
    case "done":
      await prisma.event.update({ where: { id }, data: { status: "DONE", completedAt: new Date(), remindAfter: null } });
      action = "Marcó el evento como realizado";
      break;
    case "cancel":
      await prisma.event.update({ where: { id }, data: { status: "CANCELLED", remindAfter: null } });
      action = "Marcó el evento como cancelado";
      break;
    case "reopen":
      await prisma.event.update({ where: { id }, data: { status: "SCHEDULED", completedAt: null } });
      action = "Volvió a marcar el evento como programado";
      break;
    case "remind":
      await prisma.event.update({ where: { id }, data: { remindAfter: new Date(Date.now() + body.hours * 36e5) } });
      action = "Pospuso el recordatorio de finalización";
      break;
    case "reschedule": {
      const startsAt = zonedToUtc(body.date, body.startTime);
      let endsAt: Date | null = null;
      if (body.endTime) {
        endsAt = zonedToUtc(body.date, body.endTime);
        if (endsAt <= startsAt) endsAt = new Date(endsAt.getTime() + 864e5);
      }
      await prisma.event.update({ where: { id }, data: { startsAt, endsAt, status: "SCHEDULED", remindAfter: null } });
      await prisma.notification.deleteMany({ where: { eventId: id, type: "PENDING_DONE" } });
      action = `Reprogramó el evento del ${fmtDate(e.startsAt)} al ${fmtDate(startsAt)}`;
      break;
    }
    case "listStatus":
      await prisma.event.update({ where: { id }, data: { listStatus: body.listStatus } });
      action = `Cambió el estado del listado a ${body.listStatus}`;
      break;
  }
  if (["done", "cancel"].includes(body.action)) {
    await prisma.notification.updateMany({ where: { eventId: id, type: "PENDING_DONE", readAt: null }, data: { readAt: new Date() } });
  }
  await audit({ user: me, eventId: id, action, entity: "event", entityId: id });
  return ok();
});
