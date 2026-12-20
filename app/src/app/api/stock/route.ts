import { route, ok } from "@/lib/api";
import { requireApiUser, ALL_ROLES } from "@/lib/auth";
import { listProducts } from "@/lib/stockServer";

export const GET = route(async (req) => {
  const me = await requireApiUser(ALL_ROLES);
  const all = new URL(req.url).searchParams.get("all") === "1" && me.role !== "RECEPTION";
  return ok({ products: await listProducts(me, all) });
});
