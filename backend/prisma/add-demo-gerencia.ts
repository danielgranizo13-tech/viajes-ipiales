import "dotenv/config";
import { randomUUID } from "node:crypto";
import { configuration } from "../src/config/configuration";
import { JsonRepository } from "../src/database/json.repository";
import { PrismaRepository } from "../src/database/prisma.repository";
import { hashPassword } from "../src/modules/auth/password";

async function main() {
  const config = configuration();
  const repository = config.databaseUrl
    ? new PrismaRepository(config.databaseUrl)
    : new JsonRepository(config.dataDirectory);
  try {
    await repository.initialize(async () => {
      throw new Error(
        "Este script requiere una base demo existente; no crea ni reinicia datos.",
      );
    });
    const state = await repository.read();
    if (
      !state.audit.some((entry) => entry.action === "DEMO_INICIALIZADA") ||
      !state.users.some(
        (user) => user.email === "admin@ruta.local" && user.role === "ADMIN",
      )
    ) {
      throw new Error(
        "La base no está identificada como demo; crea el usuario desde Administración.",
      );
    }
    const hash = await hashPassword("RutaDemo2026!");
    const created = await repository.mutate((draft) => {
      const existing = draft.users.find(
        (user) => user.email.toLowerCase() === "gerencia@ruta.local",
      );
      if (existing) {
        if (existing.role !== "GERENCIA")
          throw new Error(
            "El correo demo ya pertenece a otro rol; no se modificó.",
          );
        return false;
      }
      draft.users.push({
        id: randomUUID(),
        name: "Gerencia demo",
        email: "gerencia@ruta.local",
        role: "GERENCIA",
        active: true,
        lastLoginAt: null,
        passwordHash: hash,
      });
      draft.audit.unshift({
        id: randomUUID(),
        at: new Date().toISOString(),
        userName: "Sistema",
        action: "DEMO_GERENCIA_CREADA",
        detail:
          "Usuario de Gerencia añadido a la demostración existente, sin reiniciar datos.",
      });
      return true;
    });
    console.log(
      created
        ? "Gerencia demo añadida; los demás usuarios y datos se conservaron."
        : "Gerencia demo ya existe; se conservaron sus credenciales y estado.",
    );
  } finally {
    await repository.close();
  }
}
main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
