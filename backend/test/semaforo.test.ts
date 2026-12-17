import test from "node:test";
import assert from "node:assert/strict";
import { semaforo } from "../src/modules/disponibilidad/semaforo.rules";
import { Route, Trip, Vehicle } from "../src/domain/types";
import { blankAccounting } from "../src/domain/seed";
const now = new Date("2026-11-16T12:00:00Z");
const vehicle: Vehicle = {
  id: "v",
  plate: "DEMO",
  company: "Demo",
  capacity: 30,
  blocked: false,
};
const route: Route = {
  id: "r",
  name: "Quito → Ipiales",
  origin: "Quito",
  destination: "Ipiales",
  country: "Colombia",
  cycleDays: 9,
  yellowHours: 48,
};
const trip: Trip = {
  id: "t",
  code: "T",
  vehicleId: "v",
  driverId: "d",
  routeId: "r",
  departureAt: "2026-11-10T12:00:00Z",
  estimatedAvailableAt: "2026-11-19T12:00:00Z",
  stage: "EN_RUTA",
  cargo: "demo",
  client: "demo",
  blocked: false,
  events: [],
  accounting: blankAccounting(),
};
test("verde requiere vehículo libre o confirmación explícita", () => {
  assert.equal(semaforo(vehicle, undefined, undefined, now).color, "verde");
  assert.equal(
    semaforo(vehicle, { ...trip, stage: "DISPONIBLE" }, route, now).color,
    "gris",
  );
  assert.equal(
    semaforo(
      vehicle,
      {
        ...trip,
        stage: "DISPONIBLE",
        events: [
          {
            id: "e",
            stage: "DISPONIBLE",
            at: now.toISOString(),
            note: "Descanso completado",
            userName: "Supervisor",
          },
        ],
      },
      route,
      now,
    ).color,
    "verde",
  );
});
test("fecha vencida y límite exacto nunca liberan un vehículo automáticamente", () => {
  for (const estimatedAvailableAt of [
    "2026-11-15T12:00:00Z",
    now.toISOString(),
  ]) {
    const state = semaforo(
      vehicle,
      { ...trip, estimatedAvailableAt },
      route,
      now,
    );
    assert.equal(state.color, "rojo");
    assert.equal(state.label, "Atrasado");
  }
});
test("ventana amarilla incluye límite de 48 horas y excluye reservado", () => {
  const near = { ...trip, estimatedAvailableAt: "2026-11-18T12:00:00Z" };
  assert.equal(semaforo(vehicle, near, route, now).color, "amarillo");
  assert.equal(
    semaforo(vehicle, { ...near, stage: "PROGRAMADO" }, route, now).label,
    "Reservado",
  );
  assert.equal(semaforo(vehicle, trip, route, now).color, "rojo");
});
test("bloqueo prevalece y datos inválidos se muestran grises", () => {
  assert.equal(
    semaforo({ ...vehicle, blocked: true }, undefined, route, now).color,
    "rojo",
  );
  assert.equal(
    semaforo(vehicle, { ...trip, blocked: true }, route, now).label,
    "Bloqueado",
  );
  assert.equal(
    semaforo(vehicle, { ...trip, estimatedAvailableAt: "error" }, route, now)
      .color,
    "gris",
  );
  assert.equal(semaforo(vehicle, trip, undefined, now).color, "gris");
});
