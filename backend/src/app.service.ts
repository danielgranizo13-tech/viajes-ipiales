import { Inject, Injectable } from "@nestjs/common";
import { financialState } from "./modules/contabilidad/contabilidad.projection";
import { can } from "@transporte/shared";
import { StoreService } from "./database/store.service";
import { User, isActiveTrip } from "./domain/types";
import { calculateAvailability } from "./modules/disponibilidad/disponibilidad.service";
import {
  financialTotals,
  reportSummary,
} from "./modules/reportes/reportes.summary";
@Injectable()
export class AppService {
  constructor(@Inject(StoreService) private readonly store: StoreService) {}
  async dashboard(user: User) {
    const state = await this.store.repository.read();
    const financial = financialState(state);
    return {
      views: {
        ...(can(user.permisos, "dashboard:operativo")
          ? { operativo: this.operationalDashboard(state) }
          : {}),
        ...(can(user.permisos, "dashboard:financiero")
          ? {
              financiero: {
                ...financialTotals(financial.trips, financial.payments),
                closedTrips: financial.trips.filter(
                  (trip) => trip.accounting.closed,
                ).length,
              },
            }
          : {}),
        ...(can(user.permisos, "dashboard:ejecutivo")
          ? { ejecutivo: reportSummary(financial) }
          : {}),
      },
      meta: {
        demo: state.audit.some((a) => a.action === "DEMO_INICIALIZADA")
          && !state.audit.some((a) => a.action === "LIMPIEZA_DEMO_OPERATIVA"),
        currency: "USD",
        timeZone: "America/Guayaquil",
      },
    };
  }
  private operationalDashboard(
    state: Awaited<ReturnType<StoreService["repository"]["read"]>>,
  ) {
    const availability = calculateAvailability(state);
    return {
      activeTrips: state.trips.filter(isActiveTrip).length,
      availableVehicles: availability.filter((entry) => entry.color === "verde")
        .length,
      soonAvailableVehicles: availability.filter(
        (entry) => entry.color === "amarillo",
      ).length,
      blockedVehicles: state.vehicles.filter((vehicle) => vehicle.blocked)
        .length,
      overdueTrips: state.trips.filter(
        (trip) =>
          isActiveTrip(trip) &&
          trip.estimatedAvailableAt && Date.parse(trip.estimatedAvailableAt) < Date.now(),
      ).length,
    };
  }
}
