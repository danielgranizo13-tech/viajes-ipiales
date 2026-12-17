import type { AppState } from "../domain/types";

/** Catalogs are deactivated and operational history is retained. */
export function assertHistoryPreserved(
  previous: AppState,
  next: AppState,
): void {
  const collections = [
    "users",
    "vehicles",
    "drivers",
    "routes",
    "trips",
    "turnRequests",
    "audit",
    "companies",
    "trailers",
    "importBatches",
    "importRecords",
    "documents",
    "authSessions",
    "authChallenges",
    "tripDrafts",
    "routeTariffs",
    "routeRequirements",
    "operationDetails",
    "routeWorkbookRows",
    "importAliases",
  ] as const;
  for (const collection of collections) {
    const ids = new Set(next[collection].map((item) => item.id));
    if (previous[collection].some((item) => !ids.has(item.id))) {
      throw new Error(
        `No se permite eliminar registros de ${collection}; conserva el historial y desactiva el registro cuando corresponda.`,
      );
    }
  }
  const roles = new Set(next.rolePermissions.map((config) => config.role));
  const securityUsers = new Set(
    next.userSecurity.map((config) => config.userId),
  );
  if (previous.userSecurity.some((config) => !securityUsers.has(config.userId)))
    throw new Error(
      "La configuración de seguridad se desactiva sin eliminar su registro.",
    );
  if (previous.rolePermissions.some((config) => !roles.has(config.role))) {
    throw new Error("No se permite eliminar la configuración de un rol.");
  }
  const audit = new Map(next.audit.map((entry) => [entry.id, entry]));
  for (const entry of previous.audit) {
    if (JSON.stringify(entry) !== JSON.stringify(audit.get(entry.id))) {
      throw new Error("La auditoría existente es inmutable.");
    }
  }
  const trips = new Map(next.trips.map((trip) => [trip.id, trip]));
  for (const trip of previous.trips) {
    const events = new Map(
      trips.get(trip.id)!.events.map((event) => [event.id, event]),
    );
    for (const event of trip.events) {
      if (JSON.stringify(event) !== JSON.stringify(events.get(event.id))) {
        throw new Error(
          "Los eventos registrados de un viaje son inmutables; añade un nuevo evento para documentar cambios.",
        );
      }
    }
  }
}
