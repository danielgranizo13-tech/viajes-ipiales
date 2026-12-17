import { Inject, Injectable } from "@nestjs/common";

import { StoreService } from "../../database/store.service";
import { AppState, User, isActiveTrip } from "../../domain/types";
import { requirePermission } from "../../common/permissions/permissions.service";

import { semaforo } from "./semaforo.rules";
export function calculateAvailability(state: AppState) {
  return state.vehicles.map((vehicle) => {
    const companyInactive =
      vehicle.companyId &&
      state.companies.some(
        (company) => company.id === vehicle.companyId && !company.active,
      );
    const trips = state.trips
      .filter((t) => t.vehicleId === vehicle.id)
      .sort((a, b) => Date.parse(b.departureAt) - Date.parse(a.departureAt));
    const trip =
      trips.find(isActiveTrip) ||
      trips.find((t) => t.stage !== "CANCELADO") ||
      trips[0];
    return {
      vehicle,
      tripId: trip?.id ?? null,
      ...semaforo(
        companyInactive ? { ...vehicle, active: false } : vehicle,
        trip,
        state.routes.find((r) => r.id === trip?.routeId),
      ),
      ...(companyInactive
        ? {
            label: "Empresa inactiva",
            reason:
              "La empresa está desactivada; el vehículo no puede asignarse a nuevos viajes.",
          }
        : {}),
    };
  });
}
@Injectable()
export class DisponibilidadService {
  constructor(@Inject(StoreService) private readonly store: StoreService) {}
  async availability(user: User) {
    requirePermission(user, "disponibilidad:leer");
    return calculateAvailability(await this.store.repository.read());
  }
  async agenda(user: User, horizonDays = 30) {
    requirePermission(user, "disponibilidad:leer");
    const state = await this.store.repository.read();
    const now = Date.now();
    const until = now + horizonDays * 86400000;
    return { generatedAt: new Date(now).toISOString(), horizonDays, vehicles: calculateAvailability(state).map((row) => {
      const estimate = row.estimatedAvailableAt ? Date.parse(row.estimatedAvailableAt) : NaN;
      const trip = state.trips.find((item) => item.id === row.tripId);
      const draftCount = state.tripDrafts.filter((item) => item.status === "DRAFT" && item.vehicleId === row.vehicle.id).length;
      const confidence = row.color === "verde" ? "CONFIRMED" : trip && isActiveTrip(trip) && Number.isFinite(estimate) ? "ESTIMATED" : "UNKNOWN";
      return { vehicleId: row.vehicle.id, plate: row.vehicle.plate, companyId: row.vehicle.companyId || null,
        tripId: row.tripId, stage: trip?.stage || null, color: row.color, label: row.label, reason: row.reason,
        estimatedAvailableAt: confidence === "ESTIMATED" ? row.estimatedAvailableAt : null,
        daysUntilEstimate: confidence === "ESTIMATED" ? Math.ceil((estimate - now) / 86400000) : null,
        withinHorizon: confidence === "ESTIMATED" && estimate <= until,
        confidence, draftCount };
    }) };
  }
}
