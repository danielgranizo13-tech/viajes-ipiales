import test from "node:test";
import assert from "node:assert/strict";
import { apiHarness } from "./fixtures/api-harness";

test("available check-in requires protected camera evidence before assigning a sequential turn", async () => {
  const h = await apiHarness();
  try {
    const invalidLoadingDay = await h.api("/public/availability", "POST", {
      location: "Sector sintético", loadStatus: "VACIO", available: true,
      loadingWhen: "NEXT_WEEK", plate: "SIM-CHECK-02", driverName: "Conductor Prueba",
    });
    assert.equal(invalidLoadingDay.status, 400);
    const before = await h.store().repository.read();
    const missingPhoto = await h.api("/public/availability", "POST", {
      location: "Sector sintético", loadStatus: "VACIO", available: true,
      loadingWhen: "TODAY", en_planta: "true", plate: "SIM-CHECK-01", driverName: "Conductor Prueba",
    });
    assert.equal(missingPhoto.status, 400);

    const form = new FormData();
    for (const [key, value] of Object.entries({
      location: "Sector sintético", loadStatus: "VACIO", available: "true",
      loadingWhen: "TODAY", en_planta: "true", plate: "SIM-CHECK-01", driverName: "Conductor Prueba",
    })) form.set(key, value);
    form.set("photo", new File([new Uint8Array([255, 216, 255, 0])], "evidence.jpg", { type: "image/jpeg" }));
    const response = await h.api("/public/availability", "POST", form);
    assert.equal(response.status, 201);
    assert.equal(response.data.turnNumber, 1);
    assert.equal(response.data.plate, "SIM-CHECK-01");
    assert.equal(response.data.loadingWhenDisplay, "Hoy");
    assert.equal("availabilityDuration" in response.data, false);
    assert.equal("estimatedAvailableAt" in response.data, false);

    const duplicateForm = new FormData();
    for (const [key, value] of Object.entries({
      location: "Otro sector", loadStatus: "LLENO", available: "true",
      loadingWhen: "TOMORROW", en_planta: "true", plate: "sim-check-01", driverName: "Otro Conductor",
    })) duplicateForm.set(key, value);
    duplicateForm.set("photo", new File([new Uint8Array([255, 216, 255, 0])], "duplicate.jpg", { type: "image/jpeg" }));
    const duplicate = await h.api("/public/availability", "POST", duplicateForm);
    assert.equal(duplicate.status, 409);
    assert.match(String(duplicate.data.message), /turno activo/i);

    const state = await h.store().repository.read();
    assert.equal(state.availabilityCheckIns?.length, 1);
    assert.equal(state.trips.length, before.trips.length);
    assert.equal(state.availabilityCheckIns?.[0].loadingWhen, "TODAY");
    assert.equal("availabilityAmount" in (state.availabilityCheckIns?.[0] ?? {}), false);
    assert.equal("estimatedAvailableAt" in (state.availabilityCheckIns?.[0] ?? {}), false);
    assert.equal(state.documents.at(-1)?.entityType, "AVAILABILITY");
  } finally { await h.close(); }
});

test("requires a valid arrival ETA off plant and persists presence for both branches", async () => {
  const h = await apiHarness();
  const submit = (plate: string, en_planta: string, hora_estimada_llegada?: string) => {
    const form = new FormData();
    for (const [key, value] of Object.entries({ location: "Sector sintético", loadStatus: "LLENO", available: "true", loadingWhen: "TODAY", plate, driverName: "Conductor Prueba", en_planta, ...(hora_estimada_llegada ? { hora_estimada_llegada } : {}) })) form.set(key, value);
    form.set("photo", new File([new Uint8Array([255, 216, 255, 0])], "evidence.jpg", { type: "image/jpeg" }));
    return h.api("/public/availability", "POST", form);
  };
  try {
    assert.equal((await submit("SIM-ETA-01", "false")).status, 400);
    assert.equal((await submit("SIM-ETA-02", "false", "25:70")).status, 400);
    const offPlant = await submit("SIM-ETA-03", "false", "14:30");
    assert.equal(offPlant.status, 201);
    const onPlant = await submit("SIM-ETA-04", "true");
    assert.equal(onPlant.status, 201);
    const rows = (await h.store().repository.read()).availabilityCheckIns ?? [];
    assert.equal(rows.length, 2);
    assert.equal(rows.find(row => row.plate === "SIM-ETA-03")?.enPlanta, false);
    assert.equal(rows.find(row => row.plate === "SIM-ETA-03")?.horaEstimadaLlegada, "14:30");
    assert.equal(rows.find(row => row.plate === "SIM-ETA-04")?.enPlanta, true);
    assert.equal(rows.find(row => row.plate === "SIM-ETA-04")?.horaEstimadaLlegada, null);
  } finally { await h.close(); }
});

