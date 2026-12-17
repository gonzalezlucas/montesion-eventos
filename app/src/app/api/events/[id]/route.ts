import { prisma } from "@/lib/db";
import { route, ok, readJson } from "@/lib/api";
import { requireApiUser, MANAGERS } from "@/lib/auth";
import { eventInput, toEventData } from "@/lib/eventSchema";
import { getEventOr404, syncInitialTables } from "@/lib/events";
import { audit } from "@/lib/audit";

export const PATCH = route<{ id: string }>(async (req, { params }) => {
  const me = await requireApiUser(MANAGERS);
  const { id } = await params;
  const before = await getEventOr404(id);
  const input = eventInput.parse(await readJson(req));
  const { data, people } = toEventData(input);
  await prisma.$transaction([
    prisma.eventPerson.deleteMany({ where: { eventId: id } }),
    prisma.event.update({ where: { id }, data: { ...data, people: { create: people } } }),
  ]);
  if (input.hasTables) await syncInitialTables(id, input.tableCount ?? null, input.tableNames);
  const changed = Object.entries(data)
    .filter(([k, v]) => String((before as Record<string, unknown>)[k] ?? "") !== String(v ?? ""))
    .map(([k]) => k);
  await audit({ user: me, eventId: id, action: "Editó la información del evento", entity: "event", entityId: id, details: { campos: changed } });
  return ok({ id });
});
