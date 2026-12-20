import { prisma } from "@/lib/db";
import { route, ok, readJson, fail } from "@/lib/api";
import { requireApiUser, MANAGERS } from "@/lib/auth";
import { getEventOr404 } from "@/lib/events";
import { audit } from "@/lib/audit";
import { eventExpensesState } from "@/lib/expensesServer";
import { normCategory } from "@/lib/expenses";
import { fMoney, round2 } from "@/lib/stock";
import { expenseSchema } from "../schema";

const patchSchema = expenseSchema.partial();

export const PATCH = route<{ id: string; xid: string }>(async (req, { params }) => {
  const me = await requireApiUser(MANAGERS);
  const { id, xid } = await params;
  await getEventOr404(id);
  const b = patchSchema.parse(await readJson(req));
  const cur = await prisma.eventExpense.findFirst({ where: { id: xid, eventId: id } });
  if (!cur) return fail(404, "Ese gasto ya no existe.");
  const category = b.category !== undefined ? normCategory(b.category) : cur.category;
  if (!category) return fail(400, "Elegí o escribí el rubro.");
  const quantity = b.quantity !== undefined ? round2(b.quantity) : Number(cur.quantity);
  const unitAmount = b.unitAmount !== undefined ? round2(b.unitAmount) : Number(cur.unitAmount);
  const x = await prisma.eventExpense.update({
    where: { id: xid },
    data: {
      category, quantity, unitAmount, amount: round2(quantity * unitAmount),
      detail: b.detail !== undefined ? b.detail?.trim() || null : undefined,
      notes: b.notes !== undefined ? b.notes?.trim() || null : undefined,
      paid: b.paid, updatedBy: me.name,
    },
  });
  const onlyPaid = b.paid !== undefined && Object.keys(b).length === 1;
  await audit({
    user: me, eventId: id, entity: "expense", entityId: xid,
    action: onlyPaid ? `Marcó como ${x.paid ? "pagado" : "no pagado"}: ${x.category} ${fMoney(Number(x.amount))}` : `Editó un gasto: ${x.category}${x.detail ? ` (${x.detail})` : ""} ${fMoney(Number(x.amount))}`,
  });
  return ok(await eventExpensesState(id));
});

export const DELETE = route<{ id: string; xid: string }>(async (_req, { params }) => {
  const me = await requireApiUser(MANAGERS);
  const { id, xid } = await params;
  const cur = await prisma.eventExpense.findFirst({ where: { id: xid, eventId: id } });
  if (!cur) return fail(404, "Ese gasto ya no existe.");
  await prisma.eventExpense.delete({ where: { id: xid } });
  await audit({ user: me, eventId: id, entity: "expense", entityId: xid, action: `Quitó un gasto: ${cur.category}${cur.detail ? ` (${cur.detail})` : ""} ${fMoney(Number(cur.amount))}` });
  return ok(await eventExpensesState(id));
});
