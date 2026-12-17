import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { StoreService } from "../../../database/store.service";
import { User, Trailer } from "../../../domain/types";
import { requirePermission } from "../../../common/permissions/permissions.service";
import { audit } from "../../auditoria/auditoria.service";
import {
  ensureCatalogIdle,
  normalizePlate,
  requireActiveCompany,
} from "../catalog.helpers";
import { trailerSchema, updateTrailerSchema } from "./arrastres.dto";
@Injectable()
export class ArrastresService {
  constructor(@Inject(StoreService) private readonly store: StoreService) {}
  async list(user: User) {
    requirePermission(user, "arrastres:leer");
    return (await this.store.repository.read()).trailers;
  }
  async create(user: User, input: z.infer<typeof trailerSchema>) {
    requirePermission(user, "arrastres:crear");
    return this.store.repository.mutate((state) => {
      if (
        state.trailers.some(
          (item) => normalizePlate(item.plate) === normalizePlate(input.plate),
        )
      )
        throw new ConflictException("Ya existe un arrastre con esta placa.");
      if (!state.companies.some((company) => company.id === input.companyId))
        throw new BadRequestException("La empresa no existe.");
      const trailer: Trailer = {
        ...input,
        capacity: input.capacity ?? 0,
        id: randomUUID(),
        active: input.active ?? true,
      };
      if (trailer.active) requireActiveCompany(state, trailer.companyId);
      state.trailers.push(trailer);
      audit(state, user, "ARRASTRE_CREADO", trailer.id + ": " + trailer.plate);
      return trailer;
    });
  }
  async update(
    user: User,
    id: string,
    input: z.infer<typeof updateTrailerSchema>,
  ) {
    requirePermission(user, "arrastres:editar");
    return this.store.repository.mutate((state) => {
      const trailer = state.trailers.find((item) => item.id === id);
      if (!trailer) throw new NotFoundException("El arrastre no existe.");
      ensureCatalogIdle(state, "trailerId", id);
      const next = { ...trailer, ...input };
      if (!state.companies.some((company) => company.id === next.companyId))
        throw new BadRequestException("La empresa no existe.");
      if (
        state.trailers.some(
          (item) =>
            item.id !== id &&
            normalizePlate(item.plate) === normalizePlate(next.plate),
        )
      )
        throw new ConflictException("Ya existe un arrastre con esta placa.");
      if (next.active) requireActiveCompany(state, next.companyId);
      const before = JSON.stringify(trailer);
      Object.assign(trailer, next);
      audit(
        state,
        user,
        "ARRASTRE_EDITADO",
        id + ": " + before + " → " + JSON.stringify(trailer),
      );
      return trailer;
    });
  }
}
