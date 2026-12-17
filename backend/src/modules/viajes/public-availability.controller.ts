import { BadRequestException, Body, ConflictException, Controller, ForbiddenException, Get, Inject, NotFoundException, Param, Post, UploadedFile, UseInterceptors } from "@nestjs/common";
import { requirePermission } from "../../common/permissions/permissions.service";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { Permiso } from "../../common/decorators/permiso.decorator";
import type { User } from "../../domain/types";
import { FileInterceptor } from "@nestjs/platform-express";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { Public } from "../../common/decorators/public.decorator";
import { parse } from "../../common/pipes/validation.pipe";
import { StoreService } from "../../database/store.service";
import { DocumentosService } from "../documentos/documentos.service";
import { audit } from "../auditoria/auditoria.service";

const reviewAction = "INFORME_DISPONIBILIDAD_REVISADO";
const plateKey = (plate: string) => plate.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
const BUSINESS_TIME_ZONE = "America/Guayaquil";
function localDateString(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: BUSINESS_TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(date);
  const part = (type: string) => parts.find(item => item.type === type)!.value;
  return `${part("year")}-${part("month")}-${part("day")}`;
}
function shiftLocalDate(value: string, days: number) {
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + days));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
}
const baseSchema = z.object({
  location: z.string().trim().min(2).max(160),
  loadStatus: z.enum(["LLENO", "VACIO"]),
  available: z.union([z.literal("true"), z.literal("false"), z.boolean()]),
});
const availableSchema = baseSchema.extend({
  available: z.union([z.literal("true"), z.literal(true)]),
  loadingWhen: z.enum(["TODAY", "TOMORROW"]),
  loadingDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  en_planta: z.enum(["true", "false"]),
  hora_estimada_llegada: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/).nullable().optional(),
  plate: z.string().trim().min(2).max(30),
  driverName: z.string().trim().min(2).max(120),
}).superRefine((value, context) => {
  if (value.loadingDate) {
    const expectedLoadingDate = shiftLocalDate(localDateString(), value.loadingWhen === "TODAY" ? 0 : 1);
    if (value.loadingDate !== expectedLoadingDate) {
      context.addIssue({ code: "custom", path: ["loadingDate"], message: "La fecha de carga ya no coincide con la opción seleccionada. Selecciona Hoy o Mañana nuevamente." });
    }
  }
  if (value.en_planta === "false" && !value.hora_estimada_llegada) {
    context.addIssue({ code: "custom", path: ["hora_estimada_llegada"], message: "Indica la hora estimada de llegada a planta." });
  }
  if (value.en_planta === "true" && value.hora_estimada_llegada) {
    context.addIssue({ code: "custom", path: ["hora_estimada_llegada"], message: "No se requiere hora estimada si el vehículo ya está en planta." });
  }
});
const lookupActiveSchema = z.object({
  plate: z.string().trim().min(2).max(30),
  driverName: z.string().trim().min(2).max(120),
});
const dispatchSchema = z.object({
  invoiceNumber: z.string().trim().min(1).max(80),

});

@Controller("public/availability")
export class PublicAvailabilityController {
  constructor(
    @Inject(StoreService) private readonly store: StoreService,
    @Inject(DocumentosService) private readonly documents: DocumentosService,
  ) {}

