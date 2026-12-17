import { z } from "zod";
import { text } from "../../../common/validation";

export const tripSchema = z
  .object({
    vehicleId: z.string().uuid(),
    driverId: z.string().uuid(),

    routeId: z.string().uuid(),
    trailerId: z.string().uuid().nullable().optional(),
    departureAt: z.string().datetime({ offset: true }),
    reportFields: z.record(z.string(), z.union([z.string(), z.number()])).optional(),
    cargo: text(500),
    client: text(150),
  })
  .strict();
export type CreateViajeDto = z.infer<typeof tripSchema>;
