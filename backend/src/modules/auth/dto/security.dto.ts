import { z } from "zod";
const password = z.string().min(1).max(200);
const newPassword = z.string().min(12).max(200);
const code = z.string().regex(/^\d{6}$/, "Ingresa un código de seis dígitos.");
const token = z.string().min(32).max(200);
export const totpLoginSchema = z
  .object({ challengeToken: token, code })
  .strict();
export const changePasswordSchema = z
  .object({ currentPassword: password, newPassword, code: code.optional() })
  .strict();
export const passwordSchema = z.object({ password }).strict();
export const codeSchema = z.object({ code }).strict();
export const disableTotpSchema = z.object({ password, code }).strict();
export const recoveryRequestSchema = z
  .object({
    email: z
      .string()
      .trim()
      .email()
      .max(254)
      .transform((value) => value.toLowerCase()),
  })
  .strict();
export const recoveryIssueSchema = z
  .object({ motivo: z.string().trim().min(10).max(500) })
  .strict();
export const recoveryResetSchema = z.object({ token, newPassword }).strict();
export const adminResetTotpSchema = z
  .object({
    currentPassword: password,
    code: code.optional(),
    motivo: z.string().trim().min(10).max(500),
  })
  .strict();
