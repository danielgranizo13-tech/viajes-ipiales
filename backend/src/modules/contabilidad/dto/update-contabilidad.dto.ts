import { z } from "zod";
import { money } from "../../../common/validation";

export const accountingSchema = z
  .object({
    currency: z.enum(["USD", "PEN", "COP"]).optional(),
    freight: money.optional(),
    cost: money.optional(),
    fuel: money.optional(),
    advance: money.optional(),
    invoice: z.string().trim().max(100).optional(),
    paid: z.boolean().optional(),
    closed: z.boolean().optional(),
  })
  .strict()
  .refine((o) => Object.keys(o).length > 0, "Debes enviar al menos un campo.");
export type UpdateContabilidadDto = z.infer<typeof accountingSchema>;