  @Permiso("viajes:leer")
  @Get("reports")
  async reports(@CurrentUser() _user: User) {
    const state = await this.store.repository.read();
    const reviewed = new Set(state.audit.filter(entry => entry.action === reviewAction).map(entry => entry.detail));
    const statusOrder = { WAITING: 0, CALLED: 1, IN_ROUTE: 2, COMPLETED: 3 } as const;
    return (state.availabilityCheckIns ?? [])
      .slice()
      .sort((a, b) => statusOrder[a.status] - statusOrder[b.status]
        || (a.status === "WAITING" && b.status === "WAITING" ? (a.loadingDate ?? "9999-12-31").localeCompare(b.loadingDate ?? "9999-12-31") : 0)
        || (a.status === "WAITING" && b.status === "WAITING"
          ? (a.queuePosition ?? Number.MAX_SAFE_INTEGER) - (b.queuePosition ?? Number.MAX_SAFE_INTEGER)
          : (b.dispatchedAt ?? b.createdAt).localeCompare(a.dispatchedAt ?? a.createdAt)))
      .map((row) => ({
        id: row.id,
        sequence: row.queuePosition ?? row.assignedTurnNumber ?? row.sequence,
        location: row.location,
        loadStatus: row.loadStatus,
        loadingWhen: row.loadingWhen,
        loadingDate: row.loadingDate,
        enPlanta: row.enPlanta,
        horaEstimadaLlegada: row.horaEstimadaLlegada,
        plate: row.plate,
        driverName: row.driverName,
        documentId: row.documentId,
        reviewed: reviewed.has(row.id),
        status: row.status,
        invoiceNumber: row.invoiceNumber,
        trailerPlate: row.trailerPlate,
        destination: row.destination,
        dispatchedAt: row.dispatchedAt,
        completedAt: row.completedAt,
        createdAt: row.createdAt,
      }));
  }

  @Permiso("viajes:leer")
  @Post("reports/:id/review")
  async reviewReport(@CurrentUser() user: User, @Param("id") id: string) {
    requirePermission(user, "documentos:leer");
    requirePermission(user, "documentos:descargar");
    if (user.role !== "ADMIN" && user.role !== "SUPERVISOR") {
      throw new ForbiddenException("No tienes permiso para revisar este informe.");
    }
    return this.store.repository.mutate(state => {
      const report = state.availabilityCheckIns?.find(item => item.id === id);
      if (!report) throw new NotFoundException("No se encontró el informe.");
      if (!report.documentId || report.documentId === "pending") throw new ConflictException("La foto aún no está disponible.");
      if (!state.audit.some(entry => entry.action === reviewAction && entry.detail === id)) {
        audit(state, user, reviewAction, id);
      }
      return { id, reviewed: true };
    });
  }

  @Public()
  @Post("reports/lookup-active")
  async lookupActiveReport(@Body() body: unknown) {
    const input = parse(lookupActiveSchema, body);
    const state = await this.store.repository.read();
    const report = (state.availabilityCheckIns ?? []).find((item) =>
      item.status !== "COMPLETED" && plateKey(item.plate) === plateKey(input.plate),
    );
    if (!report) return { active: false };
    const normalizeName = (value: string) => value.trim().replace(/\s+/g, " ").toLocaleLowerCase();
    if (normalizeName(report.driverName) !== normalizeName(input.driverName)) {
      throw new ConflictException("Esta placa ya tiene un turno activo. Verifica el nombre del conductor o contacta a administración.");
    }
    return {
      active: true,
      id: report.id,
      sequence: report.queuePosition ?? report.assignedTurnNumber ?? report.sequence,
      plate: report.plate,
      driverName: report.driverName,
      loadingWhen: report.loadingWhen,
      loadingDate: report.loadingDate,
      enPlanta: report.enPlanta,
      horaEstimadaLlegada: report.horaEstimadaLlegada,
      status: report.status,
      invoiceNumber: report.invoiceNumber,

    };
  }

  @Public()
  @Get("reports/:id/status")
  async driverStatus(@Param("id") id: string) {
    const state = await this.store.repository.read();
    const report = (state.availabilityCheckIns ?? []).find((item) => item.id === id);
    if (!report) throw new NotFoundException("No se encontró el turno de disponibilidad.");
    return {
      id: report.id,
      sequence: report.queuePosition ?? report.assignedTurnNumber ?? report.sequence,
      plate: report.plate,
      driverName: report.driverName,
      loadingWhen: report.loadingWhen,
      loadingDate: report.loadingDate,
      enPlanta: report.enPlanta,
      horaEstimadaLlegada: report.horaEstimadaLlegada,
      status: report.status,
      invoiceNumber: report.invoiceNumber,

    };
  }

