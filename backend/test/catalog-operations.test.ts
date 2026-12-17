import "reflect-metadata";
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { permisos } from "@transporte/shared";
import { JsonRepository } from "../src/database/json.repository";
import { StoreService } from "../src/database/store.service";
import { normalizeState } from "../src/domain/state-migration";
import { User } from "../src/domain/types";
import { EmpresasService } from "../src/modules/maestros/empresas/empresas.service";
import { ArrastresService } from "../src/modules/maestros/arrastres/arrastres.service";
import { VehiculosService } from "../src/modules/maestros/vehiculos/vehiculos.service";
import { ConductoresService } from "../src/modules/maestros/conductores/conductores.service";
import { RutasService } from "../src/modules/maestros/rutas/rutas.service";
import { ViajesService } from "../src/modules/viajes/viajes.service";
import { cancelTripSchema } from "../src/modules/viajes/dto/manage-viaje.dto";

test("catálogos y viajes: empresas, integridad, activación, reserva y cancelación", async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "ruta-catalog-test-"));
  const repository = new JsonRepository(directory);
  const admin: User = {
    id: randomUUID(),
    name: "Admin",
    email: "test@example.test",
    role: "ADMIN",
    permisos: [...permisos],
  };
  const store = { repository } as StoreService;
  const companies = new EmpresasService(store),
    trailers = new ArrastresService(store),
    vehicles = new VehiculosService(store),
    drivers = new ConductoresService(store),
    routes = new RutasService(store),
    trips = new ViajesService(store);
  try {
    await repository.initialize(async () =>
      normalizeState({
        schemaVersion: 1,
        users: [{ ...admin, passwordHash: "unused", active: true }],
        vehicles: [],
        drivers: [],
        routes: [],
        trips: [],
        audit: [],
      }),
    );
    const company = await companies.create(admin, { name: "Operadora" });
    const otherCompany = await companies.create(admin, {
      name: "Otra operadora",
    });
    const vehicle = await vehicles.createVehicle(admin, {
      plate: "ABC-001",
      companyId: company.id,
    });
    await t.test("el alta conjunta requiere ambos permisos y guarda los dos recursos o ninguno", async () => {
      const input = { plate: "PAR-001", name: "Patricia", phone: "0988888888", companyId: company.id };
      const before = await repository.read();
      await assert.rejects(vehicles.createWithDriver({ ...admin, permisos: ["vehiculos:crear"] }, input));
      await assert.rejects(vehicles.createWithDriver(admin, { ...input, phone: "abcde" }), /teléfono/);
      const failed = await repository.read();
      assert.deepEqual(failed.vehicles, before.vehicles);
      assert.deepEqual(failed.drivers, before.drivers);
      const pair = await vehicles.createWithDriver(admin, input);
      assert.equal(pair.vehicle.companyId, company.id);
      assert.equal(pair.driver.companyId, company.id);
      await assert.rejects(vehicles.createWithDriver(admin, input), /Ya existe/);
      const after = await repository.read();
      assert.equal(after.vehicles.find((v) => v.id === pair.vehicle.id)?.ownerDriverId, pair.driver.id);
      assert.equal(after.vehicles.length, before.vehicles.length + 1);
      assert.equal(after.drivers.length, before.drivers.length + 1);
    });
    const replacement = await vehicles.createVehicle(admin, {
      plate: "ABC-002",
      capacity: 40,
      companyId: otherCompany.id,
    });
    const third = await vehicles.createVehicle(admin, {
      plate: "ABC-003",
      capacity: 40,
      companyId: company.id,
    });
    const driver = await drivers.createDriver(admin, {
      name: "Ana",
      phone: "0991234567",
      companyId: company.id,
    });
    const secondDriver = await drivers.createDriver(admin, {
      name: "José",
      phone: "0991234568",
      companyId: company.id,
    });
    const thirdDriver = await drivers.createDriver(admin, {
      name: "Rosa",
      phone: "0991234569",
      companyId: company.id,
    });
    const route = await routes.createRoute(admin, {
      name: "Ruta",
      origin: "A",
      destination: "B",
      country: "Colombia",
      cycleDays: 9,
      yellowHours: 48,
    });
    const trailer = await trailers.create(admin, {
      plate: "REM-001",
      companyId: company.id,
    });
    await vehicles.pairDriver(admin, vehicle.id, { driverId: driver.id, reason: "Pareja de prueba inicial" });
    await vehicles.pairDriver(admin, replacement.id, { driverId: secondDriver.id, reason: "Pareja de prueba reemplazo" });
    await vehicles.pairDriver(admin, third.id, { driverId: thirdDriver.id, reason: "Pareja de prueba tercera unidad" });
    let tripId = "";
    await t.test("duplicados y permiso explícito", async () => {
      await assert.rejects(
        companies.create(admin, { name: " operadora " }),
        /Ya existe/,
      );
      await assert.rejects(
        vehicles.createVehicle(admin, {
          plate: "ABC001",
          capacity: 30,
          companyId: company.id,
        }),
        /Ya existe/,
      );
      await assert.rejects(
        companies.list({ ...admin, permisos: [] }),
        /permiso/,
      );
      await assert.rejects(
        vehicles.createVehicle(
          { ...admin, permisos: ["vehiculos:crear"] },
          { plate: "DENIED", capacity: 30, company: "Empresa no autorizada" },
        ),
        /permiso/,
      );
      assert.equal(
        (await repository.read()).companies.some(
          (item) => item.name === "Empresa no autorizada",
        ),
        false,
      );
    });
    await t.test(
      "arrastre reservado y catálogos en uso no se pueden editar",
      async () => {
        const trip = await trips.createTrip(admin, {
          vehicleId: vehicle.id,
          driverId: driver.id,
          routeId: route.id,
          trailerId: trailer.id,
          departureAt: new Date().toISOString(),
          cargo: "Carga",
          client: "Cliente",
        });
        tripId = trip.id;
        await assert.rejects(
          trips.createTrip(admin, {
            vehicleId: third.id,
            driverId: thirdDriver.id,
            routeId: route.id,
            trailerId: trailer.id,
            departureAt: new Date().toISOString(),
            cargo: "Carga",
            client: "Cliente",
          }),
          /arrastre ya tiene/,
        );
        await assert.rejects(
          vehicles.update(admin, vehicle.id, { active: false }),
          /viaje activo/,
        );
        await assert.rejects(
          drivers.update(admin, driver.id, { name: "Otro nombre" }),
          /viaje activo/,
        );
        await assert.rejects(
          routes.update(admin, route.id, { cycleDays: 10 }),
          /viaje activo/,
        );
        await assert.rejects(
          companies.update(admin, company.id, { active: false }),
          /viajes activos/,
        );
      },
    );
    await t.test(
      "reasignación audita los recursos y conserva eventos anteriores",
      async () => {
        const before = (await repository.read()).trips.find(
          (item) => item.id === tripId,
        )!;
        const reassigned = await trips.reassign(admin, tripId, {
          vehicleId: replacement.id,
          driverId: secondDriver.id,
          reason: "Cambio de unidad disponible",
        });
        assert.equal(reassigned.companyId, otherCompany.id);
        assert.equal(reassigned.vehicleId, replacement.id);
        assert.deepEqual(reassigned.events[0], before.events[0]);
        assert.equal(reassigned.events.length, 2);
        const entry = (await repository.read()).audit.find(
          (item) => item.action === "VIAJE_REASIGNADO",
        )!;
        assert.ok(
          entry.detail.includes(vehicle.id) &&
            entry.detail.includes(replacement.id),
        );
        await assert.rejects(
          trips.reassign(admin, tripId, {
            vehicleId: replacement.id,
            reason: "Sin cambio real",
          }),
          /diferente/,
        );
      },
    );
    await t.test(
      "cancelación conserva contabilidad y libera recursos",
      async () => {
        assert.equal(
          cancelTripSchema.safeParse({ reason: "no" }).success,
          false,
        );
        await repository.mutate((state) => {
          state.trips.find((item) => item.id === tripId)!.accounting.freight =
            500;
        });
        const cancelled = await trips.cancel(admin, tripId, {
          reason: "Cliente canceló la carga",
        });
        assert.equal(cancelled.stage, "CANCELADO");
        assert.equal(cancelled.cancellationReason, "Cliente canceló la carga");
        assert.equal(
          (await repository.read()).trips.find((item) => item.id === tripId)!
            .accounting.freight,
          500,
        );
        const next = await trips.createTrip(admin, {
          vehicleId: replacement.id,
          driverId: secondDriver.id,
          routeId: route.id,
          trailerId: trailer.id,
          departureAt: new Date().toISOString(),
          cargo: "Nueva carga",
          client: "Cliente",
        });
        tripId = next.id;
      },
    );
    await t.test(
      "iniciados, bloqueados y registros financieros impiden cancelar",
      async () => {
        await repository.mutate((state) => {
          state.trips.find((item) => item.id === tripId)!.blocked = true;
        });
        await assert.rejects(
          trips.cancel(admin, tripId, { reason: "Intento inválido" }),
          /bloqueo/,
        );
        await repository.mutate((state) => {
          const trip = state.trips.find((item) => item.id === tripId)!;
          trip.blocked = false;
          trip.stage = "CARGANDO";
        });
        await assert.rejects(
          trips.cancel(admin, tripId, { reason: "Intento inválido" }),
          /no han iniciado/,
        );
        await assert.rejects(
          trips.reassign(admin, tripId, {
            vehicleId: vehicle.id,
            reason: "Intento inválido",
          }),
          /no han iniciado/,
        );
        await repository.mutate((state) => {
          state.trips.find((item) => item.id === tripId)!.stage = "PROGRAMADO";
          state.invoices.push({
            id: randomUUID(),
            tripId,
            number: "I-1",
            currency: "USD",
            total: 1,
            issuedAt: new Date().toISOString(),
            status: "OPEN",
            note: "",
          });
        });
        await assert.rejects(
          trips.cancel(admin, tripId, { reason: "Intento inválido" }),
          /facturas/,
        );
      },
    );
    await t.test(
      "recursos históricos incompletos requieren datos al activarse",
      async () => {
        const incompleteId = randomUUID(),
          incompleteDriverId = randomUUID();
        await repository.mutate((state) => {
          state.vehicles.push({
            id: incompleteId,
            plate: "IMP-001",
            company: company.name,
            companyId: company.id,
            capacity: 0,
            active: false,
            blocked: false,
          });
          state.drivers.push({
            id: incompleteDriverId,
            name: "Histórico",
            phone: "",
            company: company.name,
            companyId: company.id,
            active: false,
          });
        });
        assert.equal((await vehicles.update(admin, incompleteId, { active: true })).active, true);
        await assert.rejects(
          drivers.update(admin, incompleteDriverId, { active: true }),
          /teléfono/,
        );
        assert.equal(
          (
            await drivers.update(admin, incompleteDriverId, {
              phone: "0999876543",
              active: true,
            })
          ).active,
          true,
        );
      },
    );
  } finally {
    await repository.close();
    await rm(directory, { recursive: true, force: true });
  }
});

