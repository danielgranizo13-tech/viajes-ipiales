import { test } from "node:test";
import assert from "node:assert/strict";
import ExcelJS from "exceljs";
import { parseWorkbook } from "../src/modules/importacion/workbook-parser";
import { importOptionsSchema } from "../src/modules/importacion/importacion.types";
import type { AppState } from "../src/domain/types";

const state = {
  routes: [
    {
      id: "ruta-prueba",
      name: "Ipiales",
      destination: "Ipiales",
      active: true,
    },
  ],
  importRecords: [],
} as unknown as AppState;
test("Excel con fecha corrupta conserva las otras filas válidas para revisión", async () => {
  const book = new ExcelJS.Workbook();
  const sheet = book.addWorksheet("IPIALES");
  sheet.addRow(["FECHA", "CONDUCTOR", "PLACA", "EMPRESA", "RUTA"]);
  sheet.addRow([
    new Date(NaN),
    "Conductor A",
    "AAA001",
    "Empresa A",
    "Ipiales",
  ]);
  sheet.addRow([
    new Date("2000-01-01T00:00:00Z"),
    "Conductor B",
    "BBB002",
    "Empresa B",
    "Ipiales",
  ]);
  const result = await parseWorkbook(
    Buffer.from(await book.xlsx.writeBuffer()),
    importOptionsSchema.parse({}),
    state,
  );
  assert.equal(result.summary.valid, 1);
  assert.equal(result.summary.invalid, 1);
  assert.ok(
    result.rows[0].issues.some((issue) => issue.startsWith("Fecha inválida")),
  );
  assert.equal(result.rows[1].values.date, "2000-01-01T17:00:00.000Z");
});
test("Excel con calendario 1904 interpreta los seriales de fecha sin cambiar de día", async () => {
  const book = new ExcelJS.Workbook();
  book.properties.date1904 = true;
  const sheet = book.addWorksheet("IPIALES");
  sheet.addRow(["FECHA", "CONDUCTOR", "PLACA", "EMPRESA", "RUTA"]);
  const serial = (Date.UTC(2000, 0, 1) - Date.UTC(1904, 0, 1)) / 86400000;
  sheet.addRow([serial, "Conductor A", "AAA001", "Empresa A", "Ipiales"]);
  const result = await parseWorkbook(
    Buffer.from(await book.xlsx.writeBuffer()),
    importOptionsSchema.parse({}),
    state,
  );
  assert.equal(result.summary.valid, 1);
  assert.equal(result.rows[0].values.date, "2000-01-01T17:00:00.000Z");
});
