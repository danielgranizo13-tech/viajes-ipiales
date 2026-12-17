import test from "node:test";
import assert from "node:assert/strict";
import ExcelJS from "exceljs";
import {
  ROLES,
  can,
  permisosPorRol,
  type Permiso,
  type Role,
} from "@transporte/shared";
import { apiHarness } from "../fixtures/api-harness";

test("Matriz de escrituras con datos válidos: operaciones, catálogos, documentos, importación y contabilidad", async (t) => {
  const h = await apiHarness();
  const tokens = {} as Record<Role, string>;
  try {
    for (const role of ROLES)
      tokens[role] = (
        await h.api("/auth/login", "POST", {
          email: `${role.toLowerCase()}@ruta.local`,
          password: "RutaDemo2026!",
        })
      ).data.token;
    const admin = tokens.ADMIN;
    const create = async (path: string, body: unknown) => {
      const result = await h.api(path, "POST", body, admin);
      assert.equal(
        result.status,
        201,
        `${path}: ${JSON.stringify(result.data)}`,
      );
      return result.data;
    };
    for (const role of ROLES)
      await t.test(`Escrituras ${role}`, async () => {
        const token = tokens[role];
        const attempt = async (
          path: string,
          method: string,
          body: unknown,
          permission: Permiso,
          success: number,
        ) => {
          const result = await h.api(path, method, body, token);
          assert.equal(
            result.status,
            can(permisosPorRol[role], permission) ? success : 403,
            `${role} ${method} ${path}: ${JSON.stringify(result.data)}`,
          );
          return result;
        };
        const creating = async (
          path: string,
          body: unknown,
          permission: Permiso,
        ) => {
          const result = await attempt(path, "POST", body, permission, 201);
          return result.status === 201 ? result.data : create(path, body);
        };
        const company = await creating(
          "/companies",
          { name: `Empresa de matriz ${role}`, ruc: `TEST-${role}` },
          "empresas:crear",
        );
        const vehicle = await creating(
          "/vehicles",
          {
            plate: `MAT-${role}-1`,
            company: company.name,
            companyId: company.id,
            capacity: 30,
          },
          "vehiculos:crear",
        );
        const driver = await creating(
          "/drivers",
          {
            name: `Conductor de matriz ${role}`,
            phone: "000000",
            company: company.name,
            companyId: company.id,
          },
          "conductores:crear",
        );
        const route = await creating(
          "/routes",
          {
            name: `Ruta matriz ${role}`,
            origin: "Quito",
            destination: "Ipiales",
            country: "Colombia",
            cycleDays: 9,
            yellowHours: 48,
          },
          "rutas:crear",
        );
        const trailer = await creating(
          "/trailers",
          { plate: `ARR-${role}`, companyId: company.id, capacity: 30 },
          "arrastres:crear",
        );
        await attempt(
          `/companies/${company.id}`,
          "PATCH",
          { ruc: `EDIT-${role}` },
          "empresas:editar",
          200,
        );
        await attempt(
          `/vehicles/${vehicle.id}`,
          "PATCH",
          { capacity: 32 },
          "vehiculos:editar",
          200,
        );
        await attempt(
          `/drivers/${driver.id}`,
          "PATCH",
          { phone: "000001" },
          "conductores:editar",
          200,
        );
        await attempt(
          `/routes/${route.id}`,
          "PATCH",
          { yellowHours: 36 },
          "rutas:editar",
          200,
        );
        await attempt(
          `/trailers/${trailer.id}`,
          "PATCH",
          { capacity: 32 },
          "arrastres:editar",
          200,
        );
        const user = await creating(
          "/users",
          {
            name: `Cuenta de matriz ${role}`,
            email: `matrix-${role.toLowerCase()}@ruta.local`,
            password: "CuentaTemporal2026!",
            role: "SUPERVISOR",
          },
          "usuarios:crear",
        );
        await attempt(
          `/users/${user.id}`,
          "PATCH",
          { name: `Cuenta editada ${role}` },
          "usuarios:editar",
          200,
        );
        await attempt(
          `/users/${user.id}/recovery`,
          "POST",
          { motivo: "Verificación de identidad de cuenta temporal" },
          "usuarios:editar",
          201,
        );
        const targetToken = (
          await h.api("/auth/login", "POST", {
            email: user.email,
            password: "CuentaTemporal2026!",
          })
        ).data.token;
        assert.equal(
          (
            await h.api(
              "/auth/totp/setup",
              "POST",
              { password: "CuentaTemporal2026!" },
              targetToken,
            )
          ).status,
          201,
        );
        await attempt(
          `/users/${user.id}/totp/reset`,
          "POST",
          {
            currentPassword: "RutaDemo2026!",
            motivo: "Identidad verificada de cuenta de pruebas",
          },
          "usuarios:editar",
          201,
        );
        await attempt(
          "/roles/SUPERVISOR/permisos",
          "PUT",
          {
            permisos: [...permisosPorRol.SUPERVISOR],
            motivo: "Confirmación de la configuración de prueba",
          },
          "roles:editar",
          200,
        );
        const trip = await creating(
          "/trips",
          {
            vehicleId: vehicle.id,
            driverId: driver.id,
            routeId: route.id,
            trailerId: trailer.id,
            departureAt: new Date().toISOString(),
            cargo: "Carga de prueba",
            client: "Cliente de prueba",
          },
          "viajes:crear",
        );
        const replacement = await create("/drivers", {
          name: `Relevo matriz ${role}`,
          phone: "000002",
          company: company.name,
          companyId: company.id,
        });
        await attempt(
          `/trips/${trip.id}/reassign`,
          "POST",
          {
            driverId: replacement.id,
            reason: "Cambio planificado de conductor",
          },
          "viajes:reasignar",
          201,
        );
        await attempt(
          `/trips/${trip.id}/estimate`,
          "PATCH",
          {
            estimatedAvailableAt: new Date(
              Date.now() + 10 * 86400000,
            ).toISOString(),
            note: "Fecha revisada por el supervisor",
          },
          "viajes:estimacion",
          200,
        );
        await attempt(
          `/trips/${trip.id}/incident`,
          "POST",
          { blocked: true, note: "Revisión mecánica preventiva" },
          "viajes:incidentes",
          201,
        );
        await attempt(
          `/trips/${trip.id}/incident`,
          "POST",
          { blocked: false, note: "Revisión mecánica completada" },
          "viajes:incidentes",
          201,
        );
        await attempt(
          `/trips/${trip.id}/events`,
          "POST",
          { stage: "CARGANDO", note: "Inicio de carga confirmado" },
          "viajes:eventos",
          201,
        );
        const cancelVehicle = await create("/vehicles", {
          plate: `CAN-${role}`,
          company: company.name,
          companyId: company.id,
          capacity: 30,
        });
        const cancelDriver = await create("/drivers", {
          name: `Cancelación matriz ${role}`,
          phone: "000003",
          company: company.name,
          companyId: company.id,
        });
        const cancelTrip = await create("/trips", {
          vehicleId: cancelVehicle.id,
          driverId: cancelDriver.id,
          routeId: route.id,
          departureAt: new Date().toISOString(),
          cargo: "Reserva de prueba",
          client: "Cliente de prueba",
        });
        await attempt(
          `/trips/${cancelTrip.id}/cancel`,
          "POST",
          { reason: "Cliente canceló la reserva de prueba" },
          "viajes:cancelar",
          201,
        );
        if (can(permisosPorRol[role], "viajes:cancelar"))
          assert.equal(
            (
              await h.api(
                `/trips/${cancelTrip.id}/accounting`,
                "PATCH",
                { freight: 10 },
                admin,
              )
            ).status,
            409,
          );

        const form = new FormData();
        form.append(
          "file",
          new Blob([`%PDF-1.4\n% Documento temporal ${role}\n%%EOF`], {
            type: "application/pdf",
          }),
          `matriz-${role}.pdf`,
        );
        form.append("entityType", "VEHICLE");
        form.append("entityId", vehicle.id);
        form.append("category", "Prueba de autorización");
        const uploaded = await attempt(
          "/documents",
          "POST",
          form,
          "documentos:crear",
          201,
        );
        const document =
          uploaded.status === 201
            ? uploaded.data
            : (await h.api("/documents", "POST", form, admin)).data;
        await attempt(
          `/documents/${document.id}/download`,
          "GET",
          undefined,
          "documentos:descargar",
          200,
        );
        await attempt(
          `/documents/${document.id}`,
          "PATCH",
          {
            category: "Documento de prueba revisado",
            motivo: "Clasificación validada en prueba",
          },
          "documentos:editar",
          200,
        );

        const workbook = new ExcelJS.Workbook();
        const sheet = workbook.addWorksheet("Ipiales");
        sheet.addRow([
          "FECHA",
          "CONDUCTOR",
          "PLACA",
          "EMPRESA",
          "RUTA",
          "PRODUCTO",
          "CLIENTE",
        ]);
        sheet.addRow([
          new Date(Date.now() - 2 * 86400000),
          `Histórico ${role}`,
          `IMP-${role}`,
          company.name,
          route.name,
          "Carga histórica",
          "Cliente histórico",
        ]);
        const bytes = await workbook.xlsx.writeBuffer();
        const importForm = new FormData();
        importForm.append(
          "file",
          new Blob([new Uint8Array(bytes as ArrayBuffer)], {
            type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          }),
          `matriz-${role}.xlsx`,
        );
        const preview = await attempt(
          "/import/preview",
          "POST",
          importForm,
          "importacion:ejecutar",
          201,
        );
        const batch =
          preview.status === 201
            ? preview.data
            : (await h.api("/import/preview", "POST", importForm, admin)).data;
        assert.equal(batch.summary.valid, 1);
        await attempt(
          "/import/confirm",
          "POST",
          {
            batchId: batch.batchId,
            selectedRows: [2],
            motivo: "Importación de una fila temporal revisada",
            acknowledgeHistorical: true,
            acknowledgeNewResources: true,
          },
          "importacion:ejecutar",
          201,
        );

        const date = new Date().toISOString();
        assert.equal(
          (
            await h.api(
              `/trips/${trip.id}/accounting`,
              "PATCH",
              { freight: 50, cost: 5, fuel: 2, invoice: `BASE-${role}` },
              admin,
            )
          ).status,
          200,
        );
        const initializeInput = {
          acknowledgeSummary: true,
          motivo: "Convertir resumen temporal conservando saldos",
          recordedAt: date,
        };
        const initializeResult = await attempt(
          `/accounting/trips/${trip.id}/ledger/initialize`,
          "POST",
          initializeInput,
          "contabilidad:facturas",
          201,
        );
        const initialized =
          initializeResult.status === 201
            ? initializeResult.data
            : await create(
                `/accounting/trips/${trip.id}/ledger/initialize`,
                initializeInput,
              );
        assert.equal(initialized.accounting.freight, 50);
        assert.equal(initialized.accounting.cost, 5);
        assert.equal(initialized.accounting.fuel, 2);
        const invoiceInput = {
          number: `FAC-${role}`,
          total: 100,
          currency: "USD",
          issuedAt: date,
        };
        const invoiceResult = await attempt(
          `/accounting/trips/${trip.id}/invoices`,
          "POST",
          invoiceInput,
          "contabilidad:facturas",
          201,
        );
        const ledger =
          invoiceResult.status === 201
            ? invoiceResult.data
            : await create(
                `/accounting/trips/${trip.id}/invoices`,
                invoiceInput,
              );
        const invoiceId = ledger.invoices[0].id;
        const paymentInput = {
          invoiceId,
          amount: 25,
          currency: "USD",
          paidAt: date,
          reference: `PAG-${role}`,
        };
        const paymentResult = await attempt(
          `/accounting/trips/${trip.id}/payments`,
          "POST",
          paymentInput,
          "contabilidad:pagos",
          201,
        );
        const paid =
          paymentResult.status === 201
            ? paymentResult.data
            : await create(
                `/accounting/trips/${trip.id}/payments`,
                paymentInput,
              );
        await attempt(
          `/accounting/trips/${trip.id}/payments/${paid.payments[0].id}/reconcile`,
          "PATCH",
          {
            reconciled: true,
            motivo: "Comprobante validado contra el registro",
          },
          "contabilidad:conciliar",
          200,
        );
        await attempt(
          `/accounting/trips/${trip.id}/expenses`,
          "POST",
          {
            category: "TRANSPORTE",
            amount: 10,
            currency: "USD",
            incurredAt: date,
            reference: `GAS-${role}`,
          },
          "contabilidad:gastos",
          201,
        );
        await attempt(
          `/trips/${trip.id}/accounting`,
          "PATCH",
          { closed: true },
          "contabilidad:editar",
          200,
        );
        if (!can(permisosPorRol[role], "contabilidad:editar"))
          assert.equal(
            (
              await h.api(
                `/trips/${trip.id}/accounting`,
                "PATCH",
                { closed: true },
                admin,
              )
            ).status,
            200,
          );
        await attempt(
          `/trips/${trip.id}/reopen-accounting`,
          "POST",
          { note: "Reapertura documentada durante prueba" },
          "contabilidad:reabrir",
          201,
        );
        if (!can(permisosPorRol[role], "contabilidad:reabrir"))
          assert.equal(
            (
              await h.api(
                `/trips/${trip.id}/reopen-accounting`,
                "POST",
                { note: "Reapertura documentada durante prueba" },
                admin,
              )
            ).status,
            201,
          );
        const extra = await create(`/accounting/trips/${trip.id}/invoices`, {
          number: `ANU-${role}`,
          total: 10,
          currency: "USD",
          issuedAt: date,
        });
        await attempt(
          `/accounting/trips/${trip.id}/invoices/${extra.invoices.find((entry: any) => entry.number === `ANU-${role}`).id}`,
          "DELETE",
          undefined,
          "contabilidad:facturas",
          200,
        );
      });
  } finally {
    await h.close();
  }
});