test("pareja fija de flota: asignación única, autorizada y sin viajes activos", async () => {
  const directory = await mkdtemp(join(tmpdir(), "ruta-pairing-test-"));
  const repository = new JsonRepository(directory);
  const admin: User = { id: randomUUID(), name: "Admin", email: "a@test.test", role: "ADMIN", permisos: [...permisos] };
  const supervisor: User = { ...admin, id: randomUUID(), role: "SUPERVISOR", permisos: [...permisos] };
  const service = new VehiculosService({ repository } as StoreService);
  try {
    await repository.initialize(async () => normalizeState({
      schemaVersion: 1, users: [{ ...admin, passwordHash: "unused", active: true }],
      companies: [{ id: "company", name: "Operadora", active: true }],
      vehicles: [
        { id: "vehicle-1", plate: "ABC-001", company: "Operadora", companyId: "company", capacity: 0, active: true, blocked: false },
        { id: "vehicle-2", plate: "ABC-002", company: "Operadora", companyId: "company", capacity: 0, active: true, blocked: false },
      ],
      drivers: [
        { id: "driver-1", name: "Ana", phone: "0991234567", company: "Operadora", companyId: "company", active: true },
        { id: "driver-2", name: "Luis", phone: "0991234568", company: "Operadora", companyId: "company", active: true },
      ], routes: [], trips: [], audit: [],
    }));
    await service.pairDriver(admin, "vehicle-1", { driverId: "driver-1", reason: "Asignación inicial" });
    await assert.rejects(service.pairDriver(supervisor, "vehicle-2", { driverId: "driver-1", reason: "Duplicado" }), /conductor ya está vinculado/);
    await repository.mutate((state) => {
      state.trips.push({
        id: "trip-active", code: "TR-1", vehicleId: "vehicle-1", driverId: "driver-1",
        routeId: "route-1", departureAt: new Date().toISOString(), estimatedAvailableAt: new Date(Date.now() + 86400000).toISOString(),
        stage: "PROGRAMADO", cargo: "Carga", client: "Cliente", blocked: false, events: [],
        accounting: { freight: 0, cost: 0, fuel: 0, advance: 0, invoice: "", paid: false, closed: false },
      });
    });
    await assert.rejects(service.pairDriver(supervisor, "vehicle-1", { driverId: "driver-2", reason: "Reemplazo durante viaje" }), /viaje activo o reservado/);
    await repository.mutate((state) => {
      state.trips[0].stage = "CANCELADO";
      state.trips[0].historical = true;
    });
    await service.pairDriver(supervisor, "vehicle-1", { driverId: "driver-2", reason: "Reemplazo aprobado" });
    const state = await repository.read();
    assert.equal(state.vehicles.find((item) => item.id === "vehicle-1")?.ownerDriverId, "driver-2");
    assert.equal(state.trips.find((item) => item.id === "trip-active")?.driverId, "driver-1");
    assert.equal(state.audit.filter((item) => item.action === "PAREJA_FLOTA_ACTUALIZADA").length, 2);
    await assert.rejects(service.pairDriver({ ...admin, permisos: [] }, "vehicle-2", { driverId: "driver-1", reason: "Sin permiso" }), /permiso/);
  } finally {
    await repository.close();
    await rm(directory, { recursive: true, force: true });
  }
});
