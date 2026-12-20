// Stock de bebidas: tipos y utilidades compartidas entre el servidor y el navegador.

export type ProductVM = {
  id: string;
  name: string;
  category: string | null;
  unit: string;
  unitCost: number | null; // null cuando el usuario no ve costos (recepción)
  salonTarget: number;
  ranchoMin: number;
  stockSalon: number;
  stockRancho: number;
  active: boolean;
};

export type MovementVM = {
  productId: string;
  productName: string;
  unit: string;
  warehouse: "SALON" | "RANCHO";
  reason: "PURCHASE" | "TRANSFER" | "CONSUMPTION" | "ADJUST";
  delta: number;
  counted: number | null;
  unitCost: number | null;
};

export type OperationVM = {
  id: string;
  type: "PURCHASE" | "PREP" | "CLOSE" | "TRANSFER" | "ADJUST";
  event: { id: string; title: string; startsAt: string } | null;
  actor: string;
  notes: string | null;
  createdAt: string;
  voidedAt: string | null;
  voidedBy: string | null;
  movements: MovementVM[];
  /** Nombre claro de la operación y verbo para quién la hizo ("Contó: Juan"). */
  label: string;
  verb: string;
};

/** Nombre y verbo de cada operación según su tipo y momento. */
export function describeOp(type: OperationVM["type"], hasEvent: boolean, afterClose: boolean) {
  switch (type) {
    case "PURCHASE": return { label: "Ingreso de mercadería", verb: "Cargó" };
    case "PREP": return afterClose ? { label: "Reposición del salón", verb: "Repuso" } : { label: "Pase al salón antes del evento", verb: "Pasó" };
    case "CLOSE": return { label: "Conteo final del evento", verb: "Contó" };
    case "TRANSFER": return { label: "Pase al salón", verb: "Pasó" };
    case "ADJUST": return hasEvent ? { label: "Conteo del salón antes del evento", verb: "Contó" } : { label: "Ajuste de inventario", verb: "Ajustó" };
  }
}

/** Consumo de un producto en un evento (cierre). */
export type ConsumptionLine = {
  productId: string;
  name: string;
  unit: string;
  expected: number; // lo que debería haber en el salón al cerrar
  counted: number; // lo que se contó
  consumed: number; // expected - counted
  restocked: number; // lo que se repuso desde el Rancho
  cost: number | null; // consumed * costo unitario
};

export type EventStockState = {
  event: { id: string; title: string; startsAt: string; endsAt: string; status: string };
  canSeeCosts: boolean;
  canVoid: boolean;
  products: ProductVM[];
  preps: OperationVM[];
  close: (OperationVM & { lines: ConsumptionLine[]; total: number | null }) | null;
};

export const OP_LABEL: Record<OperationVM["type"], string> = {
  PURCHASE: "Ingreso de mercadería",
  PREP: "Pase al salón / reposición (evento)",
  CLOSE: "Conteo final del evento",
  TRANSFER: "Pase al salón",
  ADJUST: "Ajuste de inventario",
};

export const WAREHOUSE_LABEL = { SALON: "Salón", RANCHO: "Rancho" } as const;

export const UNIT_SUGGESTIONS = ["unidad", "botella", "lata", "caja", "pack", "barril", "bidón"];
export const CATEGORY_SUGGESTIONS = ["Agua", "Gaseosas", "Jugos", "Cervezas", "Vinos", "Espumantes", "Bebidas blancas", "Aperitivos", "Hielo", "Otros"];

export const round2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;

/** 12 · 12,5 · 0,25 */
export function fQty(n: number | null | undefined) {
  if (n == null || !Number.isFinite(n)) return "";
  return new Intl.NumberFormat("es-AR", { maximumFractionDigits: 2 }).format(n);
}

/** $ 12.345 (sin decimales si son cero) */
export function fMoney(n: number | null | undefined) {
  if (n == null || !Number.isFinite(n)) return "";
  return new Intl.NumberFormat("es-AR", {
    style: "currency", currency: "ARS", minimumFractionDigits: Number.isInteger(round2(n)) ? 0 : 2, maximumFractionDigits: 2,
  }).format(n);
}

/** Acepta "12", "12,5" o "12.5". Devuelve null si está vacío o no es un número. */
export function parseQty(s: string | number | null | undefined): number | null {
  if (typeof s === "number") return Number.isFinite(s) ? round2(s) : null;
  const t = (s ?? "").toString().trim().replace(/\s/g, "");
  if (!t) return null;
  // "1.234,5" → 1234.5 · "12,5" → 12.5 · "12.5" → 12.5
  const normalized = t.includes(",") ? t.replace(/\./g, "").replace(",", ".") : t;
  const n = Number(normalized);
  return Number.isFinite(n) ? round2(n) : null;
}

/** Cuánto falta en el Salón para llegar al nivel completo. */
export const missingInSalon = (p: Pick<ProductVM, "salonTarget" | "stockSalon">) => round2(Math.max(0, p.salonTarget - p.stockSalon));

/** El Rancho quedó por debajo del mínimo (hay que comprar). */
export const needsPurchase = (p: Pick<ProductVM, "ranchoMin" | "stockRancho" | "active">) => p.active && p.ranchoMin > 0 && p.stockRancho < p.ranchoMin;

/** Lo que se debería pasar del Rancho al Salón: lo que falta, sin superar lo que hay en el Rancho. */
export const suggestedTransfer = (p: Pick<ProductVM, "salonTarget" | "stockSalon" | "stockRancho">) =>
  round2(Math.max(0, Math.min(missingInSalon(p), p.stockRancho)));
