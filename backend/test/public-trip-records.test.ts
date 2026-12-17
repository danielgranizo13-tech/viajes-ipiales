import test from "node:test";
import assert from "node:assert/strict";
import { apiHarness } from "./fixtures/api-harness";
import { isActiveTrip } from "../src/domain/types";
import { reportSummary } from "../src/modules/reportes/reportes.summary";
import { financialState } from "../src/modules/contabilidad/contabilidad.projection";

test("el formulario acepta una placa registrada y el nombre escrito del conductor", async () => {
  const h = await apiHarness();
  try {
    const state = await h.store().repository.read();
    const vehicle = state.vehicles.find(
      (item) =>
        item.ownerDriverId &&
        !state.trips.some(
          (trip) => isActiveTrip(trip) && trip.vehicleId === item.id,
        ),
    );
    assert.ok(vehicle);
    const driver = state.drivers.find(
      (item) => item.id === vehicle.ownerDriverId,
    );
    assert.ok(driver);
    const response = await h.api("/public/trips/identify", "POST", {
      plate: vehicle.plate,
      driverName: driver.name,
    });
    assert.equal(response.status, 201);
    assert.deepEqual(response.data, {
      plate: vehicle.plate,
      driverName: driver.name,
      needsPhone: false,
      activeTrip: null,
      turnTrip: null,
      turnRequest: null,
    });
  } finally {
    await h.close();
  }
});

test("los viajes del formulario público quedan identificados para Datos ingresados", async () => {
  const h = await apiHarness();
  try {
    const state = await h.store().repository.read();
    const vehicle = state.vehicles.find(
      (v) =>
        v.ownerDriverId &&
        !state.trips.some(
          (trip) => isActiveTrip(trip) && trip.vehicleId === v.id,
        ),
    );
    const driver = state.drivers.find((d) => d.id === vehicle.ownerDriverId)!;
    const routeCount = state.routes.length;
    const identified = await h.api("/public/trips/identify", "POST", {
      plate: vehicle.plate,
      driverName: driver.name,
    });
    assert.equal(identified.status, 201);
    assert.equal(identified.data.needsPhone, false);
    assert.equal(identified.data.activeTrip, null);
    const response = await h.api("/public/trips/start", "POST", {
      plate: identified.data.plate,
      driverName: identified.data.driverName,
      loadStatus: "VACIO",
      origin: "Quito",
      destination: "Tulcán",
      routeText: "Quito hacia Tulcán",
      client: "Cliente sintético",
      cargo: "Carga sintética",
    });
    assert.equal(response.status, 201);
    const after = await h.store().repository.read();
    const stored = after.trips.find((trip) => trip.id === response.data.id);
    assert.equal(stored?.routeId, null);
    assert.equal(stored?.declaredRoute, "Quito hacia Tulcán");
    assert.equal(stored?.estimatedAvailableAt, null);
    assert.equal(after.routes.length, routeCount);
    assert.equal(
      financialState(after).trips.some((trip) => trip.id === stored?.id),
      false,
    );
    assert.equal(
      reportSummary(after).byRoute.some((row) => row.name === "Sin ruta"),
      false,
    );
    assert.equal(stored?.sourceReference, "FORMULARIO_PUBLICO");
    assert.equal(stored?.driverId, driver.id);
    assert.equal(stored?.client, "Cliente sintético");
  } finally {
    await h.close();
  }
});

test("el formulario registra viajes LLENO y VACIO sin pedir factura", async () => {
  const h = await apiHarness();
  try {
    const base = {
      plate: "SIM-INVOICE-01",
      driverName: "Conductor Factura",
      phone: "0991234567",
      loadStatus: "LLENO",
      origin: "Origen sintético",
      destination: "Destino sintético",
      routeText: "Origen sintético hacia Destino sintético",
    };
    const fullTrip = await h.api("/public/trips/start", "POST", base);
    assert.equal(fullTrip.status, 201);
    const state = await h.store().repository.read();
    const stored = state.trips.find((trip) => trip.id === fullTrip.data.id);
    assert.doesNotMatch(stored?.events[0].note || "", /Factura:/);
    const emptyTrip = await h.api("/public/trips/start", "POST", {
      ...base,
      plate: "SIM-INVOICE-02",
      driverName: "Conductor Vacio",
      loadStatus: "VACIO",
    });
    assert.equal(emptyTrip.status, 201);
    assert.doesNotMatch(emptyTrip.data.events[0].note, /Factura:/);
  } finally {
    await h.close();
  }
});
test("una placa y conductor nuevos se agregan automáticamente al registrar un viaje", async () => {
  const h = await apiHarness();
  try {
    const plate = "SIM-UNIT-01";
    const driverName = "Conductor Sintético";
    const before = await h.store().repository.read();
    const identified = await h.api("/public/trips/identify", "POST", {
      plate,
      driverName,
    });
    assert.equal(identified.status, 201);
    assert.equal(identified.data.needsPhone, true);
    const response = await h.api("/public/trips/start", "POST", {
      plate,
      driverName,
      phone: "0991234567",
      loadStatus: "VACIO",
      origin: "Origen sintético",
      destination: "Destino sintético",
      routeText: "Origen sintético hacia Destino sintético",
      client: "Cliente sintético",
      cargo: "Carga sintética",
    });
    assert.equal(response.status, 201);
    const after = await h.store().repository.read();
    const vehicle = after.vehicles.find((item) => item.plate === plate);
    const driver = after.drivers.find((item) => item.name === driverName);
    const trip = after.trips.find((item) => item.id === response.data.id);
    assert.ok(vehicle && driver && trip);
    assert.equal(vehicle.ownerDriverId, undefined);
    assert.equal(driver.phone, "0991234567");
    assert.equal(trip.vehicleId, vehicle.id);
    assert.equal(trip.driverId, driver.id);
    assert.match(trip.events[0].note, /Estado de carga: VACIO/);
    assert.match(trip.events[0].note, /Salida: Origen sintético/);
    assert.match(trip.events[0].note, /Destino: Destino sintético/);
    assert.equal(after.vehicles.length, before.vehicles.length + 1);
    assert.equal(after.drivers.length, before.drivers.length + 1);
    const recognized = await h.api("/public/trips/identify", "POST", {
      plate,
      driverName,
    });
    assert.equal(recognized.status, 201);
    assert.equal(recognized.data.needsPhone, false);
    assert.equal(recognized.data.activeTrip.id, trip.id);
  } finally {
    await h.close();
  }
});

test("el alta pública rechaza teléfonos distintos de diez dígitos sin crear registros", async () => {
  const h = await apiHarness();
  try {
    for (const [index, phone] of [
      "099123456",
      "09912345678",
      "09A1234567",
    ].entries()) {
      const plate = `SIM-PHONE-${index}`;
      const driverName = `Conductor Telefono ${index}`;
      const response = await h.api("/public/trips/start", "POST", {
        plate,
        driverName,
        phone,
        loadStatus: "VACIO",
        origin: "Quito",
        destination: "Tulcán",
        routeText: "Quito hacia Tulcán",
      });
      assert.equal(response.status, 400, `teléfono ${phone} fue aceptado`);
      const state = await h.store().repository.read();
      assert.equal(
        state.drivers.some((item) => item.name === driverName),
        false,
      );
      assert.equal(
        state.vehicles.some((item) => item.plate === plate),
        false,
      );
    }
  } finally {
    await h.close();
  }
});
