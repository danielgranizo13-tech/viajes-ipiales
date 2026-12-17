import { z } from "zod";

export const text = (max = 200) =>
  z
    .string()
    .trim()
    .min(1, "Este campo es obligatorio.")
    .max(max, "El texto es demasiado largo.");

export const money = z
  .number()
  .finite()
  .min(0)
  .max(100000000)
  .refine(
    (value) => Math.abs(value * 100 - Math.round(value * 100)) < 0.00001,
    "Usa como máximo dos decimales.",
  );
