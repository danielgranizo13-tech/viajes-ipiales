import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve, sep } from "node:path";
import { AddressInfo } from "node:net";
import { createApp } from "../../src/app";
import { OPERATIONAL_STAGES } from "../../src/domain/types";

test("API local: autorización, reglas, auditoría, persistencia y cierre", async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "ruta-api-test-"));
  const oldDb = process.env.DATABASE_URL;
  const oldDir = process.env.APP_DATA_DIR;
  const oldSeed = process.env.SEED_DEMO;
  delete process.env.DATABASE_URL;
  process.env.APP_DATA_DIR = directory;
  process.env.SEED_DEMO = "true";
  let app = await createApp(true);
  await app.listen(0, "127.0.0.1");
  let base = `http://127.0.0.1:${(app.getHttpServer().address() as AddressInfo).port}/api`;
  const api = async (
    path: string,
    method = "GET",
    body?: unknown,
    token?: string,
  ) => {
    const response = await fetch(base + path, {
      method,
      headers: {
        ...(body ? { "Content-Type": "application/json" } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const text = await response.text();
    return {
      status: response.status,
      data:
        response.headers.get("content-type")?.includes("json") && text
          ? JSON.parse(text)
          : text,
    };
  };
  const login = async (email: string) => {
    const r = await api("/auth/login", "POST", {
      email,
      password: "RutaDemo2026!",
    });
    assert.equal(r.status, 200);
    return r.data.token as string;
  };
  let admin = "",
    supervisor = "",
    accountant = "",
    tripId = "",
    driverId = "",
    vehicleId = "",
    routeId = "";
  try {
    await t.test(
      "salud pública, sesión requerida y errores sin detalles internos",
      async () => {
        assert.deepEqual((await api("/health")).data, {
          status: "ok",
          storage: "local-json",
        });
        assert.equal((await api("/bootstrap")).status, 401);
        const invalid = await api("/auth/login", "POST", {
          email: "admin@ruta.local",
          password: "incorrecta",
        });
        assert.equal(invalid.status, 401);
        assert.match(invalid.data.message, /incorrectos/);
      },
    );
    await t.test(
      "JSON malformado devuelve 400 y payload excesivo devuelve 413",
      async () => {
        const invalid = await fetch(base + "/auth/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: '{"email":',
        });
        assert.equal(invalid.status, 400);
        assert.equal(
          (await invalid.json()).message,
          "El cuerpo de la solicitud debe contener JSON válido.",
        );
        const large = await api("/auth/login", "POST", {
          email: "admin@ruta.local",
          password: "x".repeat(110000),
        });
        assert.equal(large.status, 413);
        assert.equal(
          large.data.message,
          "La solicitud supera el tamaño máximo permitido de 100 KB.",
        );
      },
    );
    await t.test(
      "sesiones de tres roles y ausencia de hashes en toda respuesta",
      async () => {
        admin = await login("admin@ruta.local");
        supervisor = await login("supervisor@ruta.local");
        accountant = await login("contador@ruta.local");
        const r = await api("/trips", "GET", undefined, admin);
        assert.equal(r.status, 200);
        assert.equal(
          (await api("/vehicles", "GET", undefined, admin)).data.length,
          12,
        );
        assert.equal(r.data.length, 9);
        assert.doesNotMatch(JSON.stringify(r.data), /passwordHash|scrypt:/);
        assert.equal(
          (await api("/auth/me", "GET", undefined, supervisor)).data.role,
          "SUPERVISOR",
        );
      },
    );
    await t.test(
      "supervisor no recibe contabilidad; roles no pueden escalar permisos",
      async () => {
        const s = await api("/trips", "GET", undefined, supervisor);
        assert.ok(s.data.every((trip: any) => !("accounting" in trip)));
        assert.equal(
          (await api("/bootstrap", "GET", undefined, supervisor)).status,
          410,
        );
        assert.equal(
          (await api("/reports/export", "GET", undefined, supervisor)).status,
          403,
        );
        assert.equal(
          (
            await api(
              "/vehicles",
              "POST",
              { plate: "X", company: "Y", capacity: 20 },
              supervisor,
            )
          ).status,
          403,
        );
        assert.equal((await api("/trips", "POST", {}, accountant)).status, 403);
      },
    );
    await t.test(
      "validación estricta impide mass assignment y entradas inválidas",
      async () => {
        assert.equal(
          (
            await api(
              "/vehicles",
              "POST",
              {
                plate: "TEST-1",
                company: "Demo",
                capacity: 30,
                blocked: false,
              },
              admin,
            )
          ).status,
          400,
        );
        assert.equal(
          (
            await api(
              "/vehicles",
              "POST",
              { plate: "TEST-1", company: "Demo", capacity: -1 },
              admin,
            )
          ).status,
          400,
        );
        assert.equal(
          (
            await api(
              "/vehicles",
              "POST",
              { plate: "TEST-1", company: "x".repeat(151), capacity: 30 },
              admin,
            )
          ).status,
          400,
        );
        assert.equal(
          (
            await api(
              "/routes",
              "POST",
              {
                name: "Corta",
                origin: "Quito",
                destination: "Ipiales",
                country: "Colombia",
                cycleDays: 1,
                yellowHours: 48,
              },
              admin,
            )
          ).status,
          400,
        );
      },
    );
    await t.test("catálogos y duplicados de placa normalizados", async () => {
      const v = await api(
        "/vehicles",
        "POST",
        { plate: "test-1", company: "Pruebas", capacity: 30 },
        admin,
      );
      assert.equal(v.status, 201);
      vehicleId = v.data.id;
      assert.equal(
        (
          await api(
            "/vehicles",
            "POST",
            { plate: "TEST1", company: "Pruebas", capacity: 30 },
            admin,
          )
        ).status,
        409,
      );
      const d = await api(
        "/drivers",
        "POST",
        { name: "Conductor prueba", company: "Pruebas", phone: "000000" },
        admin,
      );
      driverId = d.data.id;
      const r = await api(
        "/routes",
        "POST",
        {
          name: "Ruta prueba",
          origin: "Quito",
          destination: "Ipiales",
          country: "Colombia",
          cycleDays: 9,
          yellowHours: 48,
        },
        admin,
      );
      assert.equal(r.status, 201);
      routeId = r.data.id;
    });
    await t.test(
      "dos altas concurrentes no reservan el mismo vehículo",
      async () => {
        const body = {
          vehicleId,
          driverId,
          routeId,
          departureAt: new Date(Date.now() + 3600000).toISOString(),
          cargo: "Carga demo",
          client: "Cliente demo",
        };
        const results = await Promise.all([
          api("/trips", "POST", body, supervisor),
          api("/trips", "POST", body, supervisor),
        ]);
        assert.deepEqual(results.map((r) => r.status).sort(), [201, 409]);
        tripId = results.find((r) => r.status === 201)!.data.id;
        assert.equal(
          results.find((r) => r.status === 201)!.data.accounting,
          undefined,
        );
      },
    );
    await t.test(
      "también impide asignar conductor ocupado a otro vehículo",
      async () => {
        const v = await api(
          "/vehicles",
          "POST",
          { plate: "TEST-2", company: "Pruebas", capacity: 30 },
          admin,
        );
        assert.equal(
          (
            await api(
              "/trips",
              "POST",
              {
                vehicleId: v.data.id,
                driverId,
                routeId,
                departureAt: new Date().toISOString(),
                cargo: "Carga",
                client: "Cliente",
              },
              supervisor,
            )
          ).status,
          409,
        );
      },
    );
    await t.test(
      "etapas consecutivas, permisos y bloqueos obligatorios",
      async () => {
        assert.equal(
          (
            await api(
              `/trips/${tripId}/events`,
              "POST",
              { stage: "DISPONIBLE", note: "Salto" },
              supervisor,
            )
          ).status,
          409,
        );
        assert.equal(
          (
            await api(
              `/trips/${tripId}/events`,
              "POST",
              { stage: "CARGANDO", note: "Carga" },
              accountant,
            )
          ).status,
          403,
        );
        assert.equal(
          (
            await api(
              `/trips/${tripId}/incident`,
              "POST",
              { blocked: true, note: "Revisión mecánica" },
              supervisor,
            )
          ).status,
          201,
        );
        assert.equal(
          (
            await api(
              `/trips/${tripId}/events`,
              "POST",
              { stage: "CARGANDO", note: "Carga" },
              supervisor,
            )
          ).status,
          409,
        );
        assert.equal(
          (
            await api(
              `/trips/${tripId}/incident`,
              "POST",
              { blocked: false, note: "Revisión completada" },
              supervisor,
            )
          ).status,
          201,
        );
      },
    );
    await t.test(
      "pronóstico explícito queda auditado y no modifica la etapa",
      async () => {
        const date = new Date(Date.now() + 24 * 3600000).toISOString();
        const r = await api(
          `/trips/${tripId}/estimate`,
          "PATCH",
          { estimatedAvailableAt: date, note: "Cita de descarga confirmada" },
          supervisor,
        );
        assert.equal(r.status, 200);
        assert.equal(r.data.stage, "PROGRAMADO");
        assert.equal(r.data.estimatedAvailableAt, date);
        assert.equal(
          (
            await api(
              `/trips/${tripId}/estimate`,
              "PATCH",
              { estimatedAvailableAt: "2020-01-01T00:00:00Z", note: "Pasado" },
              supervisor,
            )
          ).status,
          400,
        );
      },
    );
    await t.test(
      "ciclo carga-regreso-descanso libera sólo por confirmación final",
      async () => {
        let estimate = "";
        for (const stage of OPERATIONAL_STAGES.slice(1)) {
          const r = await api(
            `/trips/${tripId}/events`,
            "POST",
            { stage, note: `Confirmación ${stage}` },
            supervisor,
          );
          assert.equal(r.status, 201);
          assert.equal(r.data.stage, stage);
          if (stage === "CARGANDO") estimate = r.data.estimatedAvailableAt;
          if (stage !== "CARGANDO" && stage !== "DISPONIBLE")
            assert.equal(r.data.estimatedAvailableAt, estimate);
          const available = await api(
            "/availability",
            "GET",
            undefined,
            supervisor,
          );
          const row = available.data.find(
            (v: any) => v.vehicle.id === vehicleId,
          );
          assert.equal(row.color, stage === "DISPONIBLE" ? "verde" : "rojo");
        }
        assert.equal(
          (
            await api(
              `/trips/${tripId}/estimate`,
              "PATCH",
              {
                estimatedAvailableAt: new Date(
                  Date.now() + 3600000,
                ).toISOString(),
                note: "Cerrado",
              },
              supervisor,
            )
          ).status,
          409,
        );
      },
    );
    await t.test(
      "contabilidad valida montos y requisitos de cierre",
      async () => {
        assert.equal(
          (
            await api(
              `/trips/${tripId}/accounting`,
              "PATCH",
              { freight: 2000 },
              supervisor,
            )
          ).status,
          403,
        );
        assert.equal(
          (
            await api(
              `/trips/${tripId}/accounting`,
              "PATCH",
              { freight: -1 },
              accountant,
            )
          ).status,
          400,
        );
        assert.equal(
          (
            await api(
              `/trips/${tripId}/accounting`,
              "PATCH",
              { freight: 1.001 },
              accountant,
            )
          ).status,
          400,
        );
        assert.equal(
          (
            await api(
              `/trips/${tripId}/accounting`,
              "PATCH",
              { closed: true },
              accountant,
            )
          ).status,
          400,
        );
        assert.equal(
          (
            await api(
              `/trips/${tripId}/accounting`,
              "PATCH",
              { advance: 500, cost: 10, fuel: 10 },
              accountant,
            )
          ).status,
          400,
        );
        const r = await api(
          `/trips/${tripId}/accounting`,
          "PATCH",
          {
            freight: 2500,
            cost: 1900,
            fuel: 150,
            advance: 300,
            invoice: "PRUEBA-123",
            closed: true,
          },
          accountant,
        );
        assert.equal(r.status, 200);
        assert.equal(r.data.accounting.closed, true);
      },
    );
    await t.test(
      "cierre inmutable y reapertura administrativa con motivo",
      async () => {
        assert.equal(
          (
            await api(
              `/trips/${tripId}/accounting`,
              "PATCH",
              { cost: 1 },
              accountant,
            )
          ).status,
          409,
        );
        assert.equal(
          (
            await api(
              `/trips/${tripId}/reopen-accounting`,
              "POST",
              { note: "Corrección" },
              accountant,
            )
          ).status,
          403,
        );
        assert.equal(
          (
            await api(
              `/trips/${tripId}/reopen-accounting`,
              "POST",
              { note: "" },
              admin,
            )
          ).status,
          400,
        );
        assert.equal(
          (
            await api(
              `/trips/${tripId}/reopen-accounting`,
              "POST",
              { note: "Corrección documentada del costo" },
              admin,
            )
          ).status,
          201,
        );
      },
    );
    await t.test(
      "auditoría financiera no se filtra al supervisor y CSV neutraliza fórmulas",
      async () => {
        await api(
          `/trips/${tripId}/accounting`,
          "PATCH",
          { invoice: "=SUM(1,2)" },
          accountant,
        );
        const s = await api("/trips", "GET", undefined, supervisor);
        assert.equal(
          (await api("/audit", "GET", undefined, supervisor)).status,
          403,
        );
        assert.doesNotMatch(JSON.stringify(s.data), /PRUEBA-123|=SUM/);
        const csv = await api("/reports/export", "GET", undefined, accountant);
        assert.equal(csv.status, 200);
        assert.match(csv.data, /'=SUM\(1,2\)/);
      },
    );
    await t.test(
      "gestión de usuarios conserva un administrador y revoca cuenta desactivada",
      async () => {
        const initial = (await api("/auth/me", "GET", undefined, admin)).data;
        assert.equal(
          (await api(`/users/${initial.id}`, "PATCH", { active: false }, admin))
            .status,
          409,
        );
        const u = await api(
          "/users",
          "POST",
          {
            name: "Consulta prueba",
            email: "prueba@ruta.local",
            password: "RutaDemo2026!",
            role: "SUPERVISOR",
          },
          admin,
        );
        assert.equal(u.status, 201);
        assert.equal(
          (
            await api(
              "/users",
              "POST",
              {
                name: "Duplicado",
                email: "PRUEBA@RUTA.LOCAL",
                password: "RutaDemo2026!",
                role: "SUPERVISOR",
              },
              admin,
            )
          ).status,
          409,
        );
        const token = await login("prueba@ruta.local");
        assert.equal(
          (await api(`/users/${u.data.id}`, "PATCH", { active: false }, admin))
            .status,
          200,
        );
        assert.equal(
          (await api("/auth/me", "GET", undefined, token)).status,
          401,
        );
      },
    );
    await t.test(
      "reinicio conserva datos y contraseñas sólo como hashes",
      async () => {
        await app.close();
        const persisted = JSON.parse(
          await readFile(join(directory, "store.json"), "utf8"),
        );
        assert.equal(
          persisted.trips.find((v: any) => v.id === tripId).stage,
          "DISPONIBLE",
        );
        assert.ok(
          persisted.users.every((u: any) =>
            u.passwordHash.startsWith("scrypt:"),
          ),
        );
        assert.doesNotMatch(JSON.stringify(persisted), /RutaDemo2026!/);
        app = await createApp(true);
        await app.listen(0, "127.0.0.1");
        base = `http://127.0.0.1:${(app.getHttpServer().address() as AddressInfo).port}/api`;
        assert.equal(
          (await api("/auth/me", "GET", undefined, admin)).status,
          200,
        );
        admin = await login("admin@ruta.local");
        const data = (await api("/accounting/trips", "GET", undefined, admin))
          .data;
        assert.equal(
          data.find((v: any) => v.id === tripId).accounting.invoice,
          "=SUM(1,2)",
        );
      },
    );
    await t.test(
      "logout revoca sesión y login limita intentos de fuerza bruta",
      async () => {
        assert.equal(
          (await api("/auth/logout", "POST", undefined, admin)).status,
          204,
        );
        assert.equal(
          (await api("/auth/me", "GET", undefined, admin)).status,
          401,
        );
        for (let i = 0; i < 10; i++)
          assert.equal(
            (
              await api("/auth/login", "POST", {
                email: "ausente@ruta.local",
                password: "incorrecta",
              })
            ).status,
            401,
          );
        assert.equal(
          (
            await api("/auth/login", "POST", {
              email: "ausente@ruta.local",
              password: "incorrecta",
            })
          ).status,
          429,
        );
      },
    );
  } finally {
    await app.close();
    if (oldDb === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = oldDb;
    if (oldDir === undefined) delete process.env.APP_DATA_DIR;
    else process.env.APP_DATA_DIR = oldDir;
    if (oldSeed === undefined) delete process.env.SEED_DEMO;
    else process.env.SEED_DEMO = oldSeed;
    assert.ok(resolve(directory).startsWith(resolve(tmpdir()) + sep));
    await rm(directory, { recursive: true, force: true });
  }
});
