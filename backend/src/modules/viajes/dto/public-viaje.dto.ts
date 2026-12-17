import { z } from "zod";
import { text } from "../../../common/validation";

export const publicTripIdentifySchema = z
  .object({
    plate: text(30).transform((value) => value.toUpperCase()),
    driverName: text(120),
  })
  .strict();

export const publicTripStartSchema = z
  .object({
    plate: text(30).transform((value) => value.toUpperCase()),
    driverName: text(120),
    phone: z
      .string()
      .regex(/^\d{10}$/, "El teléfono debe tener exactamente 10 dígitos.")
      .optional(),
    loadStatus: z.enum(["LLENO", "VACIO"]),
    origin: text(160),
    destination: text(160),
    routeText: text(400),
    client: z.string().trim().max(150).optional().default(""),
    cargo: z.string().trim().max(500).optional().default(""),
  })
  .strict();

export const publicTripStageSchema = z
  .object({
    plate: text(30).transform((value) => value.toUpperCase()),
    driverName: text(120),
    stage: z.enum(["SALIDA", "EN_RUTA", "LLEGADA", "DESEMBARQUE", "RETORNO"]),
    location: text(160),
    note: z.string().trim().max(1000).optional().default(""),
  })
  .strict();
