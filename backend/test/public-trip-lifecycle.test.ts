import test from "node:test";
import assert from "node:assert/strict";
import { apiHarness } from "./fixtures/api-harness";
import { semaforo } from "../src/modules/disponibilidad/semaforo.rules";

const tinyPng = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/r1sAAAAASUVORK5CYII=",
  "base64",
);

test("simulación sintética: registrar, llegar, descargar, retornar y quedar disponible para turno", async () => {
  const h = await apiHarness();
  try {
    const plate = "SIM-QUEUE-900";
    const driverName = "Conductor Turno Prueba";
    const identify = await h.api("/public/trips/identify", "POST", {
      plate,
      driverName,
    });
    assert.equal(identify.status, 201);
    assert.equal(identify.data.needsPhone, true);

    const start = await h.api("/public/trips/start", "POST", {
      plate,
      driverName,
      phone: "0998765432",
      loadStatus: "LLENO",
      origin: "Quito (prueba)",
      destination: "Tulcán (prueba)",
      routeText: "Quito hacia Tulcán por ruta de simulación",
      client: "Cliente sintético",
      cargo: "Carga sintética",
    });
    assert.equal(start.status, 201);
    let trip = start.data;
    assert.equal(trip.stage, "PROGRAMADO");

    const steps = [
      ["SALIDA", "Quito (prueba)"],
      ["EN_RUTA", "Carretera (prueba)"],
      ["LLEGADA", "Tulcán (prueba)"],
      ["DESEMBARQUE", "Descarga en Tulcán (prueba)"],
      ["RETORNO", "Retorno a Quito (prueba)"],
    ] as const;
    for (const [stage, location] of steps) {
      if (stage === "DESEMBARQUE") {
        const missingPhoto = new FormData();
        missingPhoto.set("plate", plate);
        missingPhoto.set("driverName", driverName);
        missingPhoto.set("stage", stage);
        missingPhoto.set("location", location);
        assert.equal(
          (await h.api(`/public/trips/${trip.id}/stage`, "POST", missingPhoto))
            .status,
          400,
        );
      }
      const form = new FormData();
      form.set("plate", plate);
      form.set("driverName", driverName);
      form.set("stage", stage);
      form.set("location", location);
      form.set("note", `Actualización sintética: ${stage}`);
      if (stage === "DESEMBARQUE")
        form.set(
          "photo",
          new Blob([tinyPng], { type: "image/png" }),
          "evidencia-sintetica.png",
        );
      const response = await h.api(
        `/public/trips/${trip.id}/stage`,
        "POST",
        form,
      );
      assert.equal(
        response.status,
        201,
        `${stage}: ${JSON.stringify(response.data)}`,
      );
      trip = response.data;
    }

    const state = await h.store().repository.read();
    const vehicle = state.vehicles.find((item) => item.plate === plate);
    const completed = state.trips.find((item) => item.id === trip.id);
    assert.ok(vehicle && completed);
    assert.equal(completed.stage, "DISPONIBLE");
    assert.ok(completed.estimatedAvailableAt);
    assert.equal(
      state.documents.filter(
        (item) =>
          item.entityId === trip.id &&
          item.category === "Evidencia de desembarque",
      ).length,
      1,
    );
    const status = semaforo(vehicle, completed);
    assert.equal(status.color, "verde");
    assert.equal(status.label, "Disponible");
    assert.equal(completed.events.at(-1)?.stage, "DISPONIBLE");
    const nextTurn = await h.api("/public/trips/identify", "POST", {
      plate,
      driverName,
    });
    assert.equal(nextTurn.status, 201);
    assert.equal(nextTurn.data.needsPhone, false);
    assert.equal(nextTurn.data.activeTrip, null);
    console.log(
      JSON.stringify({
        simulated_steps: steps.map(([stage]) => stage),
        final_stage: completed.stage,
        semaphore: status.label,
        evidence_saved: true,
        next_trip_can_be_registered: true,
        fixture: "isolated synthetic store",
      }),
    );
  } finally {
    await h.close();
  }
});

test("desde LLEGADA, un viaje VACIO permite confirmar descarga sin foto y volver al turno", async () => {
  const h = await apiHarness();
  try {
    const plate = "SIM-ARRIVAL-901";
    const driverName = "Conductor Llegada Prueba";
    const started = await h.api("/public/trips/start", "POST", {
      plate,
      driverName,
      phone: "0998765431",
      loadStatus: "VACIO",
      origin: "Quito (simulación)",
      destination: "Tulcán (simulación)",
      routeText: "Ruta declarada para prueba",
      client: "Cliente de prueba",
      cargo: "Carga de prueba",
    });
    assert.equal(started.status, 201);
    const tripId = started.data.id as string;

    async function report(stage: string, location: string, photo = false) {
      const form = new FormData();
      form.set("plate", plate);
      form.set("driverName", driverName);
      form.set("stage", stage);
      form.set("location", location);
      form.set("note", `Datos completados para ${stage}`);
      if (photo)
        form.set(
          "photo",
          new Blob([tinyPng], { type: "image/png" }),
          "descarga-sintetica.png",
        );
      return h.api(`/public/trips/${tripId}/stage`, "POST", form);
    }

    for (const [stage, location] of [
      ["SALIDA", "Quito"],
      ["EN_RUTA", "Ruta de prueba"],
      ["LLEGADA", "Tulcán"],
    ]) {
      const response = await report(stage, `${location} (simulación)`);
      assert.equal(
        response.status,
        201,
        `${stage}: ${JSON.stringify(response.data)}`,
      );
    }

    const prematureReturn = await report("RETORNO", "Regreso desde Tulcán");
    assert.equal(prematureReturn.status, 409);
    assert.match(String(prematureReturn.data.message), /DESEMBARQUE/);
    const discharge = await report(
      "DESEMBARQUE",
      "Confirmación de llegada en Tulcán",
    );
    assert.equal(discharge.status, 201);
    const returnTrip = await report("RETORNO", "Retorno a Quito completado");
    assert.equal(returnTrip.status, 201);

    const state = await h.store().repository.read();
    const completed = state.trips.find((item) => item.id === tripId);
    const vehicle = state.vehicles.find((item) => item.plate === plate);
    assert.ok(completed && vehicle);
    assert.equal(completed.stage, "DISPONIBLE");
    assert.equal(semaforo(vehicle, completed).label, "Disponible");
    assert.equal(
      state.documents.filter(
        (item) =>
          item.entityId === tripId &&
          item.category === "Evidencia de desembarque",
      ).length,
      0,
    );
    const nextTrip = await h.api("/public/trips/identify", "POST", {
      plate,
      driverName,
    });
    assert.equal(nextTrip.status, 201);
    assert.equal(nextTrip.data.activeTrip, null);
    console.log(
      JSON.stringify({
        after_arrival: ["DESEMBARQUE + evidencia", "RETORNO"],
        skipped_step_rejected: true,
        final_status: "DISPONIBLE — esperando turno",
        next_trip_allowed: true,
        fixture: "isolated synthetic store",
      }),
    );
  } finally {
    await h.close();
  }
});
