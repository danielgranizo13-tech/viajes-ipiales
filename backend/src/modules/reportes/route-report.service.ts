import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from "@nestjs/common";
import { isDeepStrictEqual } from "node:util";
import { randomUUID } from "node:crypto";
import ExcelJS from "exceljs";
import { z } from "zod";
import {
  commonReportColumns, ipialesReportColumns, peruReportColumns, workbookLayout,
  carrierColumns, type CarrierTripRow, type RouteCountry, reportCxc, reportKind, reportMonth, routeReportColumns,
  type RouteReportFields, type RouteReportKind,
} from "@transporte/shared/route-report";
import { StoreService } from "../../database/store.service";
import type { AppState, RouteWorkbookRow, Trip, User } from "../../domain/types";
import type { ImportRow } from "../importacion/importacion.types";
import { validateRouteFields } from "./route-fields";
import { countryLayouts, originalCountryWorkbook } from "./country-workbook";
import { workbookFields, workbookRowId } from "./workbook-fields";
import { requirePermission } from "../../common/permissions/permissions.service";
import { audit } from "../auditoria/auditoria.service";
import { tripCompany } from "./reportes.filters";

export const routeReportInputSchema = z.object({
  fields: z.record(z.string(), z.union([z.string(), z.number()])),
}).strict();
export const createWorkbookRowSchema = routeReportInputSchema.extend({
  tipo: z.enum(["IPIALES", "PERU"]),
  requestId: z.string().uuid(),
});
export const routeReportFilterSchema = z.object({
  tipo: z.enum(["todos", "IPIALES", "PERU"]).default("todos"),
}).strict();
type Filter = z.infer<typeof routeReportFilterSchema>;

function details(state: AppState, trip: Trip, original?: RouteReportFields) {
  const route = state.routes.find((item) => item.id === trip.routeId);
  const tipo = reportKind(route?.country, `${route?.destination || ""} ${route?.name || ""}`);
  if (!tipo) throw new BadRequestException("La ruta no corresponde a Ipiales ni Perú.");
  const prior = state.operationDetails.find((item) => item.tripId === trip.id);
  const fecha = new Date(Date.parse(trip.departureAt) - 5 * 3600000).toISOString().slice(0, 10);
  const fields: RouteReportFields = {
    fecha,
    conductor: state.drivers.find((item) => item.id === trip.driverId)?.name || "",
    placa: state.vehicles.find((item) => item.id === trip.vehicleId)?.plate || "",
    ruta: route?.name || "",
    flete: trip.accounting.freight,
    ...original,
    ...prior?.reportFields,
  };
  if (tipo === "IPIALES") {
    fields.arrastre ??= state.trailers.find((item) => item.id === trip.trailerId)?.plate || "";
    fields.operadora ??= tripCompany(state, trip);
    fields.detalle ??= trip.cargo;
    fields.planilla ??= prior?.planilla || "";
    fields.combustibleTotal ??= trip.accounting.fuel;
    fields.numeroFactura ??= trip.accounting.invoice || "";
    fields.facturaTrans ??= prior?.carrierInvoice || "";
    fields.cxcTci = reportCxc(fields);
  } else {
    fields.empresa ??= tripCompany(state, trip);
    fields.producto ??= trip.cargo || "";
    fields.cpi ??= prior?.cpi || "";
  }
  fields.mes = original && fields.fecha === original.fecha && original.mes !== undefined ? original.mes : reportMonth(String(fields.fecha || ""));
  return { id: trip.id, code: trip.code, tipo, routeName: route?.name || "", fields,
    saved: Boolean(prior?.reportFields && Object.keys(prior.reportFields).length) };
}

function historical(row: RouteWorkbookRow) {
  const fields = {...row.fields, ...row.overrides};
  if (fields.fecha !== row.fields.fecha) fields.mes = reportMonth(String(fields.fecha));
  if (row.tipo === "IPIALES") fields.cxcTci = reportCxc(fields);
  return {id:row.id, code:`${row.tipo === "PERU" ? "Perú" : "Ipiales"} · fila ${row.rowNumber}`,
    tipo:row.tipo,routeName:String(fields.ruta || ""),fields,saved:row.id.startsWith("fila:") || Object.keys(row.overrides).length>0};
}

