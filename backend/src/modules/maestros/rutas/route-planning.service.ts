import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { StoreService } from "../../../database/store.service";
import type { AppState, Trip, User } from "../../../domain/types";
import { requirePermission } from "../../../common/permissions/permissions.service";
import { audit } from "../../auditoria/auditoria.service";

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Usa AAAA-MM-DD.").refine((s) => !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s, "Fecha inválida.");
const money = z.number().finite().positive().max(100000000).refine((n) => Math.abs(n * 100 - Math.round(n * 100)) < 0.00001, "Usa dos decimales como máximo.");
export const tariffSchema = z.object({
  routeId: z.string().uuid(), companyId: z.string().uuid().nullable().optional(),
  currency: z.enum(["USD", "PEN", "COP"]), amount: money,
  effectiveFrom: day, effectiveTo: day.nullable().optional(),
  note: z.string().trim().max(1000).default(""),
}).strict();
export const tariffUpdateSchema = tariffSchema.partial().extend({ active: z.boolean().optional(), motivo: z.string().trim().min(5).max(1000) }).strict();
export const requirementSchema = z.object({
  requiredDocuments: z.array(z.object({ entityType: z.enum(["TRIP", "VEHICLE", "DRIVER"]), category: z.string().trim().min(1).max(100) }).strict()).max(20),
  active: z.boolean(), motivo: z.string().trim().min(10).max(1000),
}).strict();
const isoDay = (s: string | null | undefined) => s ? `${s}T00:00:00.000Z` : null;
function windowOverlaps(a: {effectiveFrom:string;effectiveTo:string|null}, b: {effectiveFrom:string;effectiveTo:string|null}) {
  return a.effectiveFrom <= (b.effectiveTo || "9999") && b.effectiveFrom <= (a.effectiveTo || "9999");
}
export function financialReadiness(state: AppState, trip: Trip) {
  const policy = state.routeRequirements.find((item) => item.routeId === trip.routeId && item.active);
  const missing = (policy?.requiredDocuments || []).filter((rule) => {
    const id = rule.entityType === "TRIP" ? trip.id : rule.entityType === "VEHICLE" ? trip.vehicleId : trip.driverId;
    return !state.documents.some((doc) => doc.active && doc.entityType === rule.entityType && doc.entityId === id && doc.category.trim().toLocaleLowerCase() === rule.category.trim().toLocaleLowerCase() && (!doc.expiresAt || Date.parse(doc.expiresAt) >= Date.now()));
  });
  return { policyActive: Boolean(policy), requiredDocuments: policy?.requiredDocuments || [], missingDocuments: missing, canClose: missing.length === 0 };
}

@Injectable()
export class RoutePlanningService {
  constructor(@Inject(StoreService) private readonly store: StoreService) {}
  async tariffs(user: User) {
    requirePermission(user, "contabilidad:leer");
    return (await this.store.repository.read()).routeTariffs;
  }
  async tariffOptions(user: User) {
    requirePermission(user, "contabilidad:leer");
    const state = await this.store.repository.read();
    return {
      routes: state.routes.filter((route) => route.active !== false).map(({ id, name, country }) => ({ id, name, country })),
      companies: state.companies.filter((company) => company.active).map(({ id, name }) => ({ id, name })),
    };
  }
  async createTariff(user: User, input: z.infer<typeof tariffSchema>) {
    requirePermission(user, "contabilidad:editar");
    return this.store.repository.mutate((state) => {
      this.validateTariff(state, input);
      const now = new Date().toISOString();
      const tariff = { id: randomUUID(), routeId: input.routeId, companyId: input.companyId ?? null, currency: input.currency, amount: input.amount,
        effectiveFrom: isoDay(input.effectiveFrom)!, effectiveTo: isoDay(input.effectiveTo), active: true, note: input.note, updatedAt: now, updatedBy: user.id };
      this.checkOverlap(state, tariff);
      state.routeTariffs.push(tariff);
      audit(state, user, "TARIFA_CREADA", `${tariff.id}: ${JSON.stringify(tariff)}`);
      return tariff;
    });
  }
  async updateTariff(user: User, id: string, input: z.infer<typeof tariffUpdateSchema>) {
    requirePermission(user, "contabilidad:editar");
    return this.store.repository.mutate((state) => {
      const tariff = state.routeTariffs.find((item) => item.id === id);
      if (!tariff) throw new NotFoundException("No se encontró la tarifa.");
      const { motivo, effectiveFrom, effectiveTo, ...patch } = input;
      const next = { ...tariff, ...patch,
        effectiveFrom: effectiveFrom ? isoDay(effectiveFrom)! : tariff.effectiveFrom,
        effectiveTo: effectiveTo === undefined ? tariff.effectiveTo : isoDay(effectiveTo),
        updatedAt: new Date().toISOString(), updatedBy: user.id };
      this.validateTariff(state, next);
      this.checkOverlap(state, next, id);
      Object.assign(tariff, next);
      audit(state, user, "TARIFA_EDITADA", `${id}: ${motivo}. ${JSON.stringify(next)}`);
      return tariff;
    });
  }
  async requirements(user: User, routeId: string) {
    requirePermission(user, "rutas:leer");
    const state = await this.store.repository.read();
    if (!state.routes.some((route) => route.id === routeId)) throw new NotFoundException("No se encontró la ruta.");
    return state.routeRequirements.find((item) => item.routeId === routeId) || {routeId, requiredDocuments: [], active: false};
  }
  async setRequirements(user: User, routeId: string, input: z.infer<typeof requirementSchema>) {
    requirePermission(user, "rutas:editar");
    return this.store.repository.mutate((state) => {
      if (!state.routes.some((route) => route.id === routeId)) throw new NotFoundException("No se encontró la ruta.");
      const keys = input.requiredDocuments.map((item) => `${item.entityType}:${item.category.toLocaleLowerCase()}`);
      if (new Set(keys).size !== keys.length) throw new BadRequestException("Hay requisitos de documento repetidos.");
      const now = new Date().toISOString();
      let rule = state.routeRequirements.find((item) => item.routeId === routeId);
      if (!rule) { rule = { id: randomUUID(), routeId, requiredDocuments: [], active: false, updatedAt: now, updatedBy: user.id }; state.routeRequirements.push(rule); }
      const before = { ...rule };
      rule.requiredDocuments = input.requiredDocuments;
      rule.active = input.active;
      rule.updatedAt = now;
      rule.updatedBy = user.id;
      audit(state, user, "REQUISITOS_RUTA", `${routeId}: ${input.motivo}. ${JSON.stringify({ before, after: rule })}`);
      return rule;
    });
  }
  private validateTariff(state: AppState, tariff: {routeId:string;companyId?:string|null;effectiveFrom:string;effectiveTo?:string|null}) {
    if (!state.routes.some((route) => route.id === tariff.routeId)) throw new NotFoundException("No se encontró la ruta.");
    if (tariff.companyId && !state.companies.some((company) => company.id === tariff.companyId)) throw new NotFoundException("No se encontró la empresa.");
    if (tariff.effectiveTo && tariff.effectiveTo < tariff.effectiveFrom) throw new BadRequestException("El fin de vigencia es anterior al inicio.");
  }
  private checkOverlap(state: AppState, tariff: AppState["routeTariffs"][number], excluding?: string) {
    if (tariff.active && state.routeTariffs.some((item) => item.id !== excluding && item.active && item.routeId === tariff.routeId && item.companyId === tariff.companyId && item.currency === tariff.currency && windowOverlaps(item, tariff)))
      throw new ConflictException("Existe una tarifa activa para esa ruta, empresa, moneda y período.");
  }
}
