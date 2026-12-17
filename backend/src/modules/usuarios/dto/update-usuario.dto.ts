import { z } from "zod";
import { text } from "../../../common/validation";
import { ROLES } from "../../../domain/types";
export const userUpdateSchema = z
  .object({
    name: text(120).optional(),
    role: z.enum(ROLES).optional(),
    active: z.boolean().optional(),
  })
  .strict()
  .refine((o) => Object.keys(o).length > 0, "Debes enviar al menos un campo.");
export type UpdateUsuarioDto = z.infer<typeof userUpdateSchema>;
