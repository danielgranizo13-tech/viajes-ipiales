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
import { User } from "../../../domain/types";
import { requirePermission } from "../../../common/permissions/permissions.service";
import { audit } from "../../auditoria/auditoria.service";
import { routeSchema, updateRouteSchema } from "./dto/create-ruta.dto";
import { ensureCatalogIdle } from "../catalog.helpers";
import { companyKey } from "../../../domain/state-migration";
@Injectable()
export class RutasService {
  constructor(@Inject(StoreService) private readonly store: StoreService) {}
  async list(user: User) {
    requirePermission(user, "rutas:leer");
    return (await this.store.repository.read()).routes;
  }
  async createRoute(user: User, input: z.infer<typeof routeSchema>) {
    requirePermission(user, "rutas:crear");
    return this.store.repository.mutate((state) => {
      if (
        state.routes.some(
          (route) => companyKey(route.name) === companyKey(input.name),
        )
      )
        throw new ConflictException("Ya existe una ruta con este nombre.");
      const route = { ...input, id: randomUUID(), active: true };
      state.routes.push(route);
      audit(state, user, "RUTA_CREADA", route.name);
      return route;
    });
  }
  async update(
    user: User,
    id: string,
    input: z.infer<typeof updateRouteSchema>,
  ) {
    requirePermission(user, "rutas:editar");
    return this.store.repository.mutate((state) => {
      const route = state.routes.find((item) => item.id === id);
      if (!route) throw new NotFoundException("La ruta no existe.");
      ensureCatalogIdle(state, "routeId", id);
      const next = { ...route, ...input };
      if (next.yellowHours > next.cycleDays * 24)
        throw new BadRequestException(
          "La anticipación del semáforo amarillo no debe superar el ciclo de la ruta.",
        );
      if (
        state.routes.some(
          (item) =>
            item.id !== id && companyKey(item.name) === companyKey(next.name),
        )
      )
        throw new ConflictException("Ya existe una ruta con este nombre.");
      const before = JSON.stringify(route);
      Object.assign(route, next);
      audit(
        state,
        user,
        "RUTA_EDITADA",
        id + ": " + before + " → " + JSON.stringify(route),
      );
      return route;
    });
  }
}