function reportRows(state:AppState, includeOperationalOnly = false) {
  const originals=new Map(state.routeWorkbookRows.map(row=>[row.id,row]));
  const linked=new Set<string>();
  const records=new Map(state.importRecords.map(r=>[r.tripId,r]));
  const batches=new Map(state.importBatches.map(b=>[b.id,b]));
  const trips=state.trips.flatMap(trip=>{
    if (trip.withoutAccounting && !includeOperationalOnly) return [];
    const route=state.routes.find(r=>r.id===trip.routeId);
    const kind=reportKind(route?.country,`${route?.destination || ""} ${route?.name || ""}`);
    if(!kind)return [];
    const record=records.get(trip.id), batch=record && batches.get(record.batchId);
    let original:RouteReportFields|undefined;
    if(record && batch){
      const id=workbookRowId(batch.sha256,batch.sheetName,record.rowNumber);
      const source=originals.get(id);
      if(source && source.tipo===kind){ linked.add(id);original=historical(source).fields; }
      else {
        const imported=(batch.rows as ImportRow[]).find(row=>row.rowNumber===record.rowNumber);
        if(imported?.original)original=workbookFields(kind,imported.original);
      }
    }
    return [details(state,trip,original)];
  });
  return [...state.routeWorkbookRows.filter(row=>!linked.has(row.id)).map(historical), ...trips];
}

export const carrierCountrySchema = z.enum(["Colombia", "Perú"]);
export const carrierExcelFilterSchema = z.enum(["Colombia", "Perú", "todos"]);
function carrierRows(state: AppState): CarrierTripRow[] {
  const rows: CarrierTripRow[] = reportRows(state, true).map((row) => ({
    id: row.id, code: row.code, fields: row.fields, country: row.tipo === "PERU" ? "Perú" : "Colombia",
  }));
  const covered = new Set(rows.map((row) => row.id));
  for (const trip of state.trips) {
    if (covered.has(trip.id)) continue;
    const route = state.routes.find((item) => item.id === trip.routeId);
    if (route?.country !== "Colombia") continue;
    const detail = state.operationDetails.find((item) => item.tripId === trip.id);
    rows.push({ id: trip.id, code: trip.code, country: route.country, fields: {
      fecha: new Date(Date.parse(trip.departureAt) - 5 * 3600000).toISOString().slice(0, 10),
      ruta: route.name, operadora: tripCompany(state, trip),
      placa: state.vehicles.find((v) => v.id === trip.vehicleId)?.plate ?? "",
      conductor: state.drivers.find((d) => d.id === trip.driverId)?.name ?? "",
      arrastre: state.trailers.find((t) => t.id === trip.trailerId)?.plate ?? "",
      planilla: detail?.planilla ?? "", facturaTrans: detail?.carrierInvoice ?? "",
    } });
  }
  return rows;
}

@Injectable()
export class RouteReportService {
  constructor(@Inject(StoreService) private readonly store: StoreService) {}

  async carriers(user: User, country: RouteCountry) {
    requirePermission(user, "informes_ruta:leer");
    return carrierRows(await this.store.repository.read()).filter(row => row.country === country)
      .map(row => ({ ...row, fields: Object.fromEntries(
        carrierColumns(country).map(({ key }) => [key, row.fields[key] ?? ""]),
      ) }));
  }
  async carrierExcel(user: User, scope: RouteCountry | "todos") {
    requirePermission(user, "informes_ruta:exportar");
    const state = await this.store.repository.read();
    const rows = carrierRows(state).map(row => ({
      id: row.id, code: row.code, fields: row.fields,
      tipo: row.country === "Perú" ? "PERU" as const : "IPIALES" as const,
    }));
    return exportWorkbookRows(state, rows, { tipo: scope === "todos" ? "todos" : scope === "Perú" ? "PERU" : "IPIALES" });
  }

