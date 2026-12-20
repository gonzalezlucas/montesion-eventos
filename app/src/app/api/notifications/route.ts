import { z } from "zod";
import { prisma } from "@/lib/db";
import { route, ok, readJson } from "@/lib/api";
import { requireApiUser, ALL_ROLES, isManager } from "@/lib/auth";
import { sweepNotifications } from "@/lib/notifications";

export const GET = route(async () => {
  const me = await requireApiUser(ALL_ROLES);
  if (isManager(me)) await sweepNotifications();
  const [items, unread] = await Promise.all([
    prisma.notification.findMany({ where: { userId: me.id }, orderBy: { createdAt: "desc" }, take: 40 }),
    prisma.notification.count({ where: { userId: me.id, readAt: null } }),
  ]);
  return ok({ items, unread });
});

const schema = z.object({ ids: z.array(z.string().uuid()).max(200).optional(), all: z.boolean().optional() });

export const POST = route(async (req) => {
  const me = await requireApiUser(ALL_ROLES);
  const { ids, all } = schema.parse(await readJson(req));
  await prisma.notification.updateMany({
    where: { userId: me.id, readAt: null, ...(all ? {} : { id: { in: ids || [] } }) },
    data: { readAt: new Date() },
  });
  return ok();
});
