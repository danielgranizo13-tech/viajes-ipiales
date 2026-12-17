import { NotFoundException } from "@nestjs/common";
import { AppState, Trip, User } from "../../domain/types";
export function findTrip(state: AppState, id: string) {
  const trip = state.trips.find((t) => t.id === id);
  if (!trip) throw new NotFoundException("El viaje no existe.");
  return trip;
}
export function projectTrip(trip: Trip, _user?: User) {
  const { accounting, withoutAccounting, ...operational } = trip;
  return operational;
}
