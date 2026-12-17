import "dotenv/config";
import { createApp } from "./app";
import { configuration } from "./config/configuration";

async function main() {
  const { port, host } = configuration();
  const app = await createApp();
  await app.listen(port, host);
  console.log(`API transporte disponible en http://${host}:${port}/api/health`);
}
main().catch((error) => {
  console.error(
    error instanceof Error ? error.message : "No se pudo iniciar la API.",
  );
  process.exitCode = 1;
});
