import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { JsonRepository } from "../src/database/json.repository";
import { normalizeState, legacyCompanyId } from "../src/domain/state-migration";
import { isActiveTrip } from "../src/domain/types";

function legacy() {
  return {
    schemaVersion: 1,
    users: [
      {
        id: "u",
        name: "Admin",
        email: "admin@example.test",
        role: "ADMIN",
        active: true,
        passwordHash: "unchanged",
      },
    ],
    vehicles: [
      {
        id: "v",
        plate: "ABC123",
        company: " Operadora  Sur ",
        capacity: 30,
        blocked: false,
      },
    ],
    drivers: [{ id: "d", name: "Ana", company: "operadora sur", phone: "123" }],
    routes: [
      {
        id: "r",
        name: "Ruta",
        origin: "A",
        destination: "B",
        country: "Perú",
        cycleDays: 9,
        yellowHours: 48,
      },
    ],
    trips: [
      {
        id: "t",
        code: "T-1",
        vehicleId: "v",
        driverId: "d",
        routeId: "r",
        departureAt: "2026-11-01T00:00:00.000Z",
        estimatedAvailableAt: "2026-11-10T00:00:00.000Z",
        stage: "DISPONIBLE",
        cargo: "Carga",
        client: "Cliente",
        blocked: false,
        events: [
          {
            id: "e",
            stage: "DISPONIBLE",
            at: "2026-11-10T00:00:00.000Z",
            note: "Liberado",
            userName: "Admin",
          },
        ],
        accounting: {
          freight: 250,
          cost: 70,
          fuel: 20,
          advance: 10,
          invoice: "A1",
          paid: false,
          closed: false,
        },
      },
    ],
    audit: [
      {
        id: "a",
        at: "2026-11-01T00:00:00.000Z",
        userName: "Admin",
        action: "CREADO",
        detail: "Original",
      },
    ],
  };
}
test("migración v1 conserva historia y agrega empresas y permisos sin duplicados", () => {
  const input = legacy();
  const state = normalizeState(input, "2026-11-17T00:00:00.000Z");
  assert.equal(state.schemaVersion, 2);
  assert.equal(input.schemaVersion, 1);
  assert.equal(state.companies.length, 1);
  assert.equal(state.vehicles[0].companyId, legacyCompanyId("operadora sur"));
  assert.equal(state.drivers[0].companyId, state.vehicles[0].companyId);
  assert.equal(state.trips[0].companyId, state.vehicles[0].companyId);
  assert.equal(state.users[0].passwordHash, "unchanged");
  assert.equal(state.users[0].lastLoginAt, null);
  assert.deepEqual(state.trips[0].events, input.trips[0].events);
  assert.equal(state.trips[0].accounting.freight, 250);
  assert.equal(state.trips[0].accounting.currency, "USD");
  assert.equal(state.rolePermissions.length, 4);
  assert.ok(state.rolePermissions.find((config) => config.role === "GERENCIA"));
  assert.deepEqual(normalizeState(state), state);
});
test("empresa histórica, permisos vacíos e inactivos no se sobrescriben", () => {
  const state = normalizeState(legacy());
  state.companies.push({
    id: "old",
    name: "Operadora anterior",
    active: false,
  });
  state.trips[0].companyId = "old";
  state.trips[0].stage = "HISTORICO";
  state.trips[0].historical = true;
  state.vehicles[0].active = false;
  state.vehicles[0].capacity = 0;
  state.rolePermissions.find(
    (config) => config.role === "SUPERVISOR",
  )!.permisos = [];
  const normalized = normalizeState(state);
  assert.equal(normalized.trips[0].companyId, "old");
  assert.equal(normalized.vehicles[0].active, false);
  assert.equal(normalized.vehicles[0].capacity, 0);
  assert.deepEqual(
    normalized.rolePermissions.find((config) => config.role === "SUPERVISOR")!
      .permisos,
    [],
  );
  assert.equal(isActiveTrip(normalized.trips[0]), false);
  assert.equal(isActiveTrip({ stage: "CANCELADO" }), false);
  assert.equal(isActiveTrip({ stage: "EN_RUTA", historical: true }), false);
  assert.equal(isActiveTrip({ stage: "EN_RUTA" }), true);
});
test("colecciones inválidas no se reemplazan silenciosamente", () => {
  assert.throws(
    () => normalizeState({ ...legacy(), payments: {} }),
    /payments/,
  );
});
test("actualiza sólo el antiguo permiso supervisor por defecto", () => {
  const state = normalizeState(legacy());
  const supervisor = state.rolePermissions.find(
    (config) => config.role === "SUPERVISOR",
  )!;
  supervisor.permisos = supervisor.permisos.filter(
    (permission) =>
      permission !== "empresas:leer" && permission !== "arrastres:leer",
  );
  const upgraded = normalizeState(state);
  assert.ok(
    upgraded.rolePermissions
      .find((config) => config.role === "SUPERVISOR")!
      .permisos.includes("empresas:leer"),
  );
  supervisor.updatedBy = "admin-user";
  assert.deepEqual(
    normalizeState(state).rolePermissions.find(
      (config) => config.role === "SUPERVISOR",
    )!.permisos,
    supervisor.permisos,
  );
});
test("JSON guarda copia v1 y rechaza eliminar historia o reescribir auditoría", async () => {
  const dir = await mkdtemp(join(tmpdir(), "ruta-migration-"));
  const repo = new JsonRepository(dir);
  try {
    const original = JSON.stringify(legacy());
    await writeFile(join(dir, "store.json"), original);
    await repo.initialize(async () => {
      throw new Error("no reseed");
    });
    const backups = (await readdir(dir)).filter((name) =>
      name.startsWith("store.v1."),
    );
    assert.equal(backups.length, 1);
    assert.equal(await readFile(join(dir, backups[0]), "utf8"), original);
    await assert.rejects(
      repo.mutate((state) => {
        state.vehicles = [];
      }),
      /No se permite eliminar/,
    );
    await assert.rejects(
      repo.mutate((state) => {
        state.audit[0].detail = "alterado";
      }),
      /inmutable/,
    );
    await assert.rejects(
      repo.mutate((state) => {
        state.trips[0].events = [];
      }),
      /inmutables/,
    );
    await repo.mutate((state) => {
      state.vehicles[0].active = false;
    });
    assert.equal((await repo.read()).vehicles[0].active, false);
    assert.equal((await repo.read()).audit[0].detail, "Original");
  } finally {
    await repo.close();
    await rm(dir, { recursive: true, force: true });
  }
});
