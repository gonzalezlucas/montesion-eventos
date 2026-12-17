import { z } from "zod";
import { route, ok, readJson } from "@/lib/api";
import { requireApiUser, MANAGERS } from "@/lib/auth";
import { getEventOr404, assertTablesExist } from "@/lib/events";
import { createGuest, guestInput } from "@/lib/people";
import { audit } from "@/lib/audit";

const schema = z.object({ guests: z.array(guestInput).min(1).max(1500) });

export const POST = route<{ id: string }>(async (req, { params }) => {
  const me = await requireApiUser(MANAGERS);
  const { id } = await params;
  const e = await getEventOr404(id);
  const { guests } = schema.parse(await readJson(req));
  if (e.hasTables) await assertTablesExist(id, guests.map((g) => (g.tableNumber ? Number(g.tableNumber) : null)));
  for (const g of guests) await createGuest(id, e.hasTables, g, "MANUAL");
  await audit({ user: me, eventId: id, entity: "guest", action: `Agregó ${guests.length} invitados mediante carga múltiple` });
  return ok({ created: guests.length });
});
