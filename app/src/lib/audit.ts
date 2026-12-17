import "server-only";
import { prisma } from "./db";
import type { SessionUser } from "./auth";
import type { Prisma } from "@/generated/prisma/client";

export async function audit(opts: {
  user?: SessionUser | null;
  actor?: string;
  eventId?: string | null;
  action: string;
  entity?: string;
  entityId?: string;
  details?: Prisma.InputJsonValue;
}) {
  await prisma.auditLog.create({
    data: {
      userId: opts.user?.id ?? null,
      actor: opts.actor ?? opts.user?.name ?? "Sistema",
      eventId: opts.eventId ?? null,
      action: opts.action,
      entity: opts.entity,
      entityId: opts.entityId,
      details: opts.details,
    },
  });
}
