import { commonReportColumns, ipialesReportColumns, peruReportColumns, type RouteReportFields, type RouteReportKind } from "@transporte/shared/route-report";

const normalize = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toUpperCase();
const aliases: Record<string,string> = { CONDUCTOR:"conductor", VEHICULO:"placa", PLACA:"placa", "FACTURA TRANS.":"facturaTrans", "FLETE TRANSP.":"fleteTransp" };
export const workbookRowId = (hash: string, sheet: string, n: number) => `xlsx:${hash}:${sheet}:${n}`;

/** Both original spreadsheet headers and the importer's "column:header" keys are supported. */
export function workbookFields(kind: RouteReportKind, original: Record<string, string | number | null>) {
  const columns = [...commonReportColumns, ...(kind === "IPIALES" ? ipialesReportColumns : peruReportColumns)];
  const fields: RouteReportFields = {};
  for (const [key,value] of Object.entries(original)) {
    const label = normalize(key.replace(/^\d+:/, ""));
    const column = columns.find(c => normalize(c.label) === label || c.key === aliases[label]);
    if (!column) continue;
    if (value == null || value === "") fields[column.key] = "";
    else if (column.key === "fecha") fields.fecha = String(value).slice(0,10);
    else fields[column.key] = column.type === "text" ? String(value) : value;
  }
  return fields;
}
