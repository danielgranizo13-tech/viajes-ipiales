import { BadRequestException } from "@nestjs/common";
import { commonReportColumns, ipialesReportColumns, peruReportColumns, type RouteReportFields, type RouteReportKind } from "@transporte/shared/route-report";

export function validateRouteFields(tipo: RouteReportKind, input: RouteReportFields, scope: "trip" | "report"): RouteReportFields {
  const specific = tipo === "IPIALES" ? ipialesReportColumns : peruReportColumns;
  const columns = scope === "trip" ? specific : [...commonReportColumns, ...specific];
  const allowed = new Map<string, string>(columns.map((column) => [column.key, column.type]));
  const fields: RouteReportFields = {};
  for (const [key, value] of Object.entries(input)) {
    const columnType = allowed.get(key);
    if (!columnType || columnType === "derived") throw new BadRequestException(`Campo no permitido para ${tipo}: ${key}.`);
    if (columnType === "money") {
      if (value === "") { fields[key] = ""; continue; }
      const amount = Number(value);
      if (!Number.isFinite(amount) || amount < 0 || amount > 999999999999)
        throw new BadRequestException(`Importe inválido: ${key}.`);
      fields[key] = Math.round(amount * 100) / 100;
    } else if (columnType === "date") {
      const day = String(value);
      const parsed = new Date(day + "T12:00:00Z");
      if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== day)
        throw new BadRequestException("Fecha inválida.");
      fields[key] = day;
    } else {
      if (typeof value !== "string" || value.length > 500)
        throw new BadRequestException(`Texto inválido: ${key}.`);
      fields[key] = value.trim();
    }
  }
  if (scope === "report" && !fields.fecha) throw new BadRequestException("La fecha es obligatoria.");
  return fields;
}
