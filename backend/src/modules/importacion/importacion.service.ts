import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { createHash, randomUUID } from "node:crypto";
import type { z } from "zod";
import { StoreService } from "../../database/store.service";
import type { ImportBatch, Trip, User } from "../../domain/types";
import { blankAccounting } from "../../domain/seed";
import { requirePermission } from "../../common/permissions/permissions.service";
import { cleanFileName } from "../../common/files/upload";
import { audit } from "../auditoria/auditoria.service";
import {
  confirmImportSchema,
  type ImportOptions,
  type ImportRow,
} from "./importacion.types";
import { normalizeImportText, parseWorkbook } from "./workbook-parser";

@Injectable()
export class ImportacionService {
  constructor(@Inject(StoreService) private readonly store: StoreService) {}
  async preview(user: User, file: Express.Multer.File, options: ImportOptions) {
    requirePermission(user, "importacion:ejecutar");
    if (!file?.buffer || !file.originalname.toLowerCase().endsWith(".xlsx"))
      throw new BadRequestException(
        "Adjunta un archivo .xlsx en el campo file.",
      );
    const current = await this.store.repository.read();
    const explicitNames = new Set(Object.keys(options.routeMappings).map(normalizeImportText));
    const savedMappings = Object.fromEntries(current.importAliases.filter((alias) => alias.active && !explicitNames.has(normalizeImportText(alias.source))).map((alias) => [alias.source, alias.routeId]));
    const effectiveOptions = { ...options, routeMappings: { ...savedMappings, ...options.routeMappings } };
    const parsed = await parseWorkbook(file.buffer, effectiveOptions, current);
    const batch: ImportBatch = {
      id: randomUUID(),
      fileName: cleanFileName(file.originalname),
      sha256: createHash("sha256").update(file.buffer).digest("hex"),
      sheetName: parsed.sheetName,
      createdAt: new Date().toISOString(),
      createdBy: user.id,
      status: "PREVIEW",
      options: {
        ...effectiveOptions,
        sheet: parsed.sheetName,
        headerRow: parsed.headerRow,
        mapping: parsed.mapping,
        headers: parsed.headers,
      },
      rows: parsed.rows,
      summary: parsed.summary,
    };
    await this.store.repository.mutate((state) => {
      state.importBatches.push(batch);
      audit(
        state,
        user,
        "IMPORTACION_PREVISUALIZADA",
        `${batch.fileName}: ${parsed.summary.total} filas; ${parsed.summary.valid} válidas. No se crearon viajes.`,
      );
    });
    return {
      ...parsed,
      batchId: batch.id,
      fileName: batch.fileName,
      createdAt: batch.createdAt,
      currency: options.currency,
      includeFinancials: options.includeFinancials,
    };
  }
  async history(user: User) {
    requirePermission(user, "importacion:ejecutar");
    const state = await this.store.repository.read();
    return [...state.importBatches]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 100)
      .map(({ rows, options, ...batch }) => ({
        ...batch,
        imported: state.importRecords.filter((r) => r.batchId === batch.id)
          .length,
      }));
  }
  async get(user: User, id: string) {
    requirePermission(user, "importacion:ejecutar");
    const state = await this.store.repository.read();
    const batch = state.importBatches.find((b) => b.id === id);
    if (!batch) throw new NotFoundException("No se encontró la importación.");
    return {
      ...batch,
      records: state.importRecords
        .filter((record) => record.batchId === id)
        .map((record) => ({
          rowNumber: record.rowNumber,
          tripId: record.tripId,
          code:
            state.trips.find((trip) => trip.id === record.tripId)?.code || "",
        })),
    };
  }
  async confirm(user: User, input: z.infer<typeof confirmImportSchema>) {
    requirePermission(user, "importacion:ejecutar");
    return this.store.repository.mutate((state) => {
      const batch = state.importBatches.find((b) => b.id === input.batchId);
      if (!batch)
        throw new NotFoundException("No se encontró la vista previa.");
      if (batch.status === "CONFIRMED")
        return {
          batchId: batch.id,
          alreadyConfirmed: true,
          imported: state.importRecords.filter((r) => r.batchId === batch.id)
            .length,
        };
      if (Date.now() - Date.parse(batch.createdAt) > 24 * 3600000)
        throw new ConflictException(
          "La vista previa venció. Vuelve a validar el archivo.",
        );
      const selected = new Set(input.selectedRows);
      if (selected.size !== input.selectedRows.length)
        throw new BadRequestException("La selección contiene filas repetidas.");
      const rows = (batch.rows as ImportRow[]).filter((r) =>
        selected.has(r.rowNumber),
      );
      if (
        rows.length !== selected.size ||
        rows.some((r) => r.issues.length || r.duplicate)
      )
        throw new BadRequestException(
          "Selecciona únicamente filas válidas y sin duplicados.",
        );
      const existing = new Set(state.importRecords.map((r) => r.fingerprint));
      if (rows.some((r) => existing.has(r.fingerprint)))
        throw new ConflictException(
          "Otra importación ya guardó una de estas filas. Genera una vista previa nueva.",
        );
      const options = batch.options as ImportOptions;
      const now = new Date().toISOString();
      const normalized = (s: string) =>
        normalizeImportText(s).replace(/[\s-]/g, "");
      const created = { companies: 0, vehicles: 0, drivers: 0, trailers: 0 };
      for (const row of rows) {
        const v = row.values;
        const route = state.routes.find(
          (r) => r.id === v.routeId && r.active !== false,
        );
        if (!route)
          throw new ConflictException(
            `La ruta de la fila ${row.rowNumber} ya no está activa.`,
          );
        let company = state.companies.find(
          (c) => normalizeImportText(c.name) === normalizeImportText(v.company),
        );
        if (!company) {
          company = { id: randomUUID(), name: v.company, active: true };
          state.companies.push(company);
          created.companies++;
        }
        let vehicle = state.vehicles.find(
          (item) => normalized(item.plate) === normalized(v.plate),
        );
        if (!vehicle) {
          vehicle = {
            id: randomUUID(),
            plate: v.plate,
            company: v.company,
            companyId: company.id,
            capacity: 0,
            blocked: false,
            active: false,
          };
          state.vehicles.push(vehicle);
          created.vehicles++;
        }
        let driver = state.drivers.find(
          (item) =>
            normalizeImportText(item.name) === normalizeImportText(v.driver) &&
            item.companyId === company.id,
        );
        if (!driver) {
          driver = {
            id: randomUUID(),
            name: v.driver,
            phone: "",
            company: v.company,
            companyId: company.id,
            active: false,
          };
          state.drivers.push(driver);
          created.drivers++;
        }
        let trailer = v.trailer
          ? state.trailers.find(
              (t) => normalized(t.plate) === normalized(v.trailer),
            )
          : undefined;
        if (v.trailer && !trailer) {
          trailer = {
            id: randomUUID(),
            plate: v.trailer,
            companyId: company.id,
            capacity: 0,
            active: false,
          };
          state.trailers.push(trailer);
          created.trailers++;
        }
        const accounting = { ...blankAccounting(), currency: options.currency };
        if (options.includeFinancials)
          Object.assign(accounting, {
            freight: v.freight,
            cost: v.cost,
            fuel: v.fuel,
            advance: v.advance,
            invoice: v.invoice,
          });
        const trip: Trip = {
          id: randomUUID(),
          code: `IMP-${batch.id.slice(0, 8).toUpperCase()}-${row.rowNumber}`,
          vehicleId: vehicle.id,
          driverId: driver.id,
          routeId: route.id,
          companyId: company.id,
          trailerId: trailer?.id ?? null,
          departureAt: v.date,
          estimatedAvailableAt: v.date,
          stage: "HISTORICO",
          historical: true,
          sourceReference:
            v.reference || `${batch.fileName} · fila ${row.rowNumber}`,
          cargo: v.cargo,
          client: v.client,
          blocked: false,
          events: [
            {
              id: randomUUID(),
              stage: "HISTORICO",
              at: now,
              note: `Importación histórica de ${batch.fileName}, hoja ${batch.sheetName}, fila ${row.rowNumber}. No confirma regreso ni descanso. ${input.motivo}`,
              userName: user.name,
            },
          ],
          accounting,
        };
        state.trips.push(trip);
        state.importRecords.push({
          id: randomUUID(),
          batchId: batch.id,
          rowNumber: row.rowNumber,
          fingerprint: row.fingerprint,
          tripId: trip.id,
        });
      }
      batch.status = "CONFIRMED";
      batch.confirmedAt = now;
      batch.summary = {
        ...(batch.summary as object),
        imported: rows.length,
        notSelected: batch.rows.length - rows.length,
        createdResources: created,
      };
      audit(
        state,
        user,
        "IMPORTACION_CONFIRMADA",
        `${batch.fileName}: ${rows.length} históricos; ${batch.rows.length - rows.length} filas no seleccionadas. Motivo: ${input.motivo}. Nuevos recursos inactivos hasta completar sus datos.`,
      );
      return {
        batchId: batch.id,
        alreadyConfirmed: false,
        imported: rows.length,
        notSelected: batch.rows.length - rows.length,
        createdResources: created,
      };
    });
  }
}
