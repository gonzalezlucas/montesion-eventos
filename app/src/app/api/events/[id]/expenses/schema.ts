import { z } from "zod";

const money = (msg: string) => z.coerce.number({ message: msg }).finite(msg).min(0, msg).max(1e11, msg);

export const expenseSchema = z.object({
  category: z.string().trim().min(1, "Elegí o escribí el rubro.").max(60, "El rubro es demasiado largo."),
  detail: z.string().max(200, "El detalle es demasiado largo.").optional().nullable(),
  quantity: money("Escribí una cantidad válida.").refine((v) => v > 0, "La cantidad tiene que ser mayor a cero.").default(1),
  unitAmount: money("Escribí un importe válido."),
  paid: z.boolean().default(false),
  notes: z.string().max(1000, "La nota es demasiado larga.").optional().nullable(),
});
