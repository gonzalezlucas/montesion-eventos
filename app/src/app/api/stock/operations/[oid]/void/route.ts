import { route, ok, fail } from "@/lib/api";
import { requireApiUser, MANAGERS } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { voidOperation } from "@/lib/stockServer";
import { OP_LABEL } from "@/lib/stock";

export const POST = route<{ oid: string }>(async (_req, { params }) => {
  const me = await requireApiUser(MANAGERS);
  const { oid } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(oid)) return fail(404, "La operación no existe.");
  const op = await voidOperation(me, oid);
  await audit({ user: me, eventId: op.eventId, entity: "stock", entityId: oid, action: `Anuló: ${OP_LABEL[op.type]}` });
  return ok();
});
