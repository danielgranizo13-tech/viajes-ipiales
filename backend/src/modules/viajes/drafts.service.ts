import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { StoreService } from "../../database/store.service";
import type { User } from "../../domain/types";
import { requirePermission } from "../../common/permissions/permissions.service";
import { audit } from "../auditoria/auditoria.service";
import { tripSchema } from "./dto/create-viaje.dto";
import { createTripInState } from "./viajes.service";

export const draftSchema = z.object({
  routeId: z.string().uuid().nullable().optional(),
  departureAt: z.string().datetime({ offset: true }).nullable().optional(),
  cargo: z.string().trim().max(500).optional(),
  client: z.string().trim().max(150).optional(),
  vehicleId: z.string().uuid().nullable().optional(),
  driverId: z.string().uuid().nullable().optional(),
  trailerId: z.string().uuid().nullable().optional(),
}).strict();
export const draftCancelSchema = z.object({ motivo: z.string().trim().min(5).max(1000) }).strict();

function validateDraftPair(state: Awaited<ReturnType<StoreService["repository"]["read"]>>, vehicleId?: string | null, driverId?: string | null) {
  if (!vehicleId && !driverId) return;
  if (!vehicleId || !driverId) throw new BadRequestException("Selecciona juntos el vehículo y su conductor fijo.");
  const vehicle = state.vehicles.find((item) => item.id === vehicleId);
  const driver = state.drivers.find((item) => item.id === driverId);
  if (!vehicle || !driver) throw new BadRequestException("El vehículo o conductor seleccionado no existe.");
  if (!vehicle.ownerDriverId) throw new ConflictException("Asigna una pareja fija de conductor a esta placa en el catálogo antes de guardar el borrador.");
  if (vehicle.ownerDriverId !== driver.id) throw new ConflictException("El conductor debe ser la pareja fija registrada para esta placa.");
  if (state.vehicles.some((item) => item.id !== vehicle.id && item.ownerDriverId === driver.id))
    throw new ConflictException("El conductor ya está vinculado a otra placa.");
}

@Injectable()
export class DraftsService {
  constructor(@Inject(StoreService) private readonly store: StoreService) {}
  async list(user: User) {
    requirePermission(user, "viajes:leer");
    return (await this.store.repository.read()).tripDrafts;
  }
  async create(user: User, input: z.infer<typeof draftSchema>) {
    requirePermission(user, "viajes:crear");
    return this.store.repository.mutate((state) => {
      validateDraftPair(state, input.vehicleId, input.driverId);
      const now = new Date().toISOString();
      const draft = {
        id: randomUUID(), routeId: input.routeId ?? null, departureAt: input.departureAt ?? null,
        cargo: input.cargo ?? "", client: input.client ?? "", vehicleId: input.vehicleId ?? null,
        driverId: input.driverId ?? null, trailerId: input.trailerId ?? null,
        status: "DRAFT" as const, tripId: null, createdAt: now, updatedAt: now, createdBy: user.id,
      };
      state.tripDrafts.push(draft);
      audit(state, user, "BORRADOR_CREADO", draft.id);
      return draft;
    });
  }
  async update(user: User, id: string, input: z.infer<typeof draftSchema>) {
    requirePermission(user, "viajes:crear");
    if (!Object.keys(input).length) throw new BadRequestException("Indica al menos un campo para actualizar.");
    return this.store.repository.mutate((state) => {
      const draft = state.tripDrafts.find((item) => item.id === id);
      if (!draft) throw new NotFoundException("No se encontró el borrador.");
      if (draft.status !== "DRAFT") throw new ConflictException("El borrador ya no admite cambios.");
      validateDraftPair(state, input.vehicleId === undefined ? draft.vehicleId : input.vehicleId, input.driverId === undefined ? draft.driverId : input.driverId);
      const before = { ...draft };
      Object.assign(draft, input, { updatedAt: new Date().toISOString() });
      audit(state, user, "BORRADOR_EDITADO", `${id}: ${JSON.stringify({ before, after: draft })}`);
      return draft;
    });
  }
  async cancel(user: User, id: string, motivo: string) {
    requirePermission(user, "viajes:crear");
    return this.store.repository.mutate((state) => {
      const draft = state.tripDrafts.find((item) => item.id === id);
      if (!draft) throw new NotFoundException("No se encontró el borrador.");
      if (draft.status !== "DRAFT") throw new ConflictException("El borrador ya no admite cambios.");
      draft.status = "CANCELLED";
      draft.updatedAt = new Date().toISOString();
      audit(state, user, "BORRADOR_CANCELADO", `${id}: ${motivo}`);
      return draft;
    });
  }
  async dispatch(user: User, id: string) {
    requirePermission(user, "viajes:crear");
    return this.store.repository.mutate((state) => {
      const draft = state.tripDrafts.find((item) => item.id === id);
      if (!draft) throw new NotFoundException("No se encontró el borrador.");
      if (draft.status !== "DRAFT") throw new ConflictException("El borrador ya fue despachado o cancelado.");
      const result = tripSchema.safeParse({
        routeId: draft.routeId, departureAt: draft.departureAt, cargo: draft.cargo,
        client: draft.client, vehicleId: draft.vehicleId, driverId: draft.driverId,
        trailerId: draft.trailerId,
      });
      if (!result.success) throw new BadRequestException("Completa ruta, salida, carga, cliente, vehículo y conductor antes de programar el viaje.");
      const trip = createTripInState(state, user, result.data);
      draft.status = "DISPATCHED";
      draft.tripId = trip.id;
      draft.updatedAt = new Date().toISOString();
      audit(state, user, "BORRADOR_DESPACHADO", `${id}: ${trip.code}`);
      return { draft, trip };
    });
  }
}
