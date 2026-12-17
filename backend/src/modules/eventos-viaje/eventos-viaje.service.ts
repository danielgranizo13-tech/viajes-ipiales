import { ConflictException, Inject, Injectable } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { StoreService } from "../../database/store.service";
import { User, OPERATIONAL_STAGES, isActiveTrip } from "../../domain/types";

import { requirePermission } from "../../common/permissions/permissions.service";
import { findTrip, projectTrip } from "../viajes/viajes.helpers";
import { audit } from "../auditoria/auditoria.service";

import { eventSchema } from "./dto/create-evento.dto";
@Injectable()
export class EventosViajeService {
  constructor(@Inject(StoreService) private readonly store: StoreService) {}
  async addEvent(user: User, id: string, input: z.infer<typeof eventSchema>) {
    requirePermission(user, "viajes:eventos");
    return this.store.repository.mutate((state) => {
      const trip = findTrip(state, id);
      if (!isActiveTrip(trip))
        throw new ConflictException("El viaje ya finalizó o es histórico.");
      const vehicle = state.vehicles.find((v) => v.id === trip.vehicleId)!;
      if (trip.blocked || vehicle.blocked)
        throw new ConflictException(
          "Resuelve el bloqueo antes de avanzar el viaje.",
        );
      const current = OPERATIONAL_STAGES.findIndex(
        (stage) => stage === trip.stage,
      );
      const next = OPERATIONAL_STAGES[current + 1];
      if (!next || input.stage !== next)
        throw new ConflictException(
          next
            ? `La siguiente etapa permitida es ${next}.`
            : "El viaje ya finalizó.",
        );
      const now = new Date();
      trip.stage = input.stage;
      if (input.stage === "EN_RUTA") trip.departureAt = now.toISOString();
      const route = state.routes.find((r) => r.id === trip.routeId);
      // A registered route supplies a cycle forecast; a free-text route does not.
      if (input.stage === "CARGANDO" && route)
        trip.estimatedAvailableAt = new Date(
          now.getTime() + route.cycleDays * 86400000,
        ).toISOString();
      if (input.stage === "DISPONIBLE")
        trip.estimatedAvailableAt = now.toISOString();
      trip.events.push({
        id: randomUUID(),
        stage: input.stage,
        at: now.toISOString(),
        note: input.note,
        userName: user.name,
      });
      audit(
        state,
        user,
        "VIAJE_ETAPA",
        `${trip.code}: ${input.stage}. ${input.note}`,
      );
      return projectTrip(trip, user);
    });
  }
}
