import { z } from "zod";

const qty = (msg: string) => z.number({ error: msg }).min(0, msg).max(1_000_000, msg);

export const productSchema = z.object({
  name: z.string().trim().min(1, "Escribí el nombre del producto.").max(80, "El nombre es demasiado largo."),
  category: z.string().trim().max(40).optional().nullable(),
  unit: z.string().trim().min(1, "Indicá la unidad (botella, lata…).").max(20),
  unitCost: qty("Revisá el costo."),
  salonTarget: qty("Revisá el stock completo del salón."),
  ranchoMin: qty("Revisá el mínimo del rancho."),
  active: z.boolean().optional(),
});
