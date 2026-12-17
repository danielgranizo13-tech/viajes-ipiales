import { z } from "zod";
import { text } from "../../../common/validation";
export const companySchema = z
  .object({
    name: text(150),
    ruc: z.string().trim().max(40).nullable().optional(),
    active: z.boolean().optional(),
  })
  .strict();
export const updateCompanySchema = companySchema
  .partial()
  .refine(
    (value) => Object.keys(value).length > 0,
    "Indica al menos un cambio.",
  );
