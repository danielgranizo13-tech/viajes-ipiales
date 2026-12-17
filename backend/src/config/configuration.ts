import { validateEnvironment } from "./env.validation";

export function configuration(environment: NodeJS.ProcessEnv = process.env) {
  const env = validateEnvironment(environment);
  return Object.freeze({
    port: env.PORT,
    host: env.HOST,
    frontendOrigins: env.FRONTEND_ORIGIN,
    dataDirectory: env.APP_DATA_DIR,
    databaseUrl: env.DATABASE_URL as string | undefined,
    seedDemo: env.SEED_DEMO,
    sessionTtlHours: env.SESSION_TTL_HOURS,
    authEncryptionKey: env.AUTH_ENCRYPTION_KEY as string | undefined,
    bootstrapAdmin: {
      email: env.BOOTSTRAP_ADMIN_EMAIL as string | undefined,
      name: env.BOOTSTRAP_ADMIN_NAME as string | undefined,
      password: env.BOOTSTRAP_ADMIN_PASSWORD as string | undefined,
    },
  });
}

export type RuntimeConfiguration = ReturnType<typeof configuration>;
