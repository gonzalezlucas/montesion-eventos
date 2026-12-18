import { z } from "zod";
import { prisma } from "@/lib/db";
import { route, ok, readJson, fail } from "@/lib/api";
import { requireApiUser, MANAGERS, randomToken } from "@/lib/auth";
import { getEventOr404, eventEnd, formClosedReason } from "@/lib/events";
import { getSettings, appUrl } from "@/lib/settings";
import { audit } from "@/lib/audit";
import { toWhatsAppNumber } from "@/lib/text";
import { fmtLong } from "@/lib/tz";

async function linkState(eventId: string, to = 0) {
  const [e, link, settings, submissions] = await Promise.all([
    prisma.event.findUniqueOrThrow({ where: { id: eventId } }),
    prisma.submissionLink.findFirst({ where: { eventId }, orderBy: { createdAt: "desc" } }),
    getSettings(),
    prisma.submission.findMany({ where: { eventId }, orderBy: { createdAt: "desc" }, take: 10 }),
  ]);
  const url = link ? `${appUrl()}/invitados/${link.token}` : null;
  const contacts = [{ name: e.contactName, phone: e.contactPhone }, ...((e.extraContacts as { name: string; phone: string }[] | null) ?? [])];
  const recipient = contacts[to] ?? contacts[0];
  const phone = toWhatsAppNumber(recipient.phone);
  const message = url
    ? settings.whatsappTemplate
        .replaceAll("{enlace}", url)
        .replaceAll("{evento}", e.title)
        .replaceAll("{fecha}", fmtLong(e.startsAt))
        .replaceAll("{contacto}", recipient.name)
    : null;
  const closedReason = formClosedReason(e);
  const expired = Boolean(closedReason || (link?.expiresAt && link.expiresAt < new Date()));
  return {
    link: link && {
      id: link.id, active: link.active, expiresAt: link.expiresAt, createdAt: link.createdAt,
      lastAccessAt: link.lastAccessAt, lastSentAt: link.lastSentAt, revokedAt: link.revokedAt, expired,
    },
    closedReason,
    eventEndsAt: eventEnd(e),
    url,
    phone,
    whatsappUrl: url && phone ? `https://wa.me/${phone}?text=${encodeURIComponent(message!)}` : null,
    message,
    listStatus: e.listStatus,
    submissions,
    expiryDays: settings.linkExpiryDays,
  };
}

export const GET = route<{ id: string }>(async (_req, { params }) => {
  await requireApiUser(MANAGERS);
  const { id } = await params;
  await getEventOr404(id);
  return ok(await linkState(id));
});

const schema = z.object({
  action: z.enum(["request", "create", "regenerate", "deactivate", "activate", "close", "reopen", "sent", "expiry"]),
  expiresAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
  to: z.number().int().min(0).max(10).optional(),
});

export const POST = route<{ id: string }>(async (req, { params }) => {
  const me = await requireApiUser(MANAGERS);
  const { id } = await params;
  const e = await getEventOr404(id);
  const { action, expiresAt, to = 0 } = schema.parse(await readJson(req));
  const current = await prisma.submissionLink.findFirst({ where: { eventId: id }, orderBy: { createdAt: "desc" } });

  const newLink = async () => {
    await prisma.submissionLink.updateMany({ where: { eventId: id, active: true }, data: { active: false, revokedAt: new Date() } });
    // Sin vencimiento propio: deja de funcionar cuando el evento finaliza (o antes, si se fija una fecha).
    return prisma.submissionLink.create({ data: { eventId: id, token: randomToken(24), expiresAt: null } });
  };

  let msg = "";
  switch (action) {
    case "request":
    case "create":
      if (formClosedReason(e)) return fail(400, `${formClosedReason(e)} No se puede enviar el formulario al cliente.`);
      if (!current || !current.active || (current.expiresAt && current.expiresAt < new Date())) {
        await newLink();
        msg = "Generó un enlace privado para el formulario";
      }
      if (action === "request") {
        await prisma.submissionLink.updateMany({ where: { eventId: id, active: true }, data: { lastSentAt: new Date() } });
        msg = current?.lastSentAt ? "Reenvió la solicitud de listado por WhatsApp" : "Solicitó el listado de invitados por WhatsApp";
      }
      break;
    case "sent":
      await prisma.submissionLink.updateMany({ where: { eventId: id, active: true }, data: { lastSentAt: new Date() } });
      msg = "Reenvió la solicitud de listado por WhatsApp";
      break;
    case "regenerate":
      await newLink();
      msg = "Generó un enlace nuevo (el anterior quedó desactivado)";
      break;
    case "deactivate":
      if (!current) return fail(400, "No hay enlace generado.");
      await prisma.submissionLink.update({ where: { id: current.id }, data: { active: false, revokedAt: new Date() } });
      msg = "Desactivó el enlace del formulario";
      break;
    case "activate":
      if (!current) return fail(400, "No hay enlace generado.");
      await prisma.submissionLink.update({ where: { id: current.id }, data: { active: true, revokedAt: null } });
      msg = "Reactivó el enlace del formulario";
      break;
    case "close":
      await prisma.event.update({ where: { id }, data: { listStatus: "CLOSED" } });
      msg = "Cerró la recepción de datos";
      break;
    case "reopen":
      await prisma.event.update({ where: { id }, data: { listStatus: "IN_PROGRESS" } });
      msg = "Reabrió el formulario para el cliente";
      break;
    case "expiry":
      if (!current) return fail(400, "No hay enlace generado.");
      await prisma.submissionLink.update({
        where: { id: current.id },
        data: { expiresAt: expiresAt ? new Date(`${expiresAt}T23:59:59-03:00`) : null },
      });
      msg = "Cambió el vencimiento del enlace";
      break;
  }
  if (msg) await audit({ user: me, eventId: id, entity: "link", action: msg });
  return ok(await linkState(id, to));
});
