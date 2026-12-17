import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
} from "@nestjs/common";

import { z } from "zod";
import { StoreService } from "../../database/store.service";
import { User } from "../../domain/types";

import { requirePermission } from "../../common/permissions/permissions.service";

import { audit } from "../auditoria/auditoria.service";

import { accountingSchema } from "./dto/update-contabilidad.dto";
import { accountingTrip, financialState, findAccountingTrip } from "./contabilidad.projection";
import { financialReadiness } from "../maestros/rutas/route-planning.service";

@Injectable()
export class ContabilidadService {
  constructor(@Inject(StoreService) private readonly store: StoreService) {}
  async list(user: User) {
    requirePermission(user, "contabilidad:leer");
    const state = await this.store.repository.read();
    return financialState(state).trips.map((trip) => accountingTrip(state, trip));
  }
  async accounting(
    user: User,
    id: string,
    input: z.infer<typeof accountingSchema>,
  ) {
    requirePermission(user, "contabilidad:editar");
    if (input.closed) requirePermission(user, "contabilidad:cerrar");
    return this.store.repository.mutate((state) => {
      const trip = findAccountingTrip(state, id);
      if (trip.stage === "CANCELADO")
        throw new ConflictException(
          "No puedes modificar la contabilidad de un viaje cancelado.",
        );
      const hasLedger =
        state.invoices.some((entry) => entry.tripId === id) ||
        state.payments.some((entry) => entry.tripId === id) ||
        state.expenses.some((entry) => entry.tripId === id);
      if (
        hasLedger &&
        ["freight", "cost", "fuel", "invoice", "paid", "currency"].some(
          (field) => Object.prototype.hasOwnProperty.call(input, field),
        )
      ) {
        throw new ConflictException(
          "Este viaje tiene detalle contable. Actualiza sus facturas, pagos o gastos para recalcular el resumen.",
        );
      }
      if (trip.accounting.closed)
        throw new ConflictException(
          "La contabilidad está cerrada. Un administrador debe reabrirla con un motivo.",
        );
      const merged = { ...trip.accounting, ...input };
      if (input.closed) {
        const readiness = financialReadiness(state, trip);
        if (!readiness.canClose)
          throw new ConflictException("Faltan documentos obligatorios para cerrar: " + readiness.missingDocuments.map((item) => `${item.entityType}: ${item.category}`).join(", "));
      }
      if (
        (merged.closed || merged.paid) &&
        (!merged.invoice || merged.freight <= 0)
      )
        throw new BadRequestException(
          "Para cerrar o marcar pagado se requiere número de factura y flete mayor a cero.",
        );
      if (merged.advance > merged.cost + merged.fuel)
        throw new BadRequestException(
          "El anticipo no puede superar el costo del transporte más combustible.",
        );
      const before = { ...trip.accounting };
      trip.accounting = merged;
      audit(
        state,
        user,
        merged.closed ? "CONTABILIDAD_CERRADA" : "CONTABILIDAD_ACTUALIZADA",
        `${trip.code}: ${JSON.stringify({ antes: before, despues: merged })}`,
      );
      return accountingTrip(state, trip);
    });
  }
  async reopenAccounting(user: User, id: string, note: string) {
    requirePermission(user, "contabilidad:reabrir");
    return this.store.repository.mutate((state) => {
      const trip = findAccountingTrip(state, id);
      if (!trip.accounting.closed)
        throw new ConflictException("La contabilidad ya está abierta.");
      trip.accounting.closed = false;
      audit(state, user, "CONTABILIDAD_REABIERTA", `${trip.code}: ${note}`);
      return accountingTrip(state, trip);
    });
  }
}
