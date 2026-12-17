import { Availability, Route, Trip, Vehicle } from "../../domain/types";
export function semaforo(
  vehicle: Vehicle,
  trip?: Trip,
  route?: Route,
  now = new Date(),
): Availability {
  const output = (
    color: Availability["color"],
    label: string,
    reason: string,
    hours: number | null = null,
  ): Availability => ({
    color,
    label,
    reason,
    estimatedAvailableAt: route ? trip?.estimatedAvailableAt ?? null : null,
    remainingHours: hours,
  });
  if (vehicle.active === false)
    return output("gris", "Inactivo", "El vehículo está desactivado.");
  if (vehicle.blocked || trip?.blocked)
    return output(
      "rojo",
      "Bloqueado",
      "Existe un bloqueo activo que requiere revisión.",
    );
  if (!trip) return output("verde", "Disponible", "Vehículo sin viaje activo.");
  if (trip.historical || trip.stage === "HISTORICO")
    return output(
      "gris",
      "Por confirmar",
      "El registro histórico no confirma la disponibilidad actual.",
    );
  if (trip.stage === "CANCELADO")
    return output(
      "verde",
      "Disponible",
      "La reserva fue cancelada; no hay viaje activo.",
    );
  if (trip.stage === "DISPONIBLE") {
    if (!trip.events.some((e) => e.stage === "DISPONIBLE"))
      return output(
        "gris",
        "Por confirmar",
        "Falta la confirmación de disponibilidad.",
      );
    return output(
      "verde",
      "Disponible",
      "Regreso y fin de descanso confirmados.",
    );
  }
  const time = trip.estimatedAvailableAt ? Date.parse(trip.estimatedAvailableAt) : NaN;
  if (
    !Number.isFinite(time) ||
    !route ||
    !Number.isFinite(route.yellowHours) ||
    route.yellowHours <= 0
  )
    return output(
      "gris",
      "Sin información",
      "No hay una fecha o configuración válida.",
    );
  const hours = (time - now.getTime()) / 3600000;
  if (hours <= 0)
    return output(
      "rojo",
      "Atrasado",
      "La fecha estimada venció sin confirmación de disponibilidad.",
      hours,
    );
  if (trip.stage === "PROGRAMADO")
    return output(
      "rojo",
      "Reservado",
      "Vehículo reservado para un viaje programado.",
      hours,
    );
  if (hours <= route.yellowHours)
    return output(
      "amarillo",
      "Próximo a liberarse",
      "Disponibilidad estimada dentro de la ventana configurada.",
      hours,
    );
  return output("rojo", "En operación", "El viaje sigue activo.", hours);
}
