import { mkdtemp, mkdir, writeFile, rm, access } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve, join, sep } from "node:path";
import type { INestApplication } from "@nestjs/common";

async function main() {
  const temporaryRoot = resolve(tmpdir());
  const folder = await mkdtemp(join(temporaryRoot, "transporte-browser-qa-"));
  const project = resolve(__dirname, "../..");
  const manifestFolder = join(project, ".browser-qa");
  const manifest = join(manifestFolder, "runtime.json");
  const stopFile = join(folder, "stop-requested");
  // These values are intentionally fixed: this runner never connects to a live database.
  delete process.env.DATABASE_URL;
  delete process.env.AUTH_ENCRYPTION_KEY;
  delete process.env.BOOTSTRAP_ADMIN_EMAIL;
  delete process.env.BOOTSTRAP_ADMIN_NAME;
  delete process.env.BOOTSTRAP_ADMIN_PASSWORD;
  process.env.NODE_ENV = "test";
  process.env.APP_DATA_DIR = folder;
  process.env.SEED_DEMO = "true";
  process.env.HOST = "127.0.0.1";
  process.env.PORT = "3105";
  process.env.FRONTEND_ORIGIN = "http://127.0.0.1:5181";
  let app: INestApplication | undefined;
  let stopping = false;
  let timer: NodeJS.Timeout | undefined;
  const shutdown = async () => {
    if (stopping) return;
    stopping = true;
    if (timer) clearInterval(timer);
    await app?.close();
    const target = resolve(folder);
    if (
      !target.startsWith(temporaryRoot + sep) ||
      !target.split(sep).pop()!.startsWith("transporte-browser-qa-")
    )
      throw new Error("Directorio temporal no válido para limpiar.");
    await rm(target, { recursive: true, force: true });
    await rm(manifest, { force: true });
  };
  try {
    const { createApp } = await import("../src/app");
    app = await createApp(true);
    await app.listen(3105, "127.0.0.1");
    await mkdir(manifestFolder, { recursive: true });
    await writeFile(
      manifest,
      JSON.stringify({ pid: process.pid, folder, stopFile, port: 3105 }),
    );
    timer = setInterval(() => {
      void access(stopFile)
        .then(() => shutdown().then(() => process.exit(0)))
        .catch(() => undefined);
    }, 250);
    for (const signal of ["SIGINT", "SIGTERM"] as const)
      process.on(signal, () => void shutdown().then(() => process.exit(0)));
    console.log(
      "Browser QA API: http://127.0.0.1:3105/api · datos demo temporales aislados.",
    );
  } catch (error) {
    await shutdown();
    throw error;
  }
}
main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
