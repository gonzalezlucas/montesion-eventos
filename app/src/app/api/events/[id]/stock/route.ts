import { route, ok } from "@/lib/api";
import { requireApiUser, STOCK_STAFF } from "@/lib/auth";
import { getEventOr404 } from "@/lib/events";
import { eventStockState } from "@/lib/stockServer";

export const GET = route<{ id: string }>(async (_req, { params }) => {
  const me = await requireApiUser(STOCK_STAFF);
  const { id } = await params;
  await getEventOr404(id);
  return ok(await eventStockState(id, me));
});
