import { access, readFile, rm, writeFile } from "node:fs/promises";
import { resolve, sep } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
export default async function teardown() {
  const manifest = fileURLToPath(
    new URL("../../.browser-qa/runtime.json", import.meta.url),
  );
  let run: { pid: number; folder: string; stopFile: string; port: number };
  try {
    run = JSON.parse(await readFile(manifest, "utf8"));
  } catch {
    return;
  }
  const folder = resolve(run.folder),
    root = resolve(tmpdir());
  if (
    run.port !== 3105 ||
    !folder.startsWith(root + sep) ||
    !folder.split(sep).pop()!.startsWith("transporte-browser-qa-") ||
    resolve(run.stopFile) !== resolve(folder, "stop-requested")
  )
    throw new Error("La limpieza QA rechazó una ruta no temporal.");
  await writeFile(run.stopFile, "stop").catch(() => undefined);
  for (let attempt = 0; attempt < 40; attempt++) {
    try {
      await access(manifest);
    } catch {
      return;
    }
    await new Promise((done) => setTimeout(done, 250));
  }
  // A forcibly terminated child may not execute signal handlers on Windows.
  let alive = true;
  try {
    process.kill(run.pid, 0);
  } catch {
    alive = false;
  }
  if (!alive) {
    await rm(folder, { recursive: true, force: true });
    await rm(manifest, { force: true });
  }
}
