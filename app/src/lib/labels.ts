export const EVENT_TYPES = {
  WEDDING: "Boda",
  FIFTEEN: "Fiesta de 15 años",
  BIRTHDAY: "Cumpleaños",
  CORPORATE: "Evento empresarial",
  ANNIVERSARY: "Aniversario",
  OTHER: "Otro",
} as const;
export type EventTypeKey = keyof typeof EVENT_TYPES;

export const EVENT_STATUS = {
  SCHEDULED: "Programado",
  DONE: "Realizado",
  CANCELLED: "Cancelado",
} as const;

export const LIST_STATUS = {
  PENDING: "Pendiente",
  IN_PROGRESS: "En preparación",
  RECEIVED: "Recibido",
  CLOSED: "Cerrado",
} as const;

export const ROLES = {
  ADMIN: "Administrador",
  ORGANIZER: "Organizador",
  RECEPTION: "Recepción",
  STOCK: "Bebidas (empleado)",
} as const;

export const VENDOR_ROLES = [
  "Fotógrafo",
  "Videógrafo",
  "DJ",
  "Cantante",
  "Músico",
  "Decorador",
  "Organizador",
  "Animador",
  "Maquillador",
  "Servicio técnico",
  "Otro",
];

export const SOURCES = { FORM: "Formulario", MANUAL: "Manual", IMPORT: "Importación", LATE: "Último momento" } as const;

export function buildTitle(input: {
  type: EventTypeKey;
  people?: { role: string; firstName: string; lastName: string }[];
  companyName?: string | null;
  corporateName?: string | null;
}): string {
  const p = input.people || [];
  const honoree = p.find((x) => x.role === "HONOREE");
  const p1 = p.find((x) => x.role === "PARTNER_1");
  const p2 = p.find((x) => x.role === "PARTNER_2");
  switch (input.type) {
    case "WEDDING":
      if (p1?.firstName && p2?.firstName) return `Boda de ${p1.firstName} y ${p2.firstName}`;
      return "Boda";
    case "FIFTEEN":
      return honoree?.firstName ? `15 años de ${`${honoree.firstName} ${honoree.lastName}`.trim()}` : "Fiesta de 15 años";
    case "BIRTHDAY":
      return honoree?.firstName ? `Cumpleaños de ${`${honoree.firstName} ${honoree.lastName}`.trim()}` : "Cumpleaños";
    case "CORPORATE":
      return [input.corporateName, input.companyName].filter(Boolean).join(" · ") || "Evento empresarial";
    case "ANNIVERSARY":
      return "Aniversario";
    default:
      return "Evento";
  }
}

export const DIETS = {
  CELIAC: "Celíaco",
  VEGETARIAN: "Vegetariano",
  VEGAN: "Vegano",
  LACTOSE: "Sin lactosa",
  DIABETIC: "Diabético",
  ALLERGY: "Alergia",
  OTHER: "Otro",
} as const;
export type DietKey = keyof typeof DIETS;
export const DIET_KEYS = Object.keys(DIETS) as DietKey[];
export const dietText = (types: string[], notes?: string | null) =>
  [types.map((t) => DIETS[t as DietKey] ?? t).join(", "), notes].filter(Boolean).join(" · ");
