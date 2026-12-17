import { z } from "zod";
import { text } from "../../../common/validation";
export const trailerSchema = z
  .object({
    plate: text(30).transform((value) => value.toUpperCase()),
    companyId: z.string().uuid(),
    capacity: z.number().finite().min(0).max(1000).optional(),
    active: z.boolean().optional(),
  })
  .strict();
export const updateTrailerSchema = trailerSchema
  .partial()
  .refine(
    (value) => Object.keys(value).length > 0,
    "Indica al menos un cambio.",
  );
