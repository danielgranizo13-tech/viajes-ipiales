import test from "node:test";
import assert from "node:assert/strict";
import { AppService } from "../src/app.service";
import { blankAccounting } from "../src/domain/seed";
import { normalizeState } from "../src/domain/state-migration";
import type { Payment, Trip } from "../src/domain/types";
import type { StoreService } from "../src/database/store.service";
import { financialTotals } from "../src/modules/reportes/reportes.summary";
import { calculateAvailability } from "../src/modules/disponibilidad/disponibilidad.service";

const trip: Trip = {
  id: "trip",
  code: "TEST",
  vehicleId: "vehicle",
  driverId: "driver",
  routeId: "route",
  departureAt: "2026-11-10T12:00:00Z",
  estimatedAvailableAt: "2026-11-19T12:00:00Z",
  stage: "PROGRAMADO",
  cargo: "Prueba",
  client: "Prueba",
  blocked: false,
  events: [],
  accounting: { ...blankAccounting(), freight: 100, cost: 30, fuel: 10 },
};
const payment: Payment = {
  id: "payment",
  tripId: trip.id,
  invoiceId: "invoice",
  amount: 25,
  currency: "USD",
  paidAt: "2026-11-16T12:00:00Z",
  reference: "TEST",
  reconciled: false,
  note: "Prueba",
};
test("Los totales descuentan cobros parciales, excluyen cancelados y separan monedas", () => {
  assert.deepEqual(financialTotals([trip], [payment]).totalsByCurrency, [
    { currency: "USD", freight: 100, costs: 40, margin: 60, pending: 75 },
  ]);
  assert.equal(financialTotals([trip], [{ ...payment, status: "VOID" }]).pending, 100);
  const cancelled = financialTotals([{ ...trip, stage: "CANCELADO" }]);
  assert.equal(cancelled.freight, 0);
  assert.equal(cancelled.costs, 0);
  assert.equal(cancelled.margin, 0);
  assert.equal(cancelled.pending, 0);
  const mixed = financialTotals([
    trip,
    { ...trip, id: "pen", accounting: { ...trip.accounting, currency: "PEN" } },
  ]);
  assert.equal(mixed.currency, null);
  assert.equal(mixed.freight, null);
  assert.equal(mixed.totalsByCurrency.length, 2);
});
test("El dashboard financiero usa los mismos pagos que los reportes", async () => {
  const state = normalizeState({
    schemaVersion: 2,
    users: [],
    vehicles: [],
    drivers: [],
    routes: [],
    audit: [],
    trips: [trip],
    payments: [payment],
  });
  const service = new AppService({
    repository: { read: async () => state },
  } as unknown as StoreService);
  const dashboard = await service.dashboard({
    id: "accountant",
    name: "Contador",
    email: "test@example.com",
    role: "CONTADOR",
    permisos: ["dashboard:financiero"],
  });
  assert.equal(dashboard.views.financiero?.pending, 75);
  assert.equal(dashboard.views.operativo, undefined);
});
test("Una empresa inactiva no presenta vehículos como asignables", () => {
  const state = normalizeState({
    schemaVersion: 2,
    users: [],
    drivers: [],
    routes: [],
    trips: [],
    audit: [],
    companies: [{ id: "company", name: "Empresa de prueba", active: false }],
    vehicles: [
      {
        id: "vehicle",
        plate: "TEST",
        company: "Empresa de prueba",
        companyId: "company",
        capacity: 30,
        blocked: false,
        active: true,
      },
    ],
  });
  const [result] = calculateAvailability(state);
  assert.equal(result.color, "gris");
  assert.equal(result.label, "Empresa inactiva");
  assert.equal(result.vehicle.active, true);
});
