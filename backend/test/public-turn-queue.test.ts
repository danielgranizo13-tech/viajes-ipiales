import test from "node:test";
import assert from "node:assert/strict";
import { apiHarness } from "./fixtures/api-harness";

const startTrip = (h: Awaited<ReturnType<typeof apiHarness>>, index: number) => h.api("/public/trips/start", "POST", {
  plate: `QUEUE-${String(index).padStart(3, "0")}`,
  driverName: `Conductor Fila ${index}`,
  phone: "0991234567",
  loadStatus: "VACIO",
  origin: "Patio sintético",
  destination: `Destino ${index}`,
  routeText: `Patio sintético hacia Destino ${index}`,
});

const advanceToArrival = async (h: Awaited<ReturnType<typeof apiHarness>>, trip: { id: string; code: string }, index: number) => {
  const identity = { plate: `QUEUE-${String(index).padStart(3, "0")}`, driverName: `Conductor Fila ${index}` };
  for (const stage of ["SALIDA", "EN_RUTA", "LLEGADA"]) {
    const response = await h.api(`/public/trips/${trip.id}/stage`, "POST", { ...identity, stage, location: stage === "EN_RUTA" ? `Punto ${index}` : stage === "SALIDA" ? "Patio sintético" : `Destino ${index}`, note: "" });
    assert.equal(response.status, 201, `etapa ${stage}`);
  }
};

const completeTrip = async (h: Awaited<ReturnType<typeof apiHarness>>, trip: { id: string }, index: number) => {
  const identity = { plate: `QUEUE-${String(index).padStart(3, "0")}`, driverName: `Conductor Fila ${index}` };
  for (const stage of ["DESEMBARQUE", "RETORNO"]) {
    const response = await h.api(`/public/trips/${trip.id}/stage`, "POST", { ...identity, stage, location: stage === "RETORNO" ? "Patio sintético" : `Destino ${index}`, note: "" });
    assert.equal(response.status, 201, `etapa ${stage}`);
  }
};

test("después de llegar al patio el conductor puede descansar o solicitar turno y solo inicia otro viaje al ser llamado", async () => {
  const h = await apiHarness();
  try {
    const supervisorLogin = await h.api("/auth/login", "POST", { email: "supervisor@ruta.local", password: "RutaDemo2026!" });
    const contadorLogin = await h.api("/auth/login", "POST", { email: "contador@ruta.local", password: "RutaDemo2026!" });
    const supervisor = supervisorLogin.data.token as string;
    const contador = contadorLogin.data.token as string;
    const first = await startTrip(h, 1);
    assert.equal(first.status, 201);
    const identity = { plate: "QUEUE-001", driverName: "Conductor Fila 1" };
    await advanceToArrival(h, first.data, 1);
    const beforeReturn = await h.api(`/public/trips/${first.data.id}/turn-request`, "POST", identity);
    assert.equal(beforeReturn.status, 409);
    await completeTrip(h, first.data, 1);
    const stateAtPatio = await h.store().repository.read();
    const arrival = stateAtPatio.trips.find((item) => item.id === first.data.id)!.events.find((item) => item.stage === "DISPONIBLE")!;
    const restStart = await h.api(`/public/trips/${first.data.id}/rest/start`, "POST", identity);
    assert.equal(restStart.status, 201);
    assert.equal(restStart.data.events.at(-1).note, "Descanso iniciado");
    const firstRequest = await h.api(`/public/trips/${first.data.id}/turn-request`, "POST", identity);
    assert.equal(firstRequest.status, 201);
    assert.equal(firstRequest.data.status, "WAITING");
    assert.equal(firstRequest.data.position, 1);
    assert.equal(firstRequest.data.arrivalAt, arrival.at);
    assert.match(firstRequest.data.code, /^TN-\d{4}-\d{4}$/);
    const afterRequest = await h.store().repository.read();
    const restEvents = afterRequest.trips.find((item) => item.id === first.data.id)!.events.filter((item) => item.stage === "DESCANSO");
    assert.deepEqual(restEvents.map((event) => event.note), ["Descanso iniciado", "Descanso finalizado"]);
    const duplicate = await h.api(`/public/trips/${first.data.id}/turn-request`, "POST", identity);
    assert.equal(duplicate.data.id, firstRequest.data.id);
    assert.equal((await h.api("/turn-requests", "GET", undefined, contador)).status, 403);
    assert.equal((await h.api("/turn-requests", "GET")).status, 401);
    const bypassQueue = await h.api("/public/trips/start", "POST", {
      plate: "QUEUE-001", driverName: "Conductor Fila 1", loadStatus: "VACIO", origin: "Patio sintético", destination: "Otro destino", routeText: "Patio sintético hacia Otro destino",
    });
    assert.equal(bypassQueue.status, 409);
    const called = await h.api(`/turn-requests/${firstRequest.data.id}/call`, "POST", {}, supervisor);
    assert.equal(called.status, 200);
    assert.equal(called.data.status, "CALLED");
    const identified = await h.api("/public/trips/identify", "POST", { plate: "QUEUE-001", driverName: "Conductor Fila 1" });
    assert.equal(identified.data.activeTrip, null);
    assert.equal(identified.data.turnRequest.id, firstRequest.data.id);
    assert.equal(identified.data.turnRequest.status, "CALLED");
    const nextTrip = await h.api("/public/trips/start", "POST", {
      plate: "QUEUE-001", driverName: "Conductor Fila 1", loadStatus: "VACIO", origin: "Patio sintético", destination: "Otro destino", routeText: "Patio sintético hacia Otro destino",
    });
    assert.equal(nextTrip.status, 201);
    const finalState = await h.store().repository.read();
    assert.equal(finalState.turnRequests.find((item) => item.id === firstRequest.data.id)?.status, "FULFILLED");
    assert.equal(finalState.trips.find((item) => item.id === nextTrip.data.id)?.sourceReference, "FORMULARIO_PUBLICO");
    await h.restart();
    const persisted = await h.store().repository.read();
    assert.equal(persisted.turnRequests.find((item) => item.id === firstRequest.data.id)?.status, "FULFILLED");
  } finally { await h.close(); }
});

test("la fila asigna números consecutivos y la posición FIFO no salta solicitudes anteriores", async () => {
  const h = await apiHarness();
  try {
    const supervisorLogin = await h.api("/auth/login", "POST", { email: "supervisor@ruta.local", password: "RutaDemo2026!" });
    const supervisor = supervisorLogin.data.token as string;
    const applicants = [];
    for (const index of [2, 3]) {
      const trip = await startTrip(h, index);
      assert.equal(trip.status, 201);
      await advanceToArrival(h, trip.data, index);
      await completeTrip(h, trip.data, index);
      const request = await h.api(`/public/trips/${trip.data.id}/turn-request`, "POST", { plate: `QUEUE-00${index}`, driverName: `Conductor Fila ${index}` });
      applicants.push({ trip: trip.data, request: request.data, index });
    }
    const queue = await h.api("/turn-requests", "GET", undefined, supervisor);
    const own = queue.data.filter((item: { code: string }) => applicants.some((row) => row.request.code === item.code));
    assert.deepEqual(own.map((item: { code: string; position: number }) => [item.code, item.position]), [[applicants[0].request.code, 1], [applicants[1].request.code, 2]]);
    const calledFirst = await h.api(`/turn-requests/${applicants[0].request.id}/call`, "POST", {}, supervisor);
    assert.equal(calledFirst.status, 200);
    const skipped = await h.api(`/turn-requests/${applicants[1].request.id}/call`, "POST", {}, supervisor);
    assert.equal(skipped.status, 409);
  } finally { await h.close(); }
});
