import { NotFoundException } from "@nestjs/common";
import type { AppState, Trip } from "../../domain/types";

export function financialState(state: AppState): AppState {
  return { ...state, trips: state.trips.filter((trip) => !trip.withoutAccounting && Boolean(trip.routeId)) };
}
export function findAccountingTrip(state: AppState, id: string): Trip {
  const trip = state.trips.find((row) => row.id === id && !row.withoutAccounting && Boolean(row.routeId));
  if (!trip) throw new NotFoundException("No se encontró la ficha contable del viaje.");
  return trip;
}

/** Financial records deliberately omit fleet, personnel and operational event data. */
export function accountingTrip(state: AppState, trip: Trip) {
  const route = state.routes.find((entry) => entry.id === trip.routeId);
  return {
    id: trip.id,
    code: trip.code,
    client: trip.client,
    cargo: trip.cargo,
    departureAt: trip.departureAt,
    stage: trip.stage,
    routeName: route?.name ?? "Sin ruta",
    country: route?.country ?? null,
    accounting: {
      ...trip.accounting,
      currency: trip.accounting.currency ?? "USD",
    },
  };
}
