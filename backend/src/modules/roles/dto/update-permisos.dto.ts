import { z } from "zod";
import { permisos } from "@transporte/shared";
export const updatePermisosSchema = z
  .object({
    permisos: z.array(z.enum(permisos)).max(permisos.length),
    motivo: z.string().trim().min(10).max(500),
  })
  .strict();
export type UpdatePermisosDto = z.infer<typeof updatePermisosSchema>;
