import { prisma } from "@/lib/db";
import { route, ok, readJson, fail } from "@/lib/api";
import { requireApiUser, MANAGERS } from "@/lib/auth";
import { getEventOr404 } from "@/lib/events";
import { audit } from "@/lib/audit";
import { eventExpensesState } from "@/lib/expensesServer";
import { normCategory } from "@/lib/expenses";
import { fMoney, round2 } from "@/lib/stock";
import { expenseSchema } from "./schema";

export const GET = route<{ id: string }>(async (_req, { params }) => {
  await requireApiUser(MANAGERS);
  const { id } = await params;
  await getEventOr404(id);
  return ok(await eventExpensesState(id));
});

export const POST = route<{ id: string }>(async (req, { params }) => {
  const me = await requireApiUser(MANAGERS);
  const { id } = await params;
  await getEventOr404(id);
  const b = expenseSchema.parse(await readJson(req));
  const category = normCategory(b.category);
  if (!category) return fail(400, "Elegí o escribí el rubro.");
  const quantity = round2(b.quantity), unitAmount = round2(b.unitAmount);
  const x = await prisma.eventExpense.create({
    data: {
      eventId: id, category, detail: b.detail?.trim() || null, quantity, unitAmount, amount: round2(quantity * unitAmount),
      paid: b.paid, notes: b.notes?.trim() || null, updatedBy: me.name,
    },
  });
  await audit({ user: me, eventId: id, entity: "expense", entityId: x.id, action: `Cargó un gasto: ${category}${x.detail ? ` (${x.detail})` : ""} ${fMoney(Number(x.amount))}` });
  return ok(await eventExpensesState(id));
});
