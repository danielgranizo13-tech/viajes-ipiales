import test from "node:test";
import assert from "node:assert/strict";
import { apiHarness } from "./fixtures/api-harness";

test("availability reports require viajes:leer and return rows with associated evidence", async () => {
  const h = await apiHarness();
  try {
    const admin = await h.api("/auth/login", "POST", {
      email: "admin@ruta.local", password: "RutaDemo2026!",
    });
    const accountant = await h.api("/auth/login", "POST", {
      email: "contador@ruta.local", password: "RutaDemo2026!",
    });
    assert.equal(admin.status, 200);
    assert.equal(accountant.status, 200);

    assert.equal((await h.api("/public/availability/reports")).status, 401);
    assert.equal((await h.api("/public/availability/reports", "GET", undefined, accountant.data.token)).status, 403);
    const empty = await h.api("/public/availability/reports", "GET", undefined, admin.data.token);
    assert.equal(empty.status, 200);
    assert.deepEqual(empty.data, []);

    const form = new FormData();
    for (const [key, value] of Object.entries({
      location: "Sector sintético", loadStatus: "VACIO", available: "true",
      loadingWhen: "TODAY", en_planta: "true", plate: "SIM-REPORT-01", driverName: "Conductor Prueba",
    })) form.set(key, value);
    form.set("photo", new File([new Uint8Array([255, 216, 255, 0])], "evidence.jpg", { type: "image/jpeg" }));
    assert.equal((await h.api("/public/availability", "POST", form)).status, 201);

    const listed = await h.api("/public/availability/reports", "GET", undefined, admin.data.token);
    assert.equal(listed.status, 200);
    assert.equal(listed.data.length, 1);
    const [row] = listed.data;
    assert.deepEqual(Object.keys(row).sort(), [
      "completedAt", "createdAt", "destination", "dispatchedAt", "documentId", "driverName", "enPlanta", "horaEstimadaLlegada", "id", "invoiceNumber", "loadStatus", "loadingDate", "loadingWhen", "location", "plate", "reviewed", "sequence", "status", "trailerPlate",
    ]);
    assert.equal(row.sequence, 1);
    assert.equal(row.status, "WAITING");
    assert.equal(row.enPlanta, true);
    assert.equal(row.horaEstimadaLlegada, null);
    assert.equal(row.completedAt, null);
    assert.equal(row.invoiceNumber, null);
    assert.equal(row.trailerPlate, null);
    assert.equal(row.destination, null);
    assert.equal(row.location, "Sector sintético");
    assert.equal(row.enPlanta, true);
    assert.equal(row.horaEstimadaLlegada, null);
    assert.equal(row.plate, "SIM-REPORT-01");
    assert.equal(row.driverName, "Conductor Prueba");
    assert.ok(row.documentId);
    const evidence = await h.api(`/documents/${row.documentId}/download`, "GET", undefined, admin.data.token);
    assert.equal(evidence.status, 200);
    assert.equal(row.reviewed, false);
    const review = `/public/availability/reports/${row.id}/review`;
    assert.equal((await h.api(review, "POST")).status, 401);
    assert.equal((await h.api(review, "POST", undefined, accountant.data.token)).status, 403);
    for (let i = 0; i < 2; i++) assert.equal((await h.api(review, "POST", undefined, admin.data.token)).data.reviewed, true);
    const updated = await h.api("/public/availability/reports", "GET", undefined, admin.data.token);
    assert.deepEqual(updated.data[0], { ...row, reviewed: true });
    const state = await h.store().repository.read();
    assert.equal(state.audit.filter(entry => entry.action === "INFORME_DISPONIBILIDAD_REVISADO" && entry.detail === row.id).length, 1);
  } finally { await h.close(); }
});

