import { ConflictException, Inject, Injectable } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { StoreService } from "../../database/store.service";
import { User, isActiveTrip } from "../../domain/types";

import { requirePermission } from "../../common/permissions/permissions.service";
import { findTrip, projectTrip } from "../viajes/viajes.helpers";
import { audit } from "../auditoria/auditoria.service";

import { incidentSchema } from "./dto/update-incidente.dto";
@Injectable()
export class IncidentesService {
  constructor(@Inject(StoreService) private readonly store: StoreService) {}
  async incident(
    user: User,
    id: string,
    input: z.infer<typeof incidentSchema>,
  ) {
    requirePermission(user, "viajes:incidentes");
    return this.store.repository.mutate((state) => {
      const trip = findTrip(state, id);
      if (!isActiveTrip(trip))
        throw new ConflictException(
          "No puedes cambiar incidentes de un viaje finalizado.",
        );
      trip.blocked = input.blocked;
      state.vehicles.find((v) => v.id === trip.vehicleId)!.blocked =
        input.blocked;
      trip.events.push({
        id: randomUUID(),
        stage: trip.stage,
        at: new Date().toISOString(),
        note: `${input.blocked ? "Incidente y bloqueo" : "Bloqueo resuelto"}: ${input.note}`,
        userName: user.name,
      });
      audit(
        state,
        user,
        "VIAJE_INCIDENTE",
        `${trip.code}: ${input.blocked ? "bloqueado" : "habilitado"}. ${input.note}`,
      );
      return projectTrip(trip, user);
    });
  }
}
