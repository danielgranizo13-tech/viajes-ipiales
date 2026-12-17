import { createHash } from "node:crypto";
import { permisosPorRol, ROLES } from "@transporte/shared";
import type { AppState, Company } from "./types";

export const companyKey = (name: string) =>
  name.trim().replace(/\s+/g, " ").toLowerCase();
export function legacyCompanyId(name: string): string {
  const hex = createHash("md5").update(companyKey(name), "utf8").digest("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20)}`;
}

/** Upgrade v1 without losing operational history; also fills optional legacy fields. */
export function normalizeState(
  input: unknown,
  now = new Date().toISOString(),
): AppState {
  if (!input || typeof input !== "object")
    throw new Error("El almacén no contiene un objeto válido.");
  const raw = input as Record<string, unknown>;
  if (raw.schemaVersion !== 1 && raw.schemaVersion !== 2)
    throw new Error("Versión de datos no compatible.");
  for (const field of [
    "users",
    "vehicles",
    "drivers",
    "routes",
    "trips",
    "audit",
  ]) {
    if (!Array.isArray(raw[field]))
      throw new Error(`La colección ${field} no es válida.`);
  }
  const additions = [
    "companies",
    "trailers",
    "rolePermissions",
    "importBatches",
    "importRecords",
    "documents",
    "invoices",
    "payments",
    "expenses",
    "authSessions",
    "authChallenges",
    "userSecurity",
    "tripDrafts",
    "routeTariffs",
    "routeRequirements",
    "operationDetails",
    "routeWorkbookRows",
    "importAliases",
    "turnRequests",
  ] as const;
  for (const field of additions) {
    if (raw[field] !== undefined && !Array.isArray(raw[field]))
      throw new Error(`La colección ${field} no es válida.`);
  }
  const state = structuredClone(raw) as unknown as AppState;
  state.schemaVersion = 2;
  for (const field of additions)
    (state as unknown as Record<string, unknown>)[field] ??= [];
  for (const user of state.users) user.lastLoginAt ??= null;
  for (const company of state.companies) {
    company.active ??= true;
    company.ruc ??= null;
  }
  const byId = new Map(state.companies.map((company) => [company.id, company]));
  const byName = new Map(
    state.companies.map((company) => [companyKey(company.name), company]),
  );
  for (const resource of [...state.vehicles, ...state.drivers]) {
    resource.active ??= true;
    if (resource.companyId) {
      if (!byId.has(resource.companyId))
        throw new Error(`La empresa asociada a ${resource.id} no existe.`);
      continue;
    }
    const key = companyKey(resource.company);
    if (!key) {
      resource.companyId = null;
      continue;
    }
    let company = byName.get(key);
    if (!company) {
      company = {
        id: legacyCompanyId(resource.company),
        name: resource.company.trim().replace(/\s+/g, " "),
        ruc: null,
        active: true,
      } satisfies Company;
      state.companies.push(company);
      byName.set(key, company);
      byId.set(company.id, company);
    }
    resource.companyId = company.id;
  }
  for (const route of state.routes) route.active ??= true;
  for (const trailer of state.trailers) {
    trailer.active ??= true;
    trailer.companyId ??= null;
  }
  for (const trip of state.trips) {
    trip.companyId ??=
      state.vehicles.find((vehicle) => vehicle.id === trip.vehicleId)
        ?.companyId ?? null;
    trip.accounting.currency ??= "USD";
    trip.trailerId ??= null;
    trip.cancellationReason ??= null;
    trip.cancelledAt ??= null;
    trip.historical ??= trip.stage === "HISTORICO";
    trip.sourceReference ??= null;
  }
  for (const detail of state.operationDetails) detail.reportFields ??= {};
  for (const role of ROLES) {
    if (!state.rolePermissions.some((config) => config.role === role)) {
      state.rolePermissions.push({
        role,
        permisos: [...permisosPorRol[role]],
        updatedAt: now,
        updatedBy: null,
      });
    }
  }
  const admin = state.rolePermissions.find((config) => config.role === "ADMIN");
  if (admin?.updatedBy === null) {
    for (const permission of ["informes_ruta:leer", "informes_ruta:editar", "informes_ruta:exportar"] as const)
      if (!admin.permisos.includes(permission)) admin.permisos.push(permission);
  }
  // Upgrade only the untouched former supervisor default; preserve every admin override.
  const supervisor = state.rolePermissions.find(
    (config) => config.role === "SUPERVISOR",
  );
  const formerDefault = permisosPorRol.SUPERVISOR.filter(
    (permission) =>
      permission !== "empresas:leer" && permission !== "arrastres:leer",
  );
  if (
    supervisor?.updatedBy === null &&
    JSON.stringify([...supervisor.permisos].sort()) ===
      JSON.stringify([...formerDefault].sort())
  ) {
    supervisor.permisos = [...permisosPorRol.SUPERVISOR];
    supervisor.updatedAt = now;
  }
  state.availabilityCheckIns ??= [];
  for (const checkIn of state.availabilityCheckIns) {
    checkIn.loadingDate ??= null;
    checkIn.enPlanta ??= null;
    checkIn.horaEstimadaLlegada ??= null;
    checkIn.status ??= "WAITING";
    checkIn.queuePosition ??= checkIn.status === "WAITING" ? checkIn.sequence : null;
    checkIn.assignedTurnNumber ??= checkIn.status === "WAITING" ? null : checkIn.sequence;
    checkIn.invoiceNumber ??= null;
    checkIn.trailerPlate ??= null;
    checkIn.destination ??= null;
    checkIn.dispatchedAt ??= null;
    checkIn.completedAt ??= null;
  }
  return state;
}
