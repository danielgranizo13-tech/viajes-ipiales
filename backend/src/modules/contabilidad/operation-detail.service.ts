import { BadRequestException, ConflictException, Inject, Injectable } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { findAccountingTrip } from "./contabilidad.projection";
import { accountingReferences, workbookLayout, reportKind } from "@transporte/shared/route-report";
import { validateRouteFields } from "../reportes/route-fields";
import { StoreService } from "../../database/store.service";
import type { OperationDetail, User } from "../../domain/types";
import { requirePermission } from "../../common/permissions/permissions.service";
import { audit } from "../auditoria/auditoria.service";
import { financialReadiness } from "../maestros/rutas/route-planning.service";

export const operationDetailSchema = z.object({
  planilla: z.string().trim().max(100).optional(),
  cpi: z.string().trim().max(100).optional(),
  carrierInvoice: z.string().trim().max(100).optional(),
  cashReference: z.string().trim().max(100).optional(),
  note: z.string().trim().max(2000).optional(),
  reportFields: z.record(z.string(), z.union([z.string(), z.number()])).optional(),
  motivo: z.string().trim().min(5).max(1000),
}).strict();

function accountingFields({ reportFields, ...fields }: OperationDetail) {
  return { ...fields,
    planilla: String(reportFields.planilla ?? fields.planilla),
    cpi: String(reportFields.cpi ?? fields.cpi),
    carrierInvoice: String(reportFields.facturaTrans ?? fields.carrierInvoice),
  };
}

@Injectable()
export class OperationDetailService {
  constructor(@Inject(StoreService) private readonly store: StoreService) {}
  async get(user: User, id: string) {
    requirePermission(user, "contabilidad:leer");
    const state = await this.store.repository.read();
    const trip = findAccountingTrip(state, id);
    const record = state.operationDetails.find((item) => item.tripId === id);
    return { tripId: id, code: trip.code, country: state.routes.find((route) => route.id === trip.routeId)?.country,
      fields: record ? accountingFields(record) : null,
      reportFields: record?.reportFields ?? {},
      readiness: financialReadiness(state, trip) };
  }
  async save(user: User, id: string, input: z.infer<typeof operationDetailSchema>) {
    requirePermission(user, "contabilidad:editar");
    return this.store.repository.mutate(async (state) => {
      const trip = findAccountingTrip(state, id);
      if (trip.stage === "CANCELADO" || trip.accounting.closed) throw new ConflictException("La operación está cancelada o su contabilidad cerrada.");
      const { motivo, ...changes } = input;
      const country = state.routes.find((route) => route.id === trip.routeId)?.country;
      const { reportFields = {}, ...references } = changes;
      const allowed = new Set<string>(["note", ...(country ? accountingReferences[country].map(({ key }) => key) : [])]);
      if (Object.keys(references).some((key) => !allowed.has(key)))
        throw new BadRequestException("La referencia enviada no corresponde al país del viaje.");
      if (Object.keys(reportFields).some((key) => !workbookKeys(country).has(key)))
        throw new BadRequestException("Los campos del Excel enviado no corresponden al país del viaje.");
      const existing = state.operationDetails.find((item) => item.tripId === id);
      const current = existing ? accountingFields(existing) : null;
      if (!Object.keys(references).some((key) => references[key as keyof typeof references] !== (current?.[key as keyof typeof current] ?? "")) && !Object.keys(reportFields).some((key) => reportFields[key] !== (existing?.reportFields[key] ?? "")))
        throw new BadRequestException("Modifica al menos una referencia o nota antes de guardar.");
      let validatedReportFields = {};
      if (Object.keys(reportFields).length) {
        const route = state.routes.find((item) => item.id === trip.routeId);
        const kind = reportKind(country, `${route?.destination ?? ""} ${route?.name ?? ""}`);
        if (!kind) throw new BadRequestException("El viaje no tiene una plantilla asociada.");
        const layout = workbookLayout[kind];
        const currentFields = existing?.reportFields ?? {};
        const fields = Object.fromEntries(layout.keys.filter((key) => key !== "cxcTci").map((key) => [key, reportFields[key] ?? currentFields[key] ?? ""])) as Record<string, string | number>;
        const validated = validateRouteFields(kind, fields, "trip");
        validatedReportFields = validated;
      }
      const now = new Date().toISOString();
      let record = existing;
      if (!record) {
        record = { id: randomUUID(), tripId: id, planilla: "", cpi: "", carrierInvoice: "", cashReference: "", note: "", reportFields: {}, updatedAt: now, updatedBy: user.id };
        state.operationDetails.push(record);
      }
      const before = accountingFields(record);
      Object.assign(record, references, { updatedAt: now, updatedBy: user.id });
      Object.assign(record.reportFields, validatedReportFields);
      Object.assign(record.reportFields, reportFields);
      if (references.planilla !== undefined) record.reportFields.planilla = references.planilla;
      if (references.cpi !== undefined) record.reportFields.cpi = references.cpi;
      if (references.carrierInvoice !== undefined) record.reportFields.facturaTrans = references.carrierInvoice;
      audit(state, user, "DETALLE_OPERACION_EDITADO", `${trip.code}: ${motivo}. ${JSON.stringify({ before, after: accountingFields(record) })}`);
      return accountingFields(record);
    });
  }
}

function workbookKeys(country: string | undefined) {
  return new Set(country === "Perú"
    ? ["fecha", "mes", "ruta", "conductor", "empresa", "placa", "producto", "cpi", "flete", "pagoFlete"]
    : country === "Colombia"
      ? ["fecha", "mes", "conductor", "placa", "arrastre", "operadora", "ruta", "descargueLugar", "detalle", "flete", "descargueMonto", "standBy", "facturaNvp", "planilla", "combustibleTotal", "efectivo", "fleteTci", "numeroFactura", "facturaTrans", "fleteTransp", "cxcTci"]
      : []);
}
