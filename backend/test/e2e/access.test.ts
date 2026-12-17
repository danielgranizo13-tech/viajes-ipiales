import test from "node:test";
import assert from "node:assert/strict";
import {
  ROLES,
  can,
  permisosPorRol,
  type Permiso,
  type Role,
} from "@transporte/shared";
import { apiHarness } from "../fixtures/api-harness";

test("Matriz HTTP de cuatro roles, proyecciones y permisos editables", async (t) => {
  const h = await apiHarness();
  const tokens = {} as Record<Role, string>;
  try {
    for (const role of ROLES) {
      const login = await h.api("/auth/login", "POST", {
        email: `${role.toLowerCase()}@ruta.local`,
        password: "RutaDemo2026!",
      });
      assert.equal(login.status, 200);
      tokens[role] = login.data.token;
      assert.deepEqual(login.data.user.permisos, [...permisosPorRol[role]]);
      assert.ok(login.data.user.lastLoginAt);
    }
    const cases: {
      path: string;
      permission: Permiso;
      method?: string;
      allowed?: number;
    }[] = [
      { path: "/trips", permission: "viajes:leer" },
      { path: "/vehicles", permission: "vehiculos:leer" },
      { path: "/drivers", permission: "conductores:leer" },
      { path: "/routes", permission: "rutas:leer" },
      { path: "/availability", permission: "disponibilidad:leer" },
      { path: "/accounting/trips", permission: "contabilidad:leer" },
      { path: "/reports", permission: "reportes:leer" },
      { path: "/reports/export", permission: "reportes:exportar" },
      { path: "/reports/excel", permission: "reportes:exportar" },
      { path: "/reports/summary", permission: "reportes:resumen" },
      { path: "/users", permission: "usuarios:leer" },
      { path: "/roles", permission: "roles:leer" },
      { path: "/audit", permission: "auditoria:leer" },
      { path: "/roles/SUPERVISOR/permisos", permission: "roles:leer" },
      { path: "/companies", permission: "empresas:leer" },
      { path: "/trailers", permission: "arrastres:leer" },
      { path: "/alerts", permission: "alertas:leer" },
      { path: "/documents", permission: "documentos:leer" },
      {
        path: "/documents/missing/download",
        permission: "documentos:descargar",
        allowed: 404,
      },
      { path: "/import/history", permission: "importacion:ejecutar" },
      {
        path: "/import/missing",
        permission: "importacion:ejecutar",
        allowed: 404,
      },
      { path: "/reports/pdf", permission: "reportes:exportar" },
      {
        path: "/accounting/trips/missing/ledger",
        permission: "contabilidad:leer",
        allowed: 404,
      },
      {
        path: "/trips",
        method: "POST",
        permission: "viajes:crear",
        allowed: 400,
      },
      {
        path: "/trips/missing/events",
        method: "POST",
        permission: "viajes:eventos",
        allowed: 400,
      },
      {
        path: "/trips/missing/incident",
        method: "POST",
        permission: "viajes:incidentes",
        allowed: 400,
      },
      {
        path: "/trips/missing/estimate",
        method: "PATCH",
        permission: "viajes:estimacion",
        allowed: 400,
      },
      {
        path: "/trips/missing/accounting",
        method: "PATCH",
        permission: "contabilidad:editar",
        allowed: 400,
      },
      {
        path: "/trips/missing/reopen-accounting",
        method: "POST",
        permission: "contabilidad:reabrir",
        allowed: 400,
      },
      {
        path: "/trips/missing/cancel",
        method: "POST",
        permission: "viajes:cancelar",
        allowed: 400,
      },
      {
        path: "/trips/missing/reassign",
        method: "POST",
        permission: "viajes:reasignar",
        allowed: 400,
      },
      {
        path: "/vehicles",
        method: "POST",
        permission: "vehiculos:crear",
        allowed: 400,
      },
      {
        path: "/vehicles/missing",
        method: "PATCH",
        permission: "vehiculos:editar",
        allowed: 400,
      },
      {
        path: "/drivers",
        method: "POST",
        permission: "conductores:crear",
        allowed: 400,
      },
      {
        path: "/drivers/missing",
        method: "PATCH",
        permission: "conductores:editar",
        allowed: 400,
      },
      {
        path: "/routes",
        method: "POST",
        permission: "rutas:crear",
        allowed: 400,
      },
      {
        path: "/routes/missing",
        method: "PATCH",
        permission: "rutas:editar",
        allowed: 400,
      },
      {
        path: "/companies",
        method: "POST",
        permission: "empresas:crear",
        allowed: 400,
      },
      {
        path: "/companies/missing",
        method: "PATCH",
        permission: "empresas:editar",
        allowed: 400,
      },
      {
        path: "/trailers",
        method: "POST",
        permission: "arrastres:crear",
        allowed: 400,
      },
      {
        path: "/trailers/missing",
        method: "PATCH",
        permission: "arrastres:editar",
        allowed: 400,
      },
      {
        path: "/documents",
        method: "POST",
        permission: "documentos:crear",
        allowed: 400,
      },
      {
        path: "/documents/missing",
        method: "PATCH",
        permission: "documentos:editar",
        allowed: 400,
      },
      {
        path: "/import/preview",
        method: "POST",
        permission: "importacion:ejecutar",
        allowed: 400,
      },
      {
        path: "/import/confirm",
        method: "POST",
        permission: "importacion:ejecutar",
        allowed: 400,
      },
      {
        path: "/users",
        method: "POST",
        permission: "usuarios:crear",
        allowed: 400,
      },
      {
        path: "/users/missing",
        method: "PATCH",
        permission: "usuarios:editar",
        allowed: 400,
      },
      {
        path: "/users/missing/recovery",
        method: "POST",
        permission: "usuarios:editar",
        allowed: 400,
      },
      {
        path: "/users/missing/totp/reset",
        method: "POST",
        permission: "usuarios:editar",
        allowed: 400,
      },
      {
        path: "/roles/SUPERVISOR/permisos",
        method: "PUT",
        permission: "roles:editar",
        allowed: 400,
      },
      {
        path: "/accounting/trips/missing/invoices",
        method: "POST",
        permission: "contabilidad:facturas",
        allowed: 400,
      },
      {
        path: "/accounting/trips/missing/ledger/initialize",
        method: "POST",
        permission: "contabilidad:facturas",
        allowed: 400,
      },
      {
        path: "/accounting/trips/missing/payments",
        method: "POST",
        permission: "contabilidad:pagos",
        allowed: 400,
      },
      {
        path: "/accounting/trips/missing/expenses",
        method: "POST",
        permission: "contabilidad:gastos",
        allowed: 400,
      },
      {
        path: "/accounting/trips/missing/payments/missing/reconcile",
        method: "PATCH",
        permission: "contabilidad:conciliar",
        allowed: 400,
      },
      {
        path: "/accounting/trips/missing/invoices/missing",
        method: "DELETE",
        permission: "contabilidad:facturas",
        allowed: 404,
      },
    ];
    for (const role of ROLES)
      await t.test(`Matriz ${role}`, async () => {
        for (const item of cases) {
          const result = await h.api(
            item.path,
            item.method ?? "GET",
            item.method ? {} : undefined,
            tokens[role],
          );
          assert.equal(
            result.status,
            can(permisosPorRol[role], item.permission)
              ? (item.allowed ?? 200)
              : 403,
            `${role}: ${item.method ?? "GET"} ${item.path}`,
          );
        }
        assert.equal(
          (await h.api("/bootstrap", "GET", undefined, tokens[role])).status,
          410,
        );
        assert.equal(
          (await h.api("/auth/me", "GET", undefined, tokens[role])).status,
          200,
        );
        assert.equal(
          (await h.api("/auth/security", "GET", undefined, tokens[role]))
            .status,
          200,
        );
        assert.equal(
          (
            await h.api(
              "/auth/sessions/missing",
              "DELETE",
              undefined,
              tokens[role],
            )
          ).status,
          404,
        );
        for (const path of [
          "/auth/password",
          "/auth/totp/setup",
          "/auth/totp/confirm",
          "/auth/totp/disable",
        ])
          assert.equal(
            (await h.api(path, "POST", {}, tokens[role])).status,
            400,
          );
        assert.equal(
          (await h.api("/auth/totp/setup", "DELETE", undefined, tokens[role]))
            .status,
          200,
        );
        const dashboard = await h.api(
          "/dashboard",
          "GET",
          undefined,
          tokens[role],
        );
        assert.equal(dashboard.status, 200);
        assert.equal(
          Boolean(dashboard.data.views.operativo),
          can(permisosPorRol[role], "dashboard:operativo"),
        );
        assert.equal(
          Boolean(dashboard.data.views.financiero),
          can(permisosPorRol[role], "dashboard:financiero"),
        );
        assert.equal(
          Boolean(dashboard.data.views.ejecutivo),
          can(permisosPorRol[role], "dashboard:ejecutivo"),
        );
      });
    await t.test(
      "proyecciones financieras y ejecutivas no contienen datos de flota",
      async () => {
        const forbidden =
          /"(?:vehicleId|driverId|plate|phone|events|userName|vehicle|driver|passwordHash|tokenHash)"/;
        for (const path of ["/accounting/trips", "/reports"])
          assert.doesNotMatch(
            JSON.stringify(
              (await h.api(path, "GET", undefined, tokens.CONTADOR)).data,
            ),
            forbidden,
          );
        const summary = (
          await h.api("/reports/summary", "GET", undefined, tokens.GERENCIA)
        ).data;
        assert.doesNotMatch(JSON.stringify(summary), forbidden);
        assert.equal(summary.records, undefined);
        assert.equal(summary.trips, undefined);
        const csv = (
          await h.api("/reports/export", "GET", undefined, tokens.CONTADOR)
        ).data;
        assert.doesNotMatch(csv.split(/\r?\n/)[0], /Placa|Conductor|Teléfono/);
        const trips = (await h.api("/trips", "GET", undefined, tokens.ADMIN))
          .data;
        assert.ok(trips.every((trip: any) => !trip.accounting));
      },
    );
    await t.test(
      "cambio de permisos se aplica a la sesión existente y respeta límites",
      async () => {
        const current = (
          await h.api(
            "/roles/SUPERVISOR/permisos",
            "GET",
            undefined,
            tokens.ADMIN,
          )
        ).data;
        const next = current.permisos.filter(
          (permission: string) => permission !== "viajes:crear",
        );
        assert.equal(
          (
            await h.api(
              "/roles/SUPERVISOR/permisos",
              "PUT",
              {
                permisos: next,
                motivo: "Retirar temporalmente la planificación",
              },
              tokens.ADMIN,
            )
          ).status,
          200,
        );
        assert.equal(
          (await h.api("/trips", "POST", {}, tokens.SUPERVISOR)).status,
          403,
        );
        assert.ok(
          !(
            await h.api("/auth/me", "GET", undefined, tokens.SUPERVISOR)
          ).data.permisos.includes("viajes:crear"),
        );
        assert.equal(
          (
            await h.api(
              "/roles/GERENCIA/permisos",
              "PUT",
              {
                permisos: ["reportes:exportar"],
                motivo: "Intento de ampliar permisos sensibles",
              },
              tokens.ADMIN,
            )
          ).status,
          400,
        );
        assert.equal(
          (
            await h.api(
              "/roles/CONTADOR/permisos",
              "PUT",
              {
                permisos: ["vehiculos:leer"],
                motivo: "Intento de consultar datos de flota",
              },
              tokens.ADMIN,
            )
          ).status,
          400,
        );
        assert.equal(
          (
            await h.api(
              "/roles/ADMIN/permisos",
              "PUT",
              {
                permisos: [],
                motivo: "Intento de eliminar gestión administrativa",
              },
              tokens.ADMIN,
            )
          ).status,
          400,
        );
        assert.equal(
          (
            await h.api(
              "/roles/SUPERVISOR/permisos",
              "PUT",
              {
                permisos: current.permisos,
                motivo: "Restaurar planificación autorizada",
              },
              tokens.ADMIN,
            )
          ).status,
          200,
        );
      },
    );
    await t.test(
      "auditoría registra acceso y denegaciones sin credenciales",
      async () => {
        await h.api("/auth/login", "POST", {
          email: "ausente@ruta.local",
          password: "incorrecta",
        });
        const logs = (await h.api("/audit", "GET", undefined, tokens.ADMIN))
          .data;
        for (const action of [
          "LOGIN_SUCCESS",
          "LOGIN_FAILURE",
          "ACCESS_DENIED",
          "PERMISOS_ROL_ACTUALIZADOS",
        ])
          assert.ok(
            logs.some((entry: any) => entry.action === action),
            action,
          );
        const serialized = JSON.stringify(logs);
        for (const token of Object.values(tokens))
          assert.ok(!serialized.includes(token));
        assert.ok(!serialized.includes("RutaDemo2026!"));
      },
    );
    await t.test("cada rol puede cerrar su propia sesión", async () => {
      for (const role of ROLES) {
        assert.equal(
          (await h.api("/auth/logout", "POST", undefined, tokens[role])).status,
          204,
        );
        assert.equal(
          (await h.api("/auth/me", "GET", undefined, tokens[role])).status,
          401,
        );
      }
    });
  } finally {
    await h.close();
  }
});
