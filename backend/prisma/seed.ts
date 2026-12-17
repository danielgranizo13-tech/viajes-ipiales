import "dotenv/config";
import { PrismaRepository } from "../src/database/prisma.repository";
import { createInitialState } from "../src/domain/seed";
async function main() {
  const repository = new PrismaRepository();
  try {
    await repository.initialize(createInitialState);
    console.log(
      "Inicialización terminada. Las bases con usuarios existentes permanecen intactas.",
    );
  } finally {
    await repository.close();
  }
}
main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