  @Permiso("viajes:leer")
  @Post("reports/:id/assign")
  async assignReport(@CurrentUser() user: User, @Param("id") id: string) {
    if (user.role !== "ADMIN" && user.role !== "SUPERVISOR") {
      throw new ForbiddenException("Solo ADMIN o SUPERVISOR puede asignar turnos.");
    }
    return this.store.repository.mutate((state) => {
      const report = (state.availabilityCheckIns ?? []).find((item) => item.id === id);
      if (!report) throw new NotFoundException("No se encontró el turno de disponibilidad.");
      if (report.status !== "WAITING" || report.queuePosition === null) {
        throw new ConflictException("Solo se pueden asignar turnos que estén en cola.");
      }
      if (!report.loadingDate) throw new ConflictException("La fecha de carga no está registrada; no se puede asignar este turno.");
      if (report.loadingDate > localDateString()) throw new ConflictException("Este turno está programado para una fecha futura y no se puede asignar todavía.");
      const assignedTurnNumber = report.queuePosition;
      report.status = "CALLED";
      report.queuePosition = null;
      report.assignedTurnNumber = assignedTurnNumber;
      for (const waiting of (state.availabilityCheckIns ?? [])
        .filter((item) => item.status === "WAITING" && item.loadingDate === report.loadingDate && item.queuePosition !== null && item.queuePosition > assignedTurnNumber)
        .sort((a, b) => a.queuePosition! - b.queuePosition!)) {
        waiting.queuePosition!--;
      }
      audit(state, user, "TURNO_DISPONIBILIDAD_ASIGNADO", `Turno ${assignedTurnNumber} · ${report.plate}`);
      return { id: report.id, sequence: assignedTurnNumber, plate: report.plate, driverName: report.driverName, status: report.status, invoiceNumber: null, trailerPlate: null, destination: null };
    });
  }

  @Public()
  @Post("reports/:id/dispatch-details")
  async saveDriverDispatchDetails(@Param("id") id: string, @Body() body: unknown) {
    const input = parse(dispatchSchema, body);
    return this.store.repository.mutate((state) => {
      const report = (state.availabilityCheckIns ?? []).find((item) => item.id === id);
      if (!report) throw new NotFoundException("No se encontró el turno de disponibilidad.");
      if (report.status !== "CALLED") {
        throw new ConflictException("Completa los datos solo después de que te asignen el turno.");
      }
      report.status = "IN_ROUTE";
      report.invoiceNumber = input.invoiceNumber;

      report.dispatchedAt = new Date().toISOString();
      return { id: report.id, sequence: report.assignedTurnNumber ?? report.sequence, plate: report.plate, driverName: report.driverName, status: report.status, invoiceNumber: report.invoiceNumber, loadingWhen: report.loadingWhen, loadingDate: report.loadingDate, dispatchedAt: report.dispatchedAt };
    });
  }

  @Permiso("viajes:leer")
  @Post("reports/:id/complete")
  async completeReport(@CurrentUser() user: User, @Param("id") id: string) {
    if (user.role !== "ADMIN" && user.role !== "SUPERVISOR") {
      throw new ForbiddenException("Solo ADMIN o SUPERVISOR puede cerrar turnos de disponibilidad.");
    }
    return this.store.repository.mutate((state) => {
      const report = (state.availabilityCheckIns ?? []).find((item) => item.id === id);
      if (!report) throw new NotFoundException("No se encontró el turno de disponibilidad.");
      if (report.status !== "IN_ROUTE") throw new ConflictException("Solo se pueden marcar como atendidos los turnos que están en ruta.");
      report.status = "COMPLETED";
      report.completedAt = new Date().toISOString();
      const turnNumber = report.assignedTurnNumber ?? report.sequence;
      audit(state, user, "TURNO_DISPONIBILIDAD_ATENDIDO", `Turno ${turnNumber} · ${report.plate}`);
      return { id: report.id, sequence: turnNumber, plate: report.plate, status: report.status, completedAt: report.completedAt };
    });
  }

