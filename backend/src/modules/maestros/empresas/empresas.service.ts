import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { StoreService } from "../../../database/store.service";
import { User, Company, isActiveTrip } from "../../../domain/types";
import { requirePermission } from "../../../common/permissions/permissions.service";
import { companyKey } from "../../../domain/state-migration";
import { audit } from "../../auditoria/auditoria.service";
import { companySchema, updateCompanySchema } from "./empresas.dto";
@Injectable()
export class EmpresasService {
  constructor(@Inject(StoreService) private readonly store: StoreService) {}
  async list(user: User) {
    requirePermission(user, "empresas:leer");
    return (await this.store.repository.read()).companies;
  }
  async create(user: User, input: z.infer<typeof companySchema>) {
    requirePermission(user, "empresas:crear");
    return this.store.repository.mutate((state) => {
      if (
        state.companies.some(
          (company) => companyKey(company.name) === companyKey(input.name),
        )
      )
        throw new ConflictException("Ya existe una empresa con este nombre.");
      if (
        input.ruc &&
        state.companies.some((company) => company.ruc === input.ruc)
      )
        throw new ConflictException("Ya existe una empresa con este RUC.");
      const company: Company = {
        ...input,
        id: randomUUID(),
        ruc: input.ruc || null,
        active: input.active ?? true,
      };
      state.companies.push(company);
      audit(state, user, "EMPRESA_CREADA", company.id + ": " + company.name);
      return company;
    });
  }
  async update(
    user: User,
    id: string,
    input: z.infer<typeof updateCompanySchema>,
  ) {
    requirePermission(user, "empresas:editar");
    return this.store.repository.mutate((state) => {
      const company = state.companies.find((item) => item.id === id);
      if (!company) throw new NotFoundException("La empresa no existe.");
      if (
        state.trips.some(
          (trip) =>
            isActiveTrip(trip) &&
            (trip.companyId === id ||
              state.vehicles.some(
                (v) => v.id === trip.vehicleId && v.companyId === id,
              ) ||
              state.drivers.some(
                (d) => d.id === trip.driverId && d.companyId === id,
              ) ||
              state.trailers.some(
                (t) => t.id === trip.trailerId && t.companyId === id,
              )),
        )
      )
        throw new ConflictException(
          "La empresa tiene recursos en viajes activos o reservados; completa o reasigna esos viajes antes de editarla.",
        );
      const next = {
        ...company,
        ...input,
        ruc: input.ruc === undefined ? company.ruc : input.ruc || null,
      };
      if (
        state.companies.some(
          (item) =>
            item.id !== id && companyKey(item.name) === companyKey(next.name),
        )
      )
        throw new ConflictException("Ya existe una empresa con este nombre.");
      if (
        next.ruc &&
        state.companies.some((item) => item.id !== id && item.ruc === next.ruc)
      )
        throw new ConflictException("Ya existe una empresa con este RUC.");
      const before = JSON.stringify(company);
      Object.assign(company, next);
      for (const resource of [...state.vehicles, ...state.drivers])
        if (resource.companyId === id) resource.company = company.name;
      audit(
        state,
        user,
        "EMPRESA_EDITADA",
        id + ": " + before + " → " + JSON.stringify(company),
      );
      return company;
    });
  }
}