test("only an admin or supervisor can complete an active availability turn and release its plate", async () => {
  const h = await apiHarness();
  try {
    const admin = await h.api("/auth/login", "POST", { email: "admin@ruta.local", password: "RutaDemo2026!" });
    const accountant = await h.api("/auth/login", "POST", { email: "contador@ruta.local", password: "RutaDemo2026!" });
    const submit = async () => {
      const form = new FormData();
      for (const [key, value] of Object.entries({ location: "Sector sintético", loadStatus: "VACIO", available: "true", loadingWhen: "TODAY", en_planta: "true", plate: "SIM-ACTIVE-01", driverName: "Conductor Prueba" })) form.set(key, value);
      form.set("photo", new File([new Uint8Array([255, 216, 255, 0])], "evidence.jpg", { type: "image/jpeg" }));
      return h.api("/public/availability", "POST", form);
    };
    assert.equal((await submit()).status, 201);
    const reports = await h.api("/public/availability/reports", "GET", undefined, admin.data.token);
    const id = reports.data[0].id;
    assert.equal((await h.api(`/public/availability/reports/${id}/complete`, "POST", undefined, accountant.data.token)).status, 403);
    const assigned = await h.api(`/public/availability/reports/${id}/assign`, "POST", undefined, admin.data.token);
    assert.equal(assigned.status, 201);
    assert.equal(assigned.data.status, "CALLED");
    assert.equal(assigned.data.invoiceNumber, null);
    assert.equal((await h.api(`/public/availability/reports/${id}/complete`, "POST", undefined, admin.data.token)).status, 409);
    assert.equal((await submit()).status, 409);
    const details = await h.api(`/public/availability/reports/${id}/dispatch-details`, "POST", { invoiceNumber: "FAC-2026-00458" });
    assert.equal(details.status, 201);
    assert.equal(details.data.status, "IN_ROUTE");
    assert.equal(details.data.invoiceNumber, "FAC-2026-00458");
    assert.equal("trailerPlate" in details.data, false);
    assert.equal("destination" in details.data, false);
    const completed = await h.api(`/public/availability/reports/${id}/complete`, "POST", undefined, admin.data.token);
    assert.equal(completed.status, 201);
    assert.equal(completed.data.status, "COMPLETED");
    assert.ok(completed.data.completedAt);
    assert.equal((await submit()).status, 201);
    const after = await h.api("/public/availability/reports", "GET", undefined, admin.data.token);
    assert.deepEqual(after.data.map((item: { status: string }) => item.status), ["WAITING", "COMPLETED"]);
  } finally { await h.close(); }
});

test("assigning a middle report compacts the remaining queue positions", async () => {
  const h = await apiHarness();
  try {
    const admin = await h.api("/auth/login", "POST", { email: "admin@ruta.local", password: "RutaDemo2026!" });
    const submit = async (plate: string) => {
      const form = new FormData();
      for (const [key, value] of Object.entries({ location: "Sector sintético", loadStatus: "VACIO", available: "true", loadingWhen: "TODAY", en_planta: "true", plate, driverName: "Conductor Prueba" })) form.set(key, value);
      form.set("photo", new File([new Uint8Array([255, 216, 255, 0])], "evidence.jpg", { type: "image/jpeg" }));
      return h.api("/public/availability", "POST", form);
    };
    await submit("SIM-QUEUE-01"); await submit("SIM-QUEUE-02"); await submit("SIM-QUEUE-03");
    const before = await h.api("/public/availability/reports", "GET", undefined, admin.data.token);
    assert.deepEqual(before.data.map((row: { sequence: number }) => row.sequence), [1, 2, 3]);
    const second = before.data.find((row: { plate: string }) => row.plate === "SIM-QUEUE-02");
    const assigned = await h.api(`/public/availability/reports/${second.id}/assign`, "POST", undefined, admin.data.token);
    assert.equal(assigned.status, 201);
    assert.equal(assigned.data.status, "CALLED");
    const afterAssign = await h.api("/public/availability/reports", "GET", undefined, admin.data.token);
    assert.deepEqual(afterAssign.data.filter((row: { status: string }) => row.status === "WAITING").map((row: { sequence: number }) => row.sequence), [1, 2]);
    assert.equal(afterAssign.data.find((row: { id: string }) => row.id === second.id).sequence, 2);
    const invalid = await h.api(`/public/availability/reports/${second.id}/dispatch-details`, "POST", { invoiceNumber: "" });
    assert.equal(invalid.status, 400);
    const valid = await h.api(`/public/availability/reports/${second.id}/dispatch-details`, "POST", { invoiceNumber: "FAC-2026-00458" });
    assert.equal(valid.status, 201);
    assert.equal(valid.data.status, "IN_ROUTE");
    assert.equal(valid.data.invoiceNumber, "FAC-2026-00458");
  } finally { await h.close(); }
});

