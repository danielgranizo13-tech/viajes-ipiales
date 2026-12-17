import { Inject, Injectable } from "@nestjs/common";
import { StoreService } from "../../database/store.service";
import { isActiveTrip, type AppState, type User } from "../../domain/types";
import { requirePermission } from "../../common/permissions/permissions.service";
export interface OperationalAlert {
  id: string;
  type:
    | "ATRASO"
    | "SIN_ACTUALIZACION"
    | "BLOQUEO"
    | "DOCUMENTO_VENCIDO"
    | "DOCUMENTO_POR_VENCER";
  severity: "alta" | "media";
  title: string;
  detail: string;
  entityType: "TRIP" | "DOCUMENT";
  entityId: string;
  at: string;
}
export function buildAlerts(
  state: AppState,
  now = Date.now(),
): OperationalAlert[] {
  const alerts: OperationalAlert[] = [];
  for (const trip of state.trips.filter(isActiveTrip)) {
    const plate =
      state.vehicles.find((v) => v.id === trip.vehicleId)?.plate || trip.code;
    if (trip.blocked)
      alerts.push({
        id: `blocked:${trip.id}`,
        type: "BLOQUEO",
        severity: "alta",
        title: `${plate}: bloqueo activo`,
        detail: "Resolver el incidente antes de continuar el viaje.",
        entityType: "TRIP",
        entityId: trip.id,
        at: trip.events.at(-1)?.at || trip.departureAt,
      });
    if (trip.estimatedAvailableAt && Date.parse(trip.estimatedAvailableAt) < now)
      alerts.push({
        id: `late:${trip.id}`,
        type: "ATRASO",
        severity: "alta",
        title: `${plate}: estimación vencida`,
        detail:
          "No hay confirmación de disponibilidad. Revisa el retorno y ajusta la estimación si corresponde.",
        entityType: "TRIP",
        entityId: trip.id,
        at: trip.estimatedAvailableAt,
      });
    const last = trip.events.at(-1)?.at || trip.departureAt;
    if (trip.stage !== "PROGRAMADO" && now - Date.parse(last) > 24 * 3600000)
      alerts.push({
        id: `stale:${trip.id}`,
        type: "SIN_ACTUALIZACION",
        severity: "media",
        title: `${plate}: sin novedades por más de 24 horas`,
        detail:
          "Registra una novedad o confirma la etapa actual con el equipo operativo.",
        entityType: "TRIP",
        entityId: trip.id,
        at: last,
      });
  }
  for (const document of state.documents.filter(
    (d) => d.active && d.expiresAt,
  )) {
    const time = Date.parse(document.expiresAt!);
    if (time > now + 30 * 86400000) continue;
    const expired = time < now;
    alerts.push({
      id: `document:${document.id}`,
      type: expired ? "DOCUMENTO_VENCIDO" : "DOCUMENTO_POR_VENCER",
      severity: expired ? "alta" : "media",
      title: `${document.category}: ${expired ? "vencido" : "vence en los próximos 30 días"}`,
      detail: document.originalName,
      entityType: "DOCUMENT",
      entityId: document.id,
      at: document.expiresAt!,
    });
  }
  return alerts.sort(
    (a, b) =>
      Number(b.severity === "alta") - Number(a.severity === "alta") ||
      a.at.localeCompare(b.at),
  );
}
@Injectable()
export class AlertasService {
  constructor(@Inject(StoreService) private readonly store: StoreService) {}
  async list(user: User) {
    requirePermission(user, "alertas:leer");
    const alerts = buildAlerts(await this.store.repository.read());
    return {
      generatedAt: new Date().toISOString(),
      thresholds: { staleHours: 24, documentDays: 30 },
      total: alerts.length,
      alerts,
    };
  }
}
