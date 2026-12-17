import { z } from "zod";

const optionalValue = (schema: z.ZodTypeAny) =>
  z.preprocess(
    (value) => (value === "" ? undefined : value),
    schema.optional(),
  );

const originList = z
  .string()
  .default("http://localhost:5173,http://127.0.0.1:5173")
  .transform((value) =>
    value
      .split(",")
      .map((origin) => origin.trim())
      .filter(Boolean),
  )
  .refine(
    (origins) => origins.length > 0,
    "Debe indicar al menos un origen permitido.",
  )
  .refine(
    (origins) =>
      origins.every((origin) => {
        try {
          const parsed = new URL(origin);
          return (
            ["http:", "https:"].includes(parsed.protocol) &&
            !parsed.username &&
            !parsed.password &&
            !parsed.search &&
            !parsed.hash &&
            parsed.pathname === "/"
          );
        } catch {
          return false;
        }
      }),
    "Usa orígenes HTTP/HTTPS completos, separados por comas y sin rutas.",
  )
  .transform((origins) => [
    ...new Set(origins.map((origin) => new URL(origin).origin)),
  ]);

const environmentSchema = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(3001),
  HOST: z
    .string()
    .trim()
    .min(1)
    .max(253)
    .regex(/^[a-zA-Z0-9.:-]+$/, "Host inválido.")
    .default("127.0.0.1"),
  FRONTEND_ORIGIN: originList,
  APP_DATA_DIR: z.string().trim().min(1).max(4096).default("./data"),
  DATABASE_URL: optionalValue(
    z
      .string()
      .url()
      .refine((value) => {
        const parsed = new URL(value);
        return (
          ["postgres:", "postgresql:"].includes(parsed.protocol) &&
          Boolean(parsed.hostname)
        );
      }, "Debe ser una URL de PostgreSQL."),
  ),
  SEED_DEMO: z
    .enum(["true", "false"])
    .default("true")
    .transform((value) => value === "true"),
  SESSION_TTL_HOURS: z.coerce.number().finite().positive().max(168).default(8),
  AUTH_ENCRYPTION_KEY: optionalValue(
    z
      .string()
      .regex(/^[A-Za-z0-9+/]{43}=$/, "Debe ser una clave base64 de 32 bytes."),
  ),
  BOOTSTRAP_ADMIN_EMAIL: optionalValue(
    z
      .string()
      .trim()
      .email()
      .max(254)
      .transform((value) => value.toLowerCase()),
  ),
  BOOTSTRAP_ADMIN_NAME: optionalValue(z.string().trim().min(1).max(120)),
  BOOTSTRAP_ADMIN_PASSWORD: optionalValue(z.string().min(12).max(200)),
});

export function validateEnvironment(
  environment: NodeJS.ProcessEnv = process.env,
) {
  const result = environmentSchema.safeParse(environment);
  if (!result.success) {
    // Report variable names and constraints, never secret values.
    throw new Error(
      "Configuración de entorno inválida: " +
        result.error.issues
          .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
          .join("; "),
    );
  }
  return result.data;
}
