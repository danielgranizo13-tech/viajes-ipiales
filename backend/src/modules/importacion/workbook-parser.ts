import { BadRequestException } from "@nestjs/common";
import ExcelJS from "exceljs";
import { createHash } from "node:crypto";
import { validateWorkbookArchive } from "../../common/files/upload";
import type { AppState } from "../../domain/types";
import {
  importFields,
  type ImportField,
  type ImportOptions,
  type ImportRow,
  type ImportSummary,
} from "./importacion.types";

export const normalizeImportText = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toUpperCase();
const aliases: Record<ImportField, string[]> = {
  date: ["FECHA", "DATE"],
  driver: ["NOMBRE CONDUCTOR", "CONDUCTOR"],
  plate: ["PLACA", "VEHICULO"],
  trailer: ["ARRASTRE"],
  company: ["OPERADORA", "EMPRESA"],
  route: ["RUTA"],
  cargo: ["PRODUCTO", "DETALLE"],
  client: ["CLIENTE", "DESCARGUE (I)"],
  reference: ["PLANILLA", "CPI"],
  freight: ["FLETE A TCI", "FLETE"],
  cost: ["FLETE TRANSP."],
  fuel: ["COMBUSTIBLE TOTAL"],
  advance: ["EFECTIVO"],
  invoice: ["NO. FACTURA", "FACTURA NVP"],
};
function scalar(cell: ExcelJS.Cell): string | number | Date | null {
  const value = cell.value;
  if (value === null || value === undefined) return null;
  if (value instanceof Date)
    return Number.isFinite(value.getTime()) ? value : "Fecha de Excel inválida";
  if (typeof value === "number" || typeof value === "string") return value;
  if (typeof value === "boolean") return value ? "Sí" : "No";
  if ("formula" in value || "sharedFormula" in value) {
    const result = (value as { result?: ExcelJS.CellValue }).result;
    if (result instanceof Date)
      return Number.isFinite(result.getTime())
        ? result
        : "Fecha de Excel inválida";
    return typeof result === "string" || typeof result === "number"
      ? result
      : null;
  }
  if ("richText" in value) return value.richText.map((v) => v.text).join("");
  if ("text" in value) return String(value.text);
  return null;
}
function display(value: ReturnType<typeof scalar>): string {
  return value instanceof Date
    ? value.toISOString()
    : value === null
      ? ""
      : String(value).trim();
}
function dateValue(value: ReturnType<typeof scalar>, date1904 = false): string {
  let date: string;
  if (value instanceof Date) date = value.toISOString().slice(0, 10);
  else if (typeof value === "number" && value >= 1 && value <= 100000)
    date = new Date(
      (date1904 ? Date.UTC(1904, 0, 1) : Date.UTC(1899, 11, 30)) +
        Math.floor(value) * 86400000,
    )
      .toISOString()
      .slice(0, 10);
  else {
    const text = String(value ?? "").trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(text)) date = text.slice(0, 10);
    else {
      const m = text.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/);
      if (!m) return "";
      date = `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
    }
  }
  const parsed = new Date(date + "T12:00:00-05:00");
  if (
    !Number.isFinite(parsed.getTime()) ||
    parsed.toISOString().slice(0, 10) !== date ||
    parsed.getUTCFullYear() < 1990 ||
    parsed.getTime() > Date.now() + 86400000
  )
    return "";
  return parsed.toISOString();
}
function monetary(
  value: ReturnType<typeof scalar>,
  label: string,
  issues: string[],
): number {
  if (value === null || value === "") return 0;
  let n: number;
  if (typeof value === "number") n = value;
  else {
    const s = String(value).trim();
    n = /^-?\d+(\.\d{1,2})?$/.test(s) ? Number(s) : NaN;
  }
  if (
    !Number.isFinite(n) ||
    n < 0 ||
    n > 100000000 ||
    Math.abs(n * 100 - Math.round(n * 100)) > 0.00001
  ) {
    issues.push(
      `${label}: importe inválido o ambiguo; usa un número no negativo con dos decimales.`,
    );
    return 0;
  }
  return n;
}
export async function parseWorkbook(
  buffer: Buffer,
  options: ImportOptions,
  state: AppState,
) {
  validateWorkbookArchive(buffer);
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(
      buffer as unknown as Parameters<ExcelJS.Workbook["xlsx"]["load"]>[0],
    );
  } catch {
    throw new BadRequestException(
      "No se pudo leer el archivo XLSX. Guarda una copia válida desde Excel.",
    );
  }
  const sheets = workbook.worksheets
    .filter((s) => s.state === "visible")
    .map((s) => ({ name: s.name, rows: s.actualRowCount }));
  let sheet = options.sheet
    ? workbook.getWorksheet(options.sheet)
    : workbook.worksheets.find(
        (s) => normalizeImportText(s.name) === "IPIALES",
      );
  if (!sheet && !options.sheet)
    sheet = workbook.worksheets.find((s) => {
      for (let i = 1; i <= Math.min(s.rowCount, 10); i++) {
        let found = false;
        s.getRow(i).eachCell((c) => {
          if (normalizeImportText(display(scalar(c))) === "FECHA") found = true;
        });
        if (found) return true;
      }
      return false;
    });
  if (!sheet || sheet.state !== "visible")
    throw new BadRequestException(
      "Selecciona una hoja visible con la tabla de viajes.",
    );
  if (sheet.rowCount > 5010 || sheet.columnCount > 100)
    throw new BadRequestException(
      "La hoja supera 5.000 filas o 100 columnas. Divide el archivo antes de importar.",
    );
  let headerRow = options.headerRow || 0;
  if (!headerRow) {
    for (let i = 1; i <= Math.min(sheet.rowCount, 30); i++) {
      let found = false;
      sheet.getRow(i).eachCell((c) => {
        if (normalizeImportText(display(scalar(c))) === "FECHA") found = true;
      });
      if (found) {
        headerRow = i;
        break;
      }
    }
  }
  if (!headerRow)
    throw new BadRequestException(
      "No se detectó el encabezado. Indica su número de fila.",
    );
  const headers: { column: number; label: string }[] = [];
  sheet.getRow(headerRow).eachCell((cell, column) => {
    const label = display(scalar(cell));
    if (label) headers.push({ column, label });
  });
  const suggestedMapping: Partial<Record<ImportField, number>> = {};
  for (const field of importFields) {
    for (const alias of aliases[field]) {
      const h = headers.find((h) => normalizeImportText(h.label) === alias);
      if (h) {
        suggestedMapping[field] = h.column;
        break;
      }
    }
  }
  const mapping = options.mapping ?? suggestedMapping;
  for (const required of [
    "date",
    "driver",
    "plate",
    "company",
    "route",
  ] as const) {
    if (!mapping[required])
      throw new BadRequestException(`Asigna una columna a ${required}.`);
  }
  const existing = new Set(state.importRecords.map((r) => r.fingerprint));
  const seen = new Set<string>();
  const rows: ImportRow[] = [];
  const routeValues = new Set<string>();
  for (let n = headerRow + 1; n <= sheet.rowCount; n++) {
    const row = sheet.getRow(n);
    const value = (f: ImportField) =>
      mapping[f] ? scalar(row.getCell(mapping[f]!)) : null;
    if (
      ["date", "driver", "plate", "company", "route"].every(
        (f) => !display(value(f as ImportField)),
      )
    )
      continue;
    const issues: string[] = [];
    const warnings: string[] = [];
    const original: ImportRow["original"] = {};
    headers.forEach((h) => {
      const v = scalar(row.getCell(h.column));
      original[`${h.column}:${h.label}`] =
        v instanceof Date ? v.toISOString() : v;
    });
    const stringValue = (f: ImportField, max: number) => {
      const text = display(value(f));
      if (text.length > max) issues.push(`${f}: supera ${max} caracteres.`);
      return text;
    };
    const rawRoute = stringValue("route", 150);
    routeValues.add(rawRoute);
    const explicit = options.routeMappings[rawRoute] ?? Object.entries(options.routeMappings).find(([name]) => normalizeImportText(name) === normalizeImportText(rawRoute))?.[1];
    const match = explicit
      ? state.routes.find((r) => r.id === explicit && r.active !== false)
      : state.routes.find(
          (r) =>
            r.active !== false &&
            [r.name, r.destination].some(
              (name) =>
                normalizeImportText(name) === normalizeImportText(rawRoute),
            ),
        );
    const date = dateValue(value("date"), workbook.properties.date1904);
    if (!date)
      issues.push(
        "Fecha inválida, futura o anterior a 1990. Se esperan fechas de viajes históricos.",
      );
    const driver = stringValue("driver", 120),
      plate = stringValue("plate", 30),
      company = stringValue("company", 150);
    if (!driver) issues.push("Falta el conductor.");
    if (!plate) issues.push("Falta la placa.");
    if (!company) issues.push("Falta la empresa.");
    if (!match)
      issues.push(
        `Relaciona la ruta «${rawRoute || "(vacía)"}» con una ruta del sistema.`,
      );
    const values = {
      date,
      driver,
      plate: normalizeImportText(plate).replace(/[\s-]/g, ""),
      trailer: normalizeImportText(stringValue("trailer", 30)).replace(
        /[\s-]/g,
        "",
      ),
      company: company.trim(),
      route: rawRoute,
      routeId: match?.id || "",
      cargo: stringValue("cargo", 500),
      client: stringValue("client", 150),
      reference: stringValue("reference", 150),
      freight: 0,
      cost: 0,
      fuel: 0,
      advance: 0,
      invoice: stringValue("invoice", 100),
    };
    if (options.includeFinancials) {
      for (const field of ["freight", "cost", "fuel", "advance"] as const)
        values[field] = monetary(value(field), field, issues);
      if (values.advance > values.cost + values.fuel)
        issues.push(
          "El anticipo supera costo más combustible; revisa el mapeo.",
        );
    } else {
      values.invoice = "";
      warnings.push(
        "Los importes se conservarán en el origen, sin convertirlos a contabilidad.",
      );
    }
    for (const field of importFields) {
      const col = mapping[field];
      if (!col) continue;
      const c = row.getCell(col);
      if (c.type === ExcelJS.ValueType.Formula)
        warnings.push(
          `${field}: se usa el resultado guardado de una fórmula; no se recalcula.`,
        );
    }
    if (!values.cargo)
      warnings.push("No hay descripción de carga; se conservará vacía.");
    if (!values.client)
      warnings.push("No hay cliente identificado; se conservará vacío.");
    const fingerprint = createHash("sha256")
      .update(
        JSON.stringify([
          date,
          values.plate,
          normalizeImportText(driver),
          normalizeImportText(company),
          normalizeImportText(rawRoute),
          normalizeImportText(values.reference),
        ]),
      )
      .digest("hex");
    const duplicate = existing.has(fingerprint) || seen.has(fingerprint);
    seen.add(fingerprint);
    if (duplicate)
      warnings.push(
        "Registro duplicado en este archivo o en una importación anterior.",
      );
    rows.push({
      rowNumber: n,
      fingerprint,
      duplicate,
      issues,
      warnings,
      values,
      original,
    });
  }
  if (!rows.length)
    throw new BadRequestException(
      "No hay filas de viajes debajo del encabezado seleccionado.",
    );
  const summary: ImportSummary = {
    total: rows.length,
    valid: rows.filter((r) => !r.issues.length && !r.duplicate).length,
    invalid: rows.filter((r) => r.issues.length).length,
    duplicates: rows.filter((r) => r.duplicate).length,
    warnings: rows.filter((r) => r.warnings.length).length,
    currencies: options.includeFinancials ? [options.currency] : [],
    requiresReview: true,
  };
  return {
    sheetName: sheet.name,
    headerRow,
    headers,
    sheets,
    suggestedMapping,
    mapping,
    routeValues: [...routeValues],
    rows,
    summary,
  };
}