test("unavailable check-in terminates without duration, photo, trip, or turn", async () => {
  const h = await apiHarness();
  try {
    const before = await h.store().repository.read();
    const response = await h.api("/public/availability", "POST", {
      location: "Sector sintético", loadStatus: "LLENO", available: false,
    });
    assert.equal(response.status, 201);
    assert.equal(response.data.thankYou, true);
    const state = await h.store().repository.read();
    assert.equal(state.trips.length, before.trips.length);
    assert.equal(state.availabilityCheckIns?.length ?? 0, 0);
    assert.equal(state.turnRequests.length, before.turnRequests.length);
  } finally { await h.close(); }
});

test("tomorrow reservations use their own queue and cannot be called early", async () => {
  const h = await apiHarness();
  const localDate = (offset: number) => {
    const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Guayaquil", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
    const part = (type: string) => Number(parts.find(item => item.type === type)!.value);
    const date = new Date(Date.UTC(part("year"), part("month") - 1, part("day") + offset));
    return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
  };
  const submit = async (plate: string, loadingWhen: "TODAY" | "TOMORROW", loadingDate: string, enPlanta = true) => {
    const form = new FormData();
    for (const [key, value] of Object.entries({ location: "Sector sintético", loadStatus: "LLENO", available: "true", loadingWhen, loadingDate, en_planta: String(enPlanta), ...(!enPlanta ? { hora_estimada_llegada: "08:00" } : {}), plate, driverName: "Conductor Prueba" })) form.set(key, value);
    form.set("photo", new File([new Uint8Array([255, 216, 255, 0])], "evidence.jpg", { type: "image/jpeg" }));
    return h.api("/public/availability", "POST", form);
  };
  try {
    const tomorrowFirst = await submit("SIM-DAY-01", "TOMORROW", localDate(1), false);
    const todayFirst = await submit("SIM-DAY-02", "TODAY", localDate(0));
    const todaySecond = await submit("SIM-DAY-03", "TODAY", localDate(0));
    const tomorrowSecond = await submit("SIM-DAY-04", "TOMORROW", localDate(1), false);
    for (const result of [tomorrowFirst, todayFirst, todaySecond, tomorrowSecond]) assert.equal(result.status, 201);
    assert.deepEqual([tomorrowFirst.data.turnNumber, todayFirst.data.turnNumber, todaySecond.data.turnNumber, tomorrowSecond.data.turnNumber], [1, 1, 2, 2]);
    assert.deepEqual([tomorrowFirst.data.loadingDate, todayFirst.data.loadingDate, todaySecond.data.loadingDate, tomorrowSecond.data.loadingDate], [localDate(1), localDate(0), localDate(0), localDate(1)]);

    const admin = await h.api("/auth/login", "POST", { email: "admin@ruta.local", password: "RutaDemo2026!" });
    const reports = await h.api("/public/availability/reports", "GET", undefined, admin.data.token);
    const tomorrowRow = reports.data.find((row: { plate: string }) => row.plate === "SIM-DAY-01");
    const todayRow = reports.data.find((row: { plate: string }) => row.plate === "SIM-DAY-02");
    assert.equal((await h.api(`/public/availability/reports/${tomorrowRow.id}/assign`, "POST", undefined, admin.data.token)).status, 409);
    assert.equal((await h.api(`/public/availability/reports/${todayRow.id}/assign`, "POST", undefined, admin.data.token)).status, 201);

    const afterTodayAssignment = await h.api("/public/availability/reports", "GET", undefined, admin.data.token);
    assert.equal(afterTodayAssignment.data.find((row: { plate: string }) => row.plate === "SIM-DAY-03").sequence, 1);
    assert.equal(afterTodayAssignment.data.find((row: { plate: string }) => row.plate === "SIM-DAY-04").sequence, 2);
    const persisted = await h.store().repository.read();
    const rows = persisted.availabilityCheckIns ?? [];
    assert.equal(new Set(rows.map(row => row.sequence)).size, 4);
    for (const day of [localDate(0), localDate(1)]) {
      const waitingPositions = rows.filter(row => row.status === "WAITING" && row.loadingDate === day).map(row => row.queuePosition).sort();
      assert.deepEqual(waitingPositions, day === localDate(0) ? [1] : [1, 2]);
    }
  } finally { await h.close(); }
});