test("the admin assigns a turn first and only the driver supplies dispatch details", async () => {
  const h = await apiHarness();
  try {
    const admin = await h.api("/auth/login", "POST", { email: "admin@ruta.local", password: "RutaDemo2026!" });
    const form = new FormData();
    for (const [key, value] of Object.entries({ location: "Sector sintético", loadStatus: "VACIO", available: "true", loadingWhen: "TODAY", en_planta: "true", plate: "SIM-CALLED-01", driverName: "Conductor Prueba" })) form.set(key, value);
    form.set("photo", new File([new Uint8Array([255, 216, 255, 0])], "evidence.jpg", { type: "image/jpeg" }));
    const submitted = await h.api("/public/availability", "POST", form);
    assert.equal(submitted.status, 201);
    assert.ok(submitted.data.id);
    const id = submitted.data.id;

    const initial = await h.api(`/public/availability/reports/${id}/status`);
    assert.equal(initial.status, 200);
    assert.equal(initial.data.status, "WAITING");
    assert.equal("documentId" in initial.data, false);
    assert.equal((await h.api(`/public/availability/reports/${id}/dispatch-details`, "POST", { invoiceNumber: "FAC-001", destination: "Quito" })).status, 409);

    const assigned = await h.api(`/public/availability/reports/${id}/assign`, "POST", undefined, admin.data.token);
    assert.equal(assigned.status, 201);
    assert.equal(assigned.data.status, "CALLED");
    assert.equal(assigned.data.invoiceNumber, null);
    assert.equal((await h.api(`/public/availability/reports/${id}/assign`, "POST", undefined, admin.data.token)).status, 409);
    assert.equal((await h.api(`/public/availability/reports/${id}/status`)).data.status, "CALLED");
    assert.equal((await h.api(`/public/availability/reports/${id}/dispatch-details`, "POST", { invoiceNumber: "" })).status, 400);

    const details = await h.api(`/public/availability/reports/${id}/dispatch-details`, "POST", { invoiceNumber: "FAC-001" });
    assert.equal(details.status, 201);
    assert.equal(details.data.status, "IN_ROUTE");
    assert.equal(details.data.invoiceNumber, "FAC-001");
    assert.equal("trailerPlate" in details.data, false);
    assert.equal("destination" in details.data, false);
    assert.equal((await h.api(`/public/availability/reports/${id}/status`)).data.invoiceNumber, "FAC-001");
  } finally { await h.close(); }
});

test("re-entering the same plate and driver resumes the active turn without creating another report", async () => {
  const h = await apiHarness();
  try {
    const form = new FormData();
    for (const [key, value] of Object.entries({ location: "Sector sintético", loadStatus: "VACIO", available: "true", loadingWhen: "TODAY", en_planta: "true", plate: "SIM-RESUME-01", driverName: "Juan Pérez" })) form.set(key, value);
    form.set("photo", new File([new Uint8Array([255, 216, 255, 0])], "evidence.jpg", { type: "image/jpeg" }));
    const submitted = await h.api("/public/availability", "POST", form);
    assert.equal(submitted.status, 201);
    const id = submitted.data.id;

    const match = await h.api("/public/availability/reports/lookup-active", "POST", { plate: "simresume01", driverName: "  JUAN   PÉREZ " });
    assert.equal(match.status, 201);
    assert.equal(match.data.id, id);
    assert.equal(match.data.status, "WAITING");
    assert.equal("documentId" in match.data, false);

    const mismatch = await h.api("/public/availability/reports/lookup-active", "POST", { plate: "SIM-RESUME-01", driverName: "Otra Persona" });
    assert.equal(mismatch.status, 409);
    assert.equal("id" in mismatch.data, false);

    const state = await h.store().repository.read();
    assert.equal(state.availabilityCheckIns?.length, 1);
  } finally { await h.close(); }
});
