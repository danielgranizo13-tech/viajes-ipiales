import { z } from "zod";
export const cancelTripSchema = z
  .object({ reason: z.string().trim().min(5).max(1500) })
  .strict();
export const reassignTripSchema = z
  .object({
    vehicleId: z.string().uuid().optional(),
    driverId: z.string().uuid().optional(),
    trailerId: z.string().uuid().nullable().optional(),
    reason: z.string().trim().min(5).max(1500),
  })
  .strict()
  .refine(
    (value) =>
      value.vehicleId !== undefined ||
      value.driverId !== undefined ||
      value.trailerId !== undefined,
    "Selecciona al menos un recurso para reasignar.",
  );
