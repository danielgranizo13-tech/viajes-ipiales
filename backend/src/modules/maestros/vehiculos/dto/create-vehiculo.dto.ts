import { z } from "zod";
import { text } from "../../../../common/validation";

import { driverSchema } from "../../conductores/dto/create-conductor.dto";

export const vehicleSchema = z
  .object({
    plate: text(20).transform((s) => s.toUpperCase()),
    company: text(150).optional(),
    companyId: z.string().uuid().optional(),
    capacity: z.number().finite().min(0).max(1000).optional(),
  })
  .strict();
export const vehicleDriverSchema = vehicleSchema.omit({ capacity: true }).extend({
  name: driverSchema.shape.name,
  phone: driverSchema.shape.phone,
});
export type CreateVehiculoDto = z.infer<typeof vehicleSchema>;
export const updateVehicleSchema = z
  .object({
    plate: text(20)
      .transform((s) => s.toUpperCase())
      .optional(),
    company: text(150).optional(),
    companyId: z.string().uuid().optional(),
    capacity: z.number().finite().min(0).max(1000).optional(),
    active: z.boolean().optional(),
  })
  .strict()
  .refine(
    (value) => Object.keys(value).length > 0,
    "Indica al menos un cambio.",
  );

export const pairVehicleDriverSchema = z.object({
  driverId: z.string().uuid(),
  reason: text(1000).min(5),
}).strict();
