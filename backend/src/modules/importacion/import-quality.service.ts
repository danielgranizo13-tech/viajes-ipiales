import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { StoreService } from "../../database/store.service";
import type { User } from "../../domain/types";
import { requirePermission } from "../../common/permissions/permissions.service";
import { audit } from "../auditoria/auditoria.service";
import type { ImportRow } from "./importacion.types";
import { normalizeImportText } from "./workbook-parser";

export const aliasSchema = z.object({ source: z.string().trim().min(1).max(150), routeId: z.string().uuid(), motivo: z.string().trim().min(5).max(1000) }).strict();
export const aliasUpdateSchema = aliasSchema.partial().extend({ active: z.boolean().optional(), motivo: z.string().trim().min(5).max(1000) }).strict();

@Injectable()
export class ImportQualityService {
  constructor(@Inject(StoreService) private readonly store: StoreService) {}
  async aliases(user: User) {
    requirePermission(user, "importacion:ejecutar");
    return (await this.store.repository.read()).importAliases;
  }
  async createAlias(user: User, input: z.infer<typeof aliasSchema>) {
    requirePermission(user, "importacion:ejecutar");
    return this.store.repository.mutate((state) => {
      if (!state.routes.some((route) => route.id === input.routeId && route.active !== false)) throw new NotFoundException("La ruta no está activa.");
      if (state.importAliases.some((alias) => normalizeImportText(alias.source) === normalizeImportText(input.source))) throw new ConflictException("Ya existe una equivalencia para ese nombre. Edítala.");
      const alias = { id: randomUUID(), source: input.source, routeId: input.routeId, active: true, updatedAt: new Date().toISOString(), updatedBy: user.id };
      state.importAliases.push(alias);
      audit(state, user, "ALIAS_IMPORTACION_CREADO", `${input.source} -> ${input.routeId}. ${input.motivo}`);
      return alias;
    });
  }
  async updateAlias(user: User, id: string, input: z.infer<typeof aliasUpdateSchema>) {
    requirePermission(user, "importacion:ejecutar");
    return this.store.repository.mutate((state) => {
      const alias = state.importAliases.find((item) => item.id === id);
      if (!alias) throw new NotFoundException("No se encontró la equivalencia.");
      if (input.routeId && !state.routes.some((route) => route.id === input.routeId && route.active !== false)) throw new NotFoundException("La ruta no está activa.");
      if (input.source && state.importAliases.some((item) => item.id !== id && normalizeImportText(item.source) === normalizeImportText(input.source!))) throw new ConflictException("Ya existe una equivalencia para ese nombre.");
      const before = { ...alias };
      Object.assign(alias, { source: input.source ?? alias.source, routeId: input.routeId ?? alias.routeId, active: input.active ?? alias.active, updatedAt: new Date().toISOString(), updatedBy: user.id });
      audit(state, user, "ALIAS_IMPORTACION_EDITADO", `${id}: ${input.motivo}. ${JSON.stringify({ before, after: alias })}`);
      return alias;
    });
  }
  async quality(user: User, id: string) {
    requirePermission(user, "importacion:ejecutar");
    const state = await this.store.repository.read();
    const batch = state.importBatches.find((item) => item.id === id);
    if (!batch) throw new NotFoundException("No se encontró la importación.");
    const rows = batch.rows as ImportRow[];
    const importedRows = new Set(state.importRecords.filter((record) => record.batchId === id).map((record) => record.rowNumber));
    const issues = new Map<string, number>();
    const routes = new Map<string, { count: number; matched: number; routeId: string | null }>();
    const sum = (selected: ImportRow[], field: "freight" | "cost" | "fuel" | "advance") => Math.round(selected.reduce((total, row) => total + (Number.isFinite(row.values[field]) ? row.values[field] : 0), 0) * 100) / 100;
    for (const row of rows) {
      for (const issue of row.issues) issues.set(issue, (issues.get(issue) || 0) + 1);
      const key = row.values.route || "(vacío)";
      const value = routes.get(key) || { count: 0, matched: 0, routeId: null };
      value.count++;
      if (row.values.routeId) { value.matched++; value.routeId = row.values.routeId; }
      routes.set(key, value);
    }
    const eligible = rows.filter((row) => !row.issues.length && !row.duplicate);
    const imported = rows.filter((row) => importedRows.has(row.rowNumber));
    const options = batch.options as { currency?: string; includeFinancials?: boolean };
    if (imported.some((row) => row.issues.length || row.duplicate)) throw new BadRequestException("Los registros importados no coinciden con la vista previa.");
    return { batchId: id, status: batch.status, fileName: batch.fileName, sheetName: batch.sheetName,
      counts: { total: rows.length, eligible: eligible.length, invalid: rows.filter((row) => row.issues.length > 0).length, duplicate: rows.filter((row) => row.duplicate).length, imported: imported.length, pending: eligible.length - imported.length },
      issues: [...issues].map(([message, count]) => ({ message, count })).sort((a, b) => b.count - a.count),
      routes: [...routes].map(([source, value]) => ({ source, ...value })),
      financials: options.includeFinancials ? { currency: options.currency, eligible: { freight: sum(eligible, "freight"), cost: sum(eligible, "cost"), fuel: sum(eligible, "fuel"), advance: sum(eligible, "advance") }, imported: { freight: sum(imported, "freight"), cost: sum(imported, "cost"), fuel: sum(imported, "fuel"), advance: sum(imported, "advance") } } : null,
      note: "Las sumas corresponden solo a filas válidas de esta vista previa; no certifican conciliación bancaria ni cierre contable." };
  }
}
