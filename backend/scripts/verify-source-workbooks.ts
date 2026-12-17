/** Validación de lectura: no conecta a la base, no guarda ni confirma importaciones. */
import { readFile } from "node:fs/promises";
import { basename, resolve } from "node:path";
import { createInitialState } from "../src/domain/seed";
import { parseWorkbook } from "../src/modules/importacion/workbook-parser";
import { importOptionsSchema } from "../src/modules/importacion/importacion.types";

async function main() {
  process.env.SEED_DEMO = "true";
  const state = await createInitialState();
  const files = process.argv.slice(2);
  if (!files.length)
    throw new Error(
      "Indica las rutas de los archivos XLSX para una revisión de sólo lectura.",
    );
  for (const path of files) {
    const source = await readFile(resolve(path));
    const parsed = await parseWorkbook(
      source,
      importOptionsSchema.parse({}),
      state,
    );
    const issues = new Map<string, number>();
    for (const row of parsed.rows)
      for (const issue of row.issues)
        issues.set(issue, (issues.get(issue) || 0) + 1);
    console.log(
      JSON.stringify(
        {
          file: basename(path),
          sheet: parsed.sheetName,
          headerRow: parsed.headerRow,
          summary: parsed.summary,
          routeValues: parsed.routeValues,
          issues: Object.fromEntries(issues),
        },
        null,
        2,
      ),
    );
  }
}
main().catch((error) => {
  console.error(error.stack || error.message);
  process.exitCode = 1;
});
