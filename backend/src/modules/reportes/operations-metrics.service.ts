import { Inject, Injectable } from "@nestjs/common";
import { StoreService } from "../../database/store.service";
import type { AppState, User } from "../../domain/types";
import { isActiveTrip } from "../../domain/types";
import { requirePermission } from "../../common/permissions/permissions.service";

function metrics(state: AppState) {
  const now = Date.now();
  const byRoute = state.routes.map((route) => {
    const trips = state.trips.filter((trip) => trip.routeId === route.id && !trip.historical && trip.stage !== "CANCELADO");
    const durations = trips.map((trip) => {
      const start = trip.events.filter((event) => event.stage === "CARGANDO" || event.stage === "EN_RUTA").sort((a, b) => Date.parse(a.at) - Date.parse(b.at))[0];
      const end = trip.events.filter((event) => event.stage === "DISPONIBLE").sort((a, b) => Date.parse(a.at) - Date.parse(b.at))[0];
      return start && end && Date.parse(end.at) > Date.parse(start.at) ? (Date.parse(end.at) - Date.parse(start.at)) / 86400000 : null;
    }).filter((days): days is number => days !== null);
    const active = trips.filter(isActiveTrip);
    return { routeId: route.id, routeName: route.name, country: route.country, plannedCycleDays: route.cycleDays,
      totalTrips: trips.length, activeTrips: active.length, completedWithEvents: durations.length,
      averageActualDays: durations.length ? Math.round(durations.reduce((a, b) => a + b, 0) / durations.length * 10) / 10 : null,
      overdueTrips: active.filter((trip) => trip.estimatedAvailableAt && Date.parse(trip.estimatedAvailableAt) < now).length,
      withoutUpdate24h: active.filter((trip) => { const latest = Math.max(0, ...trip.events.map((event) => Date.parse(event.at) || 0)); return now - latest > 86400000; }).length };
  });
  return { generatedAt: new Date(now).toISOString(), basis: "Solo eventos operativos confirmados; se excluyen históricos y cancelados.",
    totals: { trips: byRoute.reduce((n, row) => n + row.totalTrips, 0), active: byRoute.reduce((n, row) => n + row.activeTrips, 0), completedWithEvents: byRoute.reduce((n, row) => n + row.completedWithEvents, 0), overdue: byRoute.reduce((n, row) => n + row.overdueTrips, 0), withoutUpdate24h: byRoute.reduce((n, row) => n + row.withoutUpdate24h, 0) },
    byRoute };
}

@Injectable()
export class OperationsMetricsService {
  constructor(@Inject(StoreService) private readonly store: StoreService) {}
  async operational(user: User) { requirePermission(user, "dashboard:operativo"); return metrics(await this.store.repository.read()); }
  async executive(user: User) {
    requirePermission(user, "dashboard:ejecutivo");
    const value = metrics(await this.store.repository.read());
    return { ...value, byRoute: value.byRoute.map(({ routeId: _routeId, ...row }) => row) };
  }
}
