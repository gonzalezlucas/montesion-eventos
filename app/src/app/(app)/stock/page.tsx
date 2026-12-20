import { requirePageUser, MANAGERS } from "@/lib/auth";
import { StockAdmin } from "@/components/stock/StockAdmin";

export const metadata = { title: "Stock de bebidas" };

export default async function StockPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  await requirePageUser(MANAGERS);
  const { tab } = await searchParams;
  return <StockAdmin tab={tab || "stock"} />;
}
