import { z } from "zod";
import { zonedToUtc } from "./tz";
import { buildTitle } from "./labels";
import { cleanName } from "./text";

const name = z.string().trim().max(80);
export const personSchema = z.object({
  role: z.enum(["PARTNER_1", "PARTNER_2", "HONOREE"]),
  firstName: name,
  lastName: name,
});

export const contactSchema = z.object({
  name: z.string().trim().min(2, "Ingresá el nombre de cada contacto adicional.").max(120),
  phone: z.string().trim().min(6, "Ingresá un celular válido para cada contacto adicional.").max(30),
});
export type ExtraContact = z.infer<typeof contactSchema>;

export const eventInput = z
  .object({
    type: z.enum(["WEDDING", "FIFTEEN", "BIRTHDAY", "CORPORATE", "ANNIVERSARY", "OTHER"]),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Ingresá la fecha del evento."),
    startTime: z.string().regex(/^\d{2}:\d{2}$/, "Ingresá el horario de inicio."),
    endTime: z.string().regex(/^\d{2}:\d{2}$/).optional().or(z.literal("")),
    contactName: z.string().trim().min(2, "Ingresá el nombre de la persona de contacto.").max(120),
    contactPhone: z.string().trim().min(6, "Ingresá un teléfono celular válido.").max(30),
    extraContacts: z.array(contactSchema).max(10).default([]),
    estimatedGuests: z.coerce.number().int().min(0).max(5000).optional().nullable(),
    internalNotes: z.string().max(4000).optional().nullable(),
    people: z.array(personSchema).max(3).default([]),
    companyName: z.string().trim().max(120).optional().nullable(),
    corporateName: z.string().trim().max(120).optional().nullable(),
    title: z.string().trim().max(160).optional().nullable(),
    titleCustomized: z.boolean().default(false),
    hasTables: z.boolean(),
    tableCount: z.coerce.number().int().min(1).max(300).optional().nullable(),
    tableCapacity: z.coerce.number().int().min(1).max(100).optional().nullable(),
    tableNames: z.array(z.string().max(60)).max(300).optional(),
  })
  .superRefine((v, ctx) => {
    if (v.type === "WEDDING") {
      for (const r of ["PARTNER_1", "PARTNER_2"] as const) {
        const p = v.people.find((x) => x.role === r);
        if (!p?.firstName || !p?.lastName)
          ctx.addIssue({ code: "custom", message: "Ingresá nombre y apellido de ambas personas.", path: ["people"] });
      }
    }
    if (v.type === "FIFTEEN" || v.type === "BIRTHDAY") {
      const p = v.people.find((x) => x.role === "HONOREE");
      if (!p?.firstName || !p?.lastName)
        ctx.addIssue({ code: "custom", message: "Ingresá nombre y apellido de la persona homenajeada.", path: ["people"] });
    }
    if (v.type === "CORPORATE" && (!v.companyName || !v.corporateName))
      ctx.addIssue({ code: "custom", message: "Ingresá el nombre de la empresa y del evento.", path: ["companyName"] });
  });

export type EventInput = z.infer<typeof eventInput>;

export function toEventData(v: EventInput) {
  const startsAt = zonedToUtc(v.date, v.startTime);
  let endsAt: Date | null = null;
  if (v.endTime) {
    endsAt = zonedToUtc(v.date, v.endTime);
    if (endsAt <= startsAt) endsAt = new Date(endsAt.getTime() + 864e5); // termina al día siguiente
  }
  const relevantRoles =
    v.type === "WEDDING" ? ["PARTNER_1", "PARTNER_2"] : v.type === "FIFTEEN" || v.type === "BIRTHDAY" ? ["HONOREE"] : [];
  const people = v.people
    .filter((p) => relevantRoles.includes(p.role))
    .map((p) => ({ role: p.role, firstName: cleanName(p.firstName), lastName: cleanName(p.lastName) }));
  const auto = buildTitle({ type: v.type, people, companyName: v.companyName, corporateName: v.corporateName });
  const title = v.titleCustomized && v.title ? v.title : auto;
  return {
    data: {
      type: v.type,
      title,
      titleCustomized: Boolean(v.titleCustomized && v.title && v.title !== auto),
      startsAt,
      endsAt,
      contactName: v.contactName,
      contactPhone: v.contactPhone,
      extraContacts: v.extraContacts,
      estimatedGuests: v.estimatedGuests ?? null,
      internalNotes: v.internalNotes || null,
      companyName: v.type === "CORPORATE" ? v.companyName || null : null,
      corporateName: v.type === "CORPORATE" ? v.corporateName || null : null,
      hasTables: v.hasTables,
      tableCount: v.hasTables ? v.tableCount ?? null : null,
      tableCapacity: v.hasTables ? v.tableCapacity ?? null : null,
    },
    people,
  };
}