  async create(user: User, input: z.infer<typeof createWorkbookRowSchema>) {
    requirePermission(user, "informes_ruta:editar");
    const fields = validateRouteFields(input.tipo, input.fields, "report");
    fields.mes = reportMonth(String(fields.fecha));
    return this.store.repository.mutate((state) => {
      const id = "fila:" + input.requestId;
      const existing = state.routeWorkbookRows.find(row => row.id === id);
      if (existing) {
        if (existing.tipo !== input.tipo || !isDeepStrictEqual(existing.fields, fields))
          throw new ConflictException("Esta solicitud ya guardó una fila con otros datos.");
        return historical(existing);
      }
      const last = state.routeWorkbookRows.reduce((n, row) =>
        row.tipo === input.tipo ? Math.max(n, row.rowNumber) : n, countryLayouts[input.tipo].header);
      const row = { id, tipo: input.tipo, rowNumber: last + 1, fields, overrides: {} };
      state.routeWorkbookRows.push(row);
      audit(state, user, "FILA_EXCEL_CREADA", id + " · " + input.tipo);
      return historical(row);
    });
  }

  async list(user: User, filter: Filter) {
    requirePermission(user, "informes_ruta:leer");
    const state = await this.store.repository.read();
    return reportRows(state)
      .filter((row) => filter.tipo === "todos" || row.tipo === filter.tipo)
      .map(({ fields, ...row }) => ({ ...row, fecha: fields.fecha, conductor: fields.conductor }));
  }

  async get(user: User, id: string) {
    requirePermission(user, "informes_ruta:leer");
    const state = await this.store.repository.read();
    const entry=reportRows(state).find(row=>row.id===id);
    if(!entry)throw new NotFoundException("No se encontró la ficha.");
    return entry;
  }

  async save(user: User, id: string, input: z.infer<typeof routeReportInputSchema>) {
    requirePermission(user, "informes_ruta:editar");
    return this.store.repository.mutate((state) => {
      const source=state.routeWorkbookRows.find(row=>row.id===id);
      if(source){
        const updated=validateRouteFields(source.tipo, input.fields, "report");
        source.overrides={...source.overrides,...updated};
        audit(state,user,"INFORME_RUTA_EDITADO",`${source.tipo} · fila ${source.rowNumber}`);
        return historical(source);
      }
      const trip = state.trips.find((item) => item.id === id);
      if (!trip || trip.withoutAccounting) throw new NotFoundException("No se encontró el viaje.");
      const route = state.routes.find((item) => item.id === trip.routeId);
      const tipo = reportKind(route?.country, `${route?.destination || ""} ${route?.name || ""}`);
      if (!tipo) throw new BadRequestException("Ruta no compatible con este informe.");
      const reportFields = validateRouteFields(tipo, input.fields, "report");
      const now = new Date().toISOString();
      let record = state.operationDetails.find((item) => item.tripId === id);
      if (!record) {
        record = { id: randomUUID(), tripId: id, planilla: "", cpi: "", carrierInvoice: "", cashReference: "", note: "", reportFields: {}, updatedAt: now, updatedBy: user.id };
        state.operationDetails.push(record);
      }
      record.reportFields = reportFields;
      record.updatedAt = now;
      record.updatedBy = user.id;
      audit(state, user, "INFORME_RUTA_EDITADO", `${trip.code} · ${tipo}`);
      return reportRows(state).find(row=>row.id===trip.id)!;
    });
  }

  async excel(user: User, filter: Filter) {
    requirePermission(user, "informes_ruta:exportar");
    const state = await this.store.repository.read();
    return routeWorkbook(state, filter);
  }
}

export async function routeWorkbook(state: AppState, filter: Filter) {
  return exportWorkbookRows(state, reportRows(state), filter);
}

type WorkbookExportRow = { id: string; code: string; tipo: RouteReportKind; fields: RouteReportFields };

