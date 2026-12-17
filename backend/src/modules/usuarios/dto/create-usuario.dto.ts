import { z } from "zod";
import { text } from "../../../common/validation";
import { ROLES } from "../../../domain/types";
export const userSchema = z
  .object({
    name: text(120),
    email: z
      .string()
      .trim()
      .email()
      .max(254)
      .transform((s) => s.toLowerCase()),
    password: z
      .string()
      .min(12, "La contraseña debe tener al menos 12 caracteres.")
      .max(200),
    role: z.enum(ROLES),
  })
  .strict();
export type CreateUsuarioDto = z.infer<typeof userSchema>;