  @Public()
  @Post()
  @UseInterceptors(FileInterceptor("photo", { limits: { files: 1, fileSize: 300 * 1024, fields: 9, fieldSize: 2000 } }))
  async submit(@Body() body: unknown, @UploadedFile() photo?: Express.Multer.File) {
    const initial = parse(baseSchema, body);
    if (initial.available === "false" || initial.available === false) return { thankYou: true };
    const input = parse(availableSchema, body);
    if (!photo?.buffer || photo.size === 0) throw new BadRequestException("Toma una foto con la cámara antes de continuar.");
    if (!(["image/jpeg", "image/png"].includes(photo.mimetype))) throw new BadRequestException("La evidencia debe ser una imagen JPG o PNG.");

    const id = randomUUID();
    const provisional = await this.store.repository.mutate((state) => {
      state.availabilityCheckIns ??= [];
      const key = plateKey(input.plate);
      const activeAvailabilityTurn = state.availabilityCheckIns.some((row) => row.status !== "COMPLETED" && plateKey(row.plate) === key);
      const activeLegacyTurn = state.turnRequests.some((turn) => {
        if (turn.status !== "WAITING" && turn.status !== "CALLED") return false;
        const vehicle = state.vehicles.find((item) => item.id === turn.vehicleId);
        return Boolean(vehicle && plateKey(vehicle.plate) === key);
      });
      if (activeAvailabilityTurn || activeLegacyTurn) {
        throw new ConflictException("Esta placa ya tiene un turno activo. Espera a que sea atendido antes de volver a registrarla.");
      }
      const sequence = state.availabilityCheckIns.reduce((max, row) => Math.max(max, row.sequence), 0) + 1;
      const loadingDate = input.loadingDate ?? shiftLocalDate(localDateString(), input.loadingWhen === "TODAY" ? 0 : 1);
      const queuePosition = state.availabilityCheckIns.reduce((max, row) => row.status === "WAITING" && row.loadingDate === loadingDate ? Math.max(max, row.queuePosition ?? 0) : max, 0) + 1;
      const row = { id, sequence, queuePosition, assignedTurnNumber: null, location: input.location, loadStatus: input.loadStatus, loadingWhen: input.loadingWhen, loadingDate, enPlanta: input.en_planta === "true", horaEstimadaLlegada: input.en_planta === "false" ? input.hora_estimada_llegada! : null, available: true as const, plate: input.plate.trim().toUpperCase(), driverName: input.driverName.trim(), documentId: "pending", status: "WAITING" as const, invoiceNumber: null, trailerPlate: null, destination: null, dispatchedAt: null, completedAt: null, createdAt: new Date().toISOString() };
      state.availabilityCheckIns.push(row);
      return row;
    });
    try {
      const document = await this.documents.create(
        { id, name: input.driverName, email: `public-${id}@local`, role: "SUPERVISOR", permisos: ["documentos:crear"] },
        photo,
        { entityType: "AVAILABILITY", entityId: id, category: "Foto de reporte de disponibilidad" },
      );
      await this.store.repository.mutate((state) => {
        const row = state.availabilityCheckIns?.find((item) => item.id === id);
        if (!row) throw new Error("No se encontró el check-in recién guardado.");
        row.documentId = document.id;
      });
    } catch (error) {
      await this.store.repository.mutate((state) => { state.availabilityCheckIns = (state.availabilityCheckIns ?? []).filter((row) => row.id !== id); });
      throw error;
    }
    return { id: provisional.id, turnNumber: provisional.queuePosition, plate: provisional.plate, loadingWhenDisplay: input.loadingWhen === "TODAY" ? "Hoy" : "Mañana", loadingDate: provisional.loadingDate, driverName: provisional.driverName };
  }
}
