import { Inject, Injectable } from "@nestjs/common";

import { StoreService } from "../../database/store.service";
import { User } from "../../domain/types";

import { requirePermission } from "../../common/permissions/permissions.service";
import PDFDocument from "pdfkit";
import ExcelJS from "exceljs";
import { reportKind } from "@transporte/shared/route-report";
import type { AppState } from "../../domain/types";
import {
  filteredReportState,
  tripCompany,
  type ReportFilters,
} from "./reportes.filters";
import { accountingTrip, financialState } from "../contabilidad/contabilidad.projection";
import { routeWorkbook } from "./route-report.service";
import { reportSummary } from "./reportes.summary";

const exportHeaders = [
  "Viaje", "Empresa", "Ruta", "Salida", "Etapa", "Moneda", "Flete",
  "Costo transporte", "Combustible", "Anticipo", "Margen", "Factura",
  "Pagado", "Cerrado",
];
function exportRows(state: AppState): (string | number)[][] {
  return state.trips.map((t) => [
    t.code,
    tripCompany(state, t),
    state.routes.find((r) => r.id === t.routeId)?.name || "",
    t.departureAt,
    t.stage,
    t.accounting.currency ?? "USD",
    t.accounting.freight,
    t.accounting.cost,
    t.accounting.fuel,
    t.accounting.advance,
    Math.round((t.accounting.freight - t.accounting.cost - t.accounting.fuel) * 100) / 100,
    t.accounting.invoice,
    t.accounting.paid ? "Sí" : "No",
    t.accounting.closed ? "Sí" : "No",
  ]);
}

