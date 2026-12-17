import { z } from "zod";
import { text } from "../../../../common/validation";

export const driverSchema = z
  .object({
    name: text(120),
    phone: z.string().trim().min(5).max(30),
    company: text(150).optional(),
    companyId: z.string().uuid().optional(),
  })
  .strict();
export type CreateConductorDto = z.infer<typeof driverSchema>;
export const updateDriverSchema = z
  .object({
    name: text(120).optional(),
    phone: z.string().trim().max(30).optional(),
    company: text(150).optional(),
    companyId: z.string().uuid().optional(),
    active: z.boolean().optional(),
  })
  .strict()
  .refine(
    (value) => Object.keys(value).length > 0,
    "Indica al menos un cambio.",
  );
