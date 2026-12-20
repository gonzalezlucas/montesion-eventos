// Gastos del evento: tipos y utilidades compartidas entre el servidor y el navegador.

export type ExpenseVM = {
  id: string;
  category: string;
  detail: string | null;
  quantity: number;
  unitAmount: number;
  amount: number;
  paid: boolean;
  notes: string | null;
  updatedBy: string | null;
  createdAt: string;
};

export type EventExpensesState = {
  items: ExpenseVM[];
  /** Totales por rubro, de mayor a menor. */
  byCategory: { category: string; amount: number; count: number }[];
  servicesTotal: number;
  paidTotal: number;
  /** Costo de la bebida consumida según el cierre del Salón (null si todavía no se cerró). */
  drinks: { total: number; closedAt: string; units: number } | null;
  total: number;
  guests: number;
  present: number;
  /** Rubros usados antes en otros eventos, para sugerir. */
  knownCategories: string[];
};

export const EXPENSE_CATEGORIES = [
  "Mozos", "Limpieza", "DJ", "Barman", "Seguridad", "Cocina", "Catering", "Fotografía y video",
  "Sonido e iluminación", "Decoración", "Animación", "Ambulancia / emergencias", "Valet parking", "Otros",
];

/** El rubro con la primera letra en mayúscula y los espacios normalizados. */
export function normCategory(s: string) {
  const t = s.replace(/\s+/g, " ").trim();
  return t ? t.charAt(0).toLocaleUpperCase("es") + t.slice(1) : "";
}

/** Rubro "Bebida" del panel: es el consumo del Salón, no un gasto cargado a mano. */
export const DRINKS_LABEL = "Bebida consumida";
