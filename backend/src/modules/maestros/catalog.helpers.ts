import { BadRequestException, ConflictException } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { requirePermission } from "../../common/permissions/permissions.service";
import { companyKey } from "../../domain/state-migration";
import { AppState, Company, isActiveTrip, User } from "../../domain/types";
import { audit } from "../auditoria/auditoria.service";

export const normalizePlate = (plate: string) =>
  plate.replace(/[\s-]/g, "").toUpperCase();
export const validPhone = (phone: string) =>
  /^[+\d\s().-]{5,30}$/.test(phone) && phone.replace(/\D/g, "").length >= 5;
export function ensureCatalogIdle(
  state: AppState,
  kind: "vehicleId" | "driverId" | "routeId" | "trailerId" | "companyId",
  id: string,
) {
  if (state.trips.some((trip) => isActiveTrip(trip) && trip[kind] === id)) {
    throw new ConflictException(
      "El registro participa en un viaje activo o reservado; completa o reasigna el viaje antes de editarlo.",
    );
  }
}
export function requireActiveCompany(
  state: AppState,
  id?: string | null,
): Company {
  const company = state.companies.find((item) => item.id === id);
  if (!company?.active)
    throw new BadRequestException(
      "Selecciona una empresa activa antes de habilitar o asignar el recurso.",
    );
  return company;
}
export function resolveCompany(
  state: AppState,
  user: User,
  input: { companyId?: string | null; company?: string },
  existing?: { companyId?: string | null; company: string },
): Company {
  if (input.companyId) {
    const company = state.companies.find((item) => item.id === input.companyId);
    if (!company)
      throw new BadRequestException("La empresa seleccionada no existe.");
    return company;
  }
  if (input.company === undefined && existing?.companyId) {
    const company = state.companies.find(
      (item) => item.id === existing.companyId,
    );
    if (company) return company;
  }
  const name = input.company?.trim() || existing?.company;
  if (!name) throw new BadRequestException("Selecciona una empresa.");
  let company = state.companies.find(
    (item) => companyKey(item.name) === companyKey(name),
  );
  if (!company) {
    requirePermission(user, "empresas:crear");
    company = { id: randomUUID(), name, ruc: null, active: true };
    state.companies.push(company);
    audit(state, user, "EMPRESA_CREADA", `${company.id}: ${company.name}`);
  }
  return company;
}
