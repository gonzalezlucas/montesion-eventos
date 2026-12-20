import { route, ok } from "@/lib/api";
import { requireApiUser, STOCK_STAFF, isManager } from "@/lib/auth";
import { listProducts } from "@/lib/stockServer";

export const GET = route(async (req) => {
  const me = await requireApiUser(STOCK_STAFF);
  const all = new URL(req.url).searchParams.get("all") === "1" && isManager(me);
  return ok({ products: await listProducts(me, all) });
});
