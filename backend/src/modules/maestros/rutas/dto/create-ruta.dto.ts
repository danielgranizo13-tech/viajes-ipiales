import { z } from "zod";
import { text } from "../../../../common/validation";

export const routeSchema = z
  .object({
    name: text(150),
    origin: text(120),
    destination: text(120),
    country: z.enum(["Colombia", "Perú"]),
    cycleDays: z.number().finite().min(0.5).max(120),
    yellowHours: z.number().finite().min(1).max(720),
  })
  .strict()
  .refine(
    (r) => r.yellowHours <= r.cycleDays * 24,
    "La anticipación del semáforo amarillo no debe superar el ciclo de la ruta.",
  );
export type CreateRutaDto = z.infer<typeof routeSchema>;
export const updateRouteSchema = z
  .object({
    name: text(150).optional(),
    origin: text(120).optional(),
    destination: text(120).optional(),
    country: z.enum(["Colombia", "Perú"]).optional(),
    cycleDays: z.number().finite().min(0.5).max(120).optional(),
    yellowHours: z.number().finite().min(1).max(720).optional(),
    active: z.boolean().optional(),
  })
  .strict()
  .refine(
    (value) => Object.keys(value).length > 0,
    "Indica al menos un cambio.",
  );
