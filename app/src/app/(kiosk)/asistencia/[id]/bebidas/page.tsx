import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requirePageUser, STOCK_STAFF, isManager } from "@/lib/auth";
import { StockKiosk } from "@/components/stock/StockKiosk";

export const metadata = { title: "Bebidas" };

export default async function StockKioskPage({ params }: { params: Promise<{ id: string }> }) {
  const me = await requirePageUser(STOCK_STAFF);
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const e = await prisma.event.findUnique({ where: { id }, select: { id: true, title: true } });
  if (!e) notFound();
  return <StockKiosk event={e} user={{ isManager: isManager(me), stockOnly: me.role === "STOCK" }} />;
}