@Injectable()
export class ReportesService {
  constructor(@Inject(StoreService) private readonly store: StoreService) {}
  async list(user: User, filters: ReportFilters = { status: "todos" }) {
    requirePermission(user, "reportes:leer");
    const all = financialState(await this.store.repository.read()),
      state = filteredReportState(all, filters);
    return {
      summary: reportSummary(state),
      records: state.trips.map((trip) => ({
        ...accountingTrip(state, trip),
        companyName: tripCompany(state, trip),
      })),
      filters,
      options: {
        routes: [
          ...new Set(
            all.trips
              .map(
                (t) => all.routes.find((r) => r.id === t.routeId)?.name || "",
              )
              .filter(Boolean),
          ),
        ].sort(),
        companies: [
          ...new Set(all.trips.map((t) => tripCompany(all, t)).filter(Boolean)),
        ].sort(),
      },
    };
  }
  async summary(user: User, filters: ReportFilters = { status: "todos" }) {
    requirePermission(user, "reportes:resumen");
    return reportSummary(
      filteredReportState(await this.store.repository.read(), filters),
    );
  }
  async exportReport(user: User, filters: ReportFilters = { status: "todos" }) {
    requirePermission(user, "reportes:exportar");
    const state = filteredReportState(
      await this.store.repository.read(),
      filters,
    );
    const cell = (value: string | number) => {
      let s = String(value);
      if (typeof value === "string" && /^[=+@\-\t\r\n]/.test(s)) s = "'" + s;
      return '"' + s.replace(/"/g, '""') + '"';
    };
    const rows: (string | number)[][] = [exportHeaders, ...exportRows(state)];
    return "\uFEFF" + rows.map((row) => row.map(cell).join(",")).join("\r\n");
  }
  async excel(user: User, filters: ReportFilters = { status: "todos" }, includeRouteSheets = false) {
    requirePermission(user, "reportes:exportar");
    const all = await this.store.repository.read();
    if (includeRouteSheets && user.permisos?.includes("informes_ruta:exportar")) {
      return routeWorkbook(financialState(all), { tipo: filters.country === "Colombia" ? "IPIALES" : filters.country === "Perú" ? "PERU" : "todos" });
    }
    const state = filteredReportState(all, filters);
    const workbook = new ExcelJS.Workbook();
    workbook.creator = "TransporteOps";
    const sheet = workbook.addWorksheet("Viajes", {
      views: [{ state: "frozen", ySplit: 1 }],
    });
    const widths = [18, 31, 30, 21, 18, 11, 16, 20, 16, 16, 16, 24, 11, 11];
    sheet.columns = [...exportHeaders,"Destino","País"].map((header, index) => ({ header: index === 3 ? "Salida (Ecuador)" : header, width: widths[index] ?? 16 }));
    sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: state.trips.length + 1, column: exportHeaders.length + 2 } };
    const heading = sheet.getRow(1);
    heading.height = 27;
    heading.font = { name: "Aptos", size: 11, bold: true, color: { argb: "FFFFFFFF" } };
    heading.alignment = { vertical: "middle" };
    heading.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF14243A" } };
    for (const [index, values] of exportRows(state).entries()) {
      const route=state.routes.find(r=>r.id===state.trips[index].routeId);
      const kind=reportKind(route?.country,`${route?.destination ?? ""} ${route?.name ?? ""}`);
      values.push(kind==="PERU" ? "Perú" : kind==="IPIALES" ? "Ipiales" : route?.destination ?? "", route?.country ?? "");
      const row = sheet.addRow(values.map((value, column) => column === 3 ? new Date(Date.parse(String(value)) - 5 * 3600000) : value));
      row.height = 21;
      row.alignment = { vertical: "middle" };
      if (index % 2 === 1)
        row.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF2F6FC" } };
    }
    sheet.getColumn(4).numFmt = "dd/mm/yyyy hh:mm";
    for (let column = 7; column <= 11; column++)
      sheet.getColumn(column).numFmt = "#,##0.00";
    return Buffer.from(await workbook.xlsx.writeBuffer());
  }
  async pdf(user: User, filters: ReportFilters = { status: "todos" }) {
    requirePermission(user, "reportes:exportar");
    const state = filteredReportState(
        await this.store.repository.read(),
        filters,
      ),
      summary = reportSummary(state);
    return new Promise<Buffer>((resolve, reject) => {
      const doc = new PDFDocument({
        size: "A4",
        layout: "landscape",
        margin: 36,
        info: {
          Title: "TransporteOps - Reporte de viajes",
          Author: "TransporteOps",
        },
      });
      const chunks: Buffer[] = [];
      doc.on("data", (b) => chunks.push(Buffer.from(b)));
      doc.on("end", () => resolve(Buffer.concat(chunks)));
      doc.on("error", reject);
      const sanitize = (s: string) => s.replaceAll("→", "a");
      doc
        .font("Helvetica-Bold")
        .fontSize(18)
        .fillColor("#10243f")
        .text("TransporteOps | Reporte de viajes");
      doc
        .moveDown(0.5)
        .font("Helvetica")
        .fontSize(9)
        .fillColor("#53657d")
        .text(
          `Generado: ${new Date().toLocaleString("es-EC", { timeZone: "America/Guayaquil" })} (Ecuador)`,
        );
      doc.text(
        `Período: ${filters.from || "inicio"} a ${filters.to || "actualidad"} | Ruta: ${sanitize(filters.route || "todas")} | Empresa: ${filters.company || "todas"} | ${state.trips.length} registros.`,
      );
      doc.moveDown(0.8);
      for (const total of summary.totalsByCurrency)
        doc
          .fontSize(10)
          .fillColor("#10243f")
          .text(
            `${total.currency}: fletes ${total.freight.toFixed(2)} | costos ${total.costs.toFixed(2)} | margen ${total.margin.toFixed(2)} | pendiente ${total.pending.toFixed(2)}`,
          );
      doc
        .moveDown()
        .fontSize(8)
        .fillColor("#697a91")
        .text(
          "Importes por moneda, sin conversión. Cancelados excluidos de totales. No incluye datos de flota ni teléfonos.",
        );
      doc.moveDown();
      const widths = [125, 90, 52, 77, 85, 85, 85, 155],
        labels = [
          "Viaje",
          "Salida",
          "Moneda",
          "Etapa",
          "Flete",
          "Costos",
          "Margen",
          "Factura",
        ];
      const draw = (values: string[], header = false) => {
        let x = 36;
        const y = doc.y;
        if (header) doc.rect(36, y - 4, 770, 22).fill("#eaf0f8");
        doc
          .fillColor(header ? "#223d62" : "#223449")
          .font(header ? "Helvetica-Bold" : "Helvetica")
          .fontSize(8);
        values.forEach((value, i) => {
          doc.text(value, x, y, {
            width: widths[i] - 8,
            height: 18,
            lineBreak: false,
            ellipsis: true,
          });
          x += widths[i];
        });
        doc.y = y + 24;
      };
      draw(labels, true);
      for (const trip of state.trips) {
        if (doc.y > doc.page.height - 55) {
          doc.addPage();
          draw(labels, true);
        }
        const a = trip.accounting;
        draw([
          trip.code,
          new Date(trip.departureAt).toLocaleDateString("es-EC", {
            timeZone: "America/Guayaquil",
          }),
          a.currency || "USD",
          trip.stage,
          a.freight.toFixed(2),
          (a.cost + a.fuel).toFixed(2),
          (a.freight - a.cost - a.fuel).toFixed(2),
          a.invoice || "Sin factura",
        ]);
      }
      if (!state.trips.length)
        doc.moveDown().text("No hay viajes para la selección.");
      doc.end();
    });
  }
}