async function exportWorkbookRows(state: AppState, records: WorkbookExportRow[], filter: Filter) {
  const book = new ExcelJS.Workbook();
  book.creator = "TransporteOps";
  const rows = records.filter((row) => filter.tipo === "todos" || row.tipo === filter.tipo);
  if (filter.tipo !== "todos") {
    const sample = await originalCountryWorkbook(state, filter.tipo, rows);
    if (sample) return sample;
  }
  appendRouteWorksheets(book, rows, filter);
  return Buffer.from(await book.xlsx.writeBuffer());
}

function appendRouteWorksheets(book: ExcelJS.Workbook, rows: WorkbookExportRow[], filter: Filter) {
  if (filter.tipo === "todos") {
    const sheet = book.addWorksheet("Informe Ipiales Perú", { views: [{ state: "frozen", ySplit: 1, xSplit: 2 }] });
    const headers = ["País", "Viaje", ...routeReportColumns.map((column) => column.label)];
    sheet.columns = headers.map((header) => ({ header, width: Math.max(16, Math.min(29, header.length + 5)) }));
    sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: rows.length + 1, column: headers.length } };
    sheet.getRow(1).height = 30;
    sheet.getRow(1).font = { name: "Aptos", bold: true, color: { argb: "FFFFFFFF" } };
    sheet.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF14243A" } };
    sheet.getRow(1).alignment = { vertical: "middle", wrapText: true };
    const common = new Set<string>(commonReportColumns.map((column) => column.key));
    const ipiales = new Set<string>(ipialesReportColumns.map((column) => column.key));
    const peru = new Set<string>(peruReportColumns.map((column) => column.key));
    for (const [index, row] of rows.entries()) {
      const values = routeReportColumns.map((column) => {
        if (!common.has(column.key) && !(row.tipo === "IPIALES" ? ipiales : peru).has(column.key)) return "";
        const value = row.fields[column.key];
        if (column.key === "fecha" && typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) return new Date(value + "T12:00:00Z");
        return value ?? "";
      });
      const record = sheet.addRow([row.tipo === "PERU" ? "Perú" : "Colombia", row.code, ...values]);
      record.height = 22;
      if (index % 2) record.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF2F6FC" } };
    }
    sheet.getColumn(3).numFmt = "dd/mm/yyyy";
    routeReportColumns.forEach((column, index) => {
      if (column.type === "money" || column.key === "cxcTci") sheet.getColumn(index + 3).numFmt = "#,##0.00";
      if (["planilla", "facturaNvp", "numeroFactura", "facturaTrans", "cpi"].includes(column.key)) sheet.getColumn(index + 3).numFmt = "@";
    });
  }
  for (const tipo of ["IPIALES", "PERU"] as const) {
    if (filter.tipo !== "todos" && filter.tipo !== tipo) continue;
    const layout = countryLayouts[tipo];
    const tab = book.addWorksheet(tipo === "PERU" ? "Perú" : "Ipiales", { views: [{ state: "frozen", ySplit: layout.header }] });
    layout.headers.forEach((label, i) => { tab.getColumn(i+1).width = Math.max(16, label.length+4); });
    if (tipo === "IPIALES") {
      tab.mergeCells("A1:M1"); tab.getCell("A1").value = "LOGISTICA";
      tab.mergeCells("N1:U1"); tab.getCell("N1").value = "CONTABILIDAD";
    }
    const head = tab.getRow(layout.header);
    head.values = [...layout.headers];
    head.font = { bold: true, color: { argb: "FFFFFFFF" } };
    head.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF14243A" } };
    for (const record of rows.filter((row) => row.tipo === tipo)) {
      tab.addRow(layout.keys.map((key) => {
        const value = record.fields[key];
        if (key === "fecha" && value) return new Date(value + "T00:00:00Z");
        return value === "" || value === undefined ? null : value;
      }));
    }
    tab.getColumn(1).numFmt = "dd/mm/yyyy";
    tab.autoFilter = `A${layout.header}:${layout.last}${tab.rowCount}`;
  }
}
