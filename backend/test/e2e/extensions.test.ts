import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve, sep, basename } from "node:path";
import type { AddressInfo } from "node:net";
import ExcelJS from "exceljs";
import {
  can,
  permisosPorRol,
  type Permiso,
  type Role,
} from "@transporte/shared";
import { createApp } from "../../src/app";

test("Extensiones: históricos, archivos, cobros parciales, selección y permisos", async (t) => {
  const folder = await mkdtemp(join(tmpdir(), "transporte-ext-"));
  delete process.env.DATABASE_URL;
  process.env.APP_DATA_DIR = folder;
  process.env.SEED_DEMO = "true";
  const app = await createApp(true);
  await app.listen(0, "127.0.0.1");
  const base = `http://127.0.0.1:${(app.getHttpServer().address() as AddressInfo).port}/api`;
  const tokens = {} as Record<Role, string>;
  const api = async (
    path: string,
    method = "GET",
    body?: unknown,
    role: Role = "ADMIN",
  ) => {
    const response = await fetch(base + path, {
      method,
      headers: {
        Authorization: `Bearer ${tokens[role]}`,
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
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
  const upload = async (
    path: string,
    bytes: Uint8Array,
    fields: Record<string, string>,
    role: Role = "ADMIN",
    name = "prueba.xlsx",
  ) => {
    const form = new FormData();
    form.set("file", new Blob([bytes as BlobPart]), name);
    for (const [key, value] of Object.entries(fields)) form.set(key, value);
    const response = await fetch(base + path, {
      method: "POST",
      headers: { Authorization: `Bearer ${tokens[role]}` },
      body: form,
    });
    return { status: response.status, data: await response.json() };
  };
  let workbookBytes: Uint8Array,
    batchId = "",
    tripId = "",
    invoiceId = "",
    paymentId = "",
    documentId = "";
  try {
    for (const [role, email] of [
      ["ADMIN", "admin"],
      ["SUPERVISOR", "supervisor"],
      ["CONTADOR", "contador"],
      ["GERENCIA", "gerencia"],
    ] as const) {
      const r = await api("/auth/login", "POST", {
        email: `${email}@ruta.local`,
        password: "RutaDemo2026!",
      });
      assert.equal(r.status, 200);
      tokens[role] = r.data.token;
    }
    await t.test(
      "preview mapea columnas, valida y no crea viajes",
      async () => {
        const routes = (await api("/routes")).data;
        const before = (await api("/trips")).data.length;
        const workbook = new ExcelJS.Workbook();
        const sheet = workbook.addWorksheet("Viajes");
        sheet.addRow([
          "FECHA",
          "CONDUCTOR",
          "PLACA",
          "EMPRESA",
          "RUTA",
          "PRODUCTO",
          "PLANILLA",
        ]);
        sheet.addRow([
          new Date("2000-01-01T00:00:00Z"),
          "Conductor histórico",
          "HIST-001",
          "Empresa histórica",
          routes[0].name,
          "Carga histórica",
          "REF-1",
        ]);
        sheet.addRow([
          new Date("2000-01-01T00:00:00Z"),
          "Conductor histórico",
          "HIST-001",
          "Empresa histórica",
          routes[0].name,
          "Carga histórica",
          "REF-1",
        ]);
        sheet.addRow([
          new Date("2000-01-02T00:00:00Z"),
          "Incompleto",
          "HIST-002",
          "",
          routes[0].name,
          "",
          "REF-2",
        ]);
        workbookBytes = (await workbook.xlsx.writeBuffer()) as Uint8Array;
        assert.equal(
          (await upload("/import/preview", workbookBytes, {}, "CONTADOR"))
            .status,
          403,
        );
        const result = await upload("/import/preview", workbookBytes, {});
        assert.equal(result.status, 201, JSON.stringify(result.data));
        batchId = result.data.batchId;
        assert.equal(result.data.summary.valid, 1);
        assert.equal(result.data.summary.invalid, 1);
        assert.equal(result.data.summary.duplicates, 1);
        assert.equal(result.data.includeFinancials, false);
        assert.equal((await api("/trips")).data.length, before);
        const bad = await upload(
          "/import/preview",
          new TextEncoder().encode("not a workbook"),
          {},
        );
        assert.equal(bad.status, 400);
      },
    );
    await t.test(
      "confirmación seleccionada es atómica, idempotente y no libera flota",
      async () => {
        const common = {
          batchId,
          motivo: "Importación de prueba validada",
          acknowledgeHistorical: true,
          acknowledgeNewResources: true,
        };
        assert.equal(
          (
            await api("/import/confirm", "POST", {
              ...common,
              selectedRows: [4],
            })
          ).status,
          400,
        );
        const confirmed = await api("/import/confirm", "POST", {
          ...common,
          selectedRows: [2],
        });
        assert.equal(confirmed.status, 201, JSON.stringify(confirmed.data));
        assert.equal(confirmed.data.imported, 1);
        const repeated = await api("/import/confirm", "POST", {
          ...common,
          selectedRows: [2],
        });
        assert.equal(repeated.data.alreadyConfirmed, true);
        const trips = (await api("/trips")).data;
        const historical = trips.find((v: any) => v.stage === "HISTORICO");
        assert.ok(historical);
        tripId = historical.id;
        assert.equal(historical.historical, true);
        const vehicle = (await api("/vehicles")).data.find(
          (v: any) => v.id === historical.vehicleId,
        );
        assert.equal(vehicle.active, false);
        assert.equal(vehicle.capacity, 0);
        const batchDetail = await api(`/import/${batchId}`);
        assert.equal(batchDetail.status, 200);
        assert.equal(batchDetail.data.records.length, 1);
        assert.equal(batchDetail.data.records[0].rowNumber, 2);
        assert.equal(batchDetail.data.records[0].tripId, tripId);
        assert.equal(
          (await api(`/import/${batchId}`, "GET", undefined, "CONTADOR"))
            .status,
          403,
        );
        const availability = (await api("/availability")).data.find(
          (v: any) => v.vehicle.id === vehicle.id,
        );
        assert.ok(!availability || availability.color !== "verde");
        const previewAgain = await upload("/import/preview", workbookBytes, {});
        assert.equal(previewAgain.data.summary.valid, 0);
        assert.equal(
          (
            await api(`/trips/${tripId}/events`, "POST", {
              stage: "CARGANDO",
              note: "No debe avanzar",
            })
          ).status,
          409,
        );
      },
    );
    await t.test(
      "documentos privados, vencimientos y descarga con permiso",
      async () => {
        const pdf = new TextEncoder().encode(
          "%PDF-1.4\n% Documento de prueba\n%%EOF",
        );
        const result = await upload(
          "/documents",
          pdf,
          {
            entityType: "TRIP",
            entityId: tripId,
            category: "Permiso de prueba",
            expiresAt: "2000-01-01T00:00:00Z",
          },
          "ADMIN",
          "permiso.pdf",
        );
        assert.equal(result.status, 201, JSON.stringify(result.data));
        documentId = result.data.id;
        assert.equal(result.data.storedName, undefined);
        assert.equal(
          (
            await api(
              `/documents/${documentId}/download`,
              "GET",
              undefined,
              "GERENCIA",
            )
          ).status,
          403,
        );
        const download = await api(`/documents/${documentId}/download`);
        assert.equal(download.status, 200);
        assert.match(download.data, /^%PDF/);
        const alerts = (await api("/alerts")).data;
        assert.ok(
          alerts.alerts.some(
            (a: any) =>
              a.entityId === documentId && a.type === "DOCUMENTO_VENCIDO",
          ),
        );
        assert.equal(
          (
            await upload(
              "/documents",
              pdf,
              { entityType: "TRIP", entityId: tripId, category: "Duplicado" },
              "ADMIN",
              "igual.pdf",
            )
          ).status,
          409,
        );
        const updated = await api(`/documents/${documentId}`, "PATCH", {
          active: false,
          motivo: "Sustituido en prueba",
        });
        assert.equal(updated.status, 200);
        assert.equal(
          (await api(`/documents/${documentId}/download`)).status,
          404,
        );
      },
    );
    await t.test(
      "facturas, cobros parciales, gastos y conciliación sin mezclar moneda",
      async () => {
        let r = await api(
          `/accounting/trips/${tripId}/invoices`,
          "POST",
          {
            number: "FAC-TEST-01",
            currency: "USD",
            total: 1000,
            issuedAt: "2000-01-01T12:00:00Z",
            note: "Factura de prueba",
          },
          "CONTADOR",
        );
        assert.equal(r.status, 201, JSON.stringify(r.data));
        invoiceId = r.data.invoices[0].id;
        r = await api(
          `/accounting/trips/${tripId}/payments`,
          "POST",
          {
            invoiceId,
            currency: "USD",
            amount: 400,
            paidAt: "2000-01-02T12:00:00Z",
            reference: "COBRO-TEST-1",
          },
          "CONTADOR",
        );
        assert.equal(r.status, 201);
        paymentId = r.data.payments[0].id;
        assert.equal(r.data.totals.pending, 600);
        assert.equal(r.data.accounting.paid, false);
        assert.equal(
          (
            await api(
              `/accounting/trips/${tripId}/payments`,
              "POST",
              {
                invoiceId,
                currency: "USD",
                amount: 800,
                paidAt: "2000-01-02T12:00:00Z",
                reference: "SOBREPAGO",
              },
              "CONTADOR",
            )
          ).status,
          409,
        );
        assert.equal(
          (
            await api(
              `/accounting/trips/${tripId}/expenses`,
              "POST",
              {
                category: "TRANSPORTE",
                currency: "PEN",
                amount: 10,
                incurredAt: "2000-01-02T12:00:00Z",
                reference: "OTRA-MONEDA",
              },
              "CONTADOR",
            )
          ).status,
          400,
        );
        r = await api(
          `/accounting/trips/${tripId}/expenses`,
          "POST",
          {
            category: "TRANSPORTE",
            currency: "USD",
            amount: 300,
            incurredAt: "2000-01-02T12:00:00Z",
            reference: "GASTO-1",
          },
          "CONTADOR",
        );
        assert.equal(r.status, 201);
        assert.equal(r.data.accounting.cost, 300);
        const firstExpenseId = r.data.expenses.find((entry: { reference: string }) => entry.reference === "GASTO-1").id;
        const invoiceCorrection = { number: "FAC-TEST-01", currency: "USD", total: 1200, issuedAt: "2000-01-01T12:00:00Z", note: "Importe corregido" };
        assert.equal((await api(`/accounting/trips/${tripId}/invoices/${invoiceId}`, "PATCH", { ...invoiceCorrection, total: 350 }, "CONTADOR")).status, 409);
        r = await api(`/accounting/trips/${tripId}/invoices/${invoiceId}`, "PATCH", invoiceCorrection, "CONTADOR");
        assert.equal(r.status, 200, JSON.stringify(r.data));
        assert.equal(r.data.totals.pending, 800);
        r = await api(`/accounting/trips/${tripId}/payments/${paymentId}`, "PATCH", { invoiceId, currency: "USD", amount: 500, paidAt: "2000-01-02T12:00:00Z", reference: "COBRO-TEST-1", note: "" }, "CONTADOR");
        assert.equal(r.status, 200, JSON.stringify(r.data));
        assert.equal(r.data.totals.pending, 700);
        r = await api(`/accounting/trips/${tripId}/expenses/${firstExpenseId}`, "PATCH", { category: "COMBUSTIBLE", currency: "USD", amount: 250, incurredAt: "2000-01-02T12:00:00Z", reference: "GASTO-1", note: "" }, "CONTADOR");
        assert.equal(r.status, 200, JSON.stringify(r.data));
        assert.equal(r.data.accounting.fuel, 250);
        assert.equal(r.data.accounting.cost, 0);
        r = await api(`/accounting/trips/${tripId}/expenses/${firstExpenseId}`, "DELETE", undefined, "CONTADOR");
        assert.equal(r.status, 200, JSON.stringify(r.data));
        assert.equal(r.data.totals.expenses, 0);
        assert.equal(r.data.expenses.some((entry: { id: string }) => entry.id === firstExpenseId), false);
        r = await api(`/accounting/trips/${tripId}/expenses`, "POST", { category: "TRANSPORTE", currency: "USD", amount: 300, incurredAt: "2000-01-02T12:00:00Z", reference: "GASTO-1" }, "CONTADOR");
        assert.equal(r.status, 201, JSON.stringify(r.data));
        assert.equal(r.data.accounting.cost, 300);
        r = await api(`/accounting/trips/${tripId}/payments/${paymentId}`, "DELETE", undefined, "CONTADOR");
        assert.equal(r.status, 200, JSON.stringify(r.data));
        assert.equal(r.data.totals.collected, 0);
        assert.equal(r.data.totals.pending, 1200);
        assert.equal(r.data.payments.some((entry: { id: string }) => entry.id === paymentId), false);
        r = await api(`/accounting/trips/${tripId}/payments`, "POST", { invoiceId, currency: "USD", amount: 400, paidAt: "2000-01-02T12:00:00Z", reference: "COBRO-TEST-1" }, "CONTADOR");
        assert.equal(r.status, 201, JSON.stringify(r.data));
        paymentId = r.data.payments.find((entry: { status?: string }) => entry.status !== "VOID").id;
        r = await api(`/accounting/trips/${tripId}/invoices/${invoiceId}`, "PATCH", { ...invoiceCorrection, total: 1000 }, "CONTADOR");
        assert.equal(r.status, 200, JSON.stringify(r.data));
        assert.equal(r.data.totals.pending, 600);
        assert.equal((await api(`/accounting/trips/${tripId}/invoices/${invoiceId}`, "DELETE", undefined, "CONTADOR")).status, 409);
        r = await api(`/accounting/trips/${tripId}/invoices`, "POST", { number: "FAC-TEMPORAL", currency: "USD", total: 25, issuedAt: "2000-01-01T12:00:00Z" }, "CONTADOR");
        assert.equal(r.status, 201, JSON.stringify(r.data));
        const temporaryInvoiceId = r.data.invoices.find((entry: { number: string }) => entry.number === "FAC-TEMPORAL").id;
        r = await api(`/accounting/trips/${tripId}/invoices/${temporaryInvoiceId}`, "DELETE", undefined, "CONTADOR");
        assert.equal(r.status, 200, JSON.stringify(r.data));
        assert.equal(r.data.invoices.some((entry: { id: string }) => entry.id === temporaryInvoiceId), false);
        assert.equal(r.data.totals.invoiced, 1000);
        r = await api(
          `/accounting/trips/${tripId}/payments/${paymentId}/reconcile`,
          "PATCH",
          { reconciled: true, motivo: "Comprobante revisado" },
          "CONTADOR",
        );
        assert.equal(r.status, 200);
        assert.equal(r.data.totals.unreconciled, 0);
        assert.equal(
          (
            await api(
              `/trips/${tripId}/accounting`,
              "PATCH",
              { freight: 999 },
              "CONTADOR",
            )
          ).status,
          409,
        );
        assert.equal(
          (
            await api(
              `/trips/${tripId}/accounting`,
              "PATCH",
              { closed: true },
              "CONTADOR",
            )
          ).status,
          200,
        );
        assert.equal(
          (
            await api(
              `/accounting/trips/${tripId}/expenses`,
              "POST",
              {
                category: "OTRO",
                currency: "USD",
                amount: 5,
                incurredAt: "2000-01-02T12:00:00Z",
                reference: "CERRADO",
              },
              "CONTADOR",
            )
          ).status,
          409,
        );
      },
    );
    await t.test(
      "CSV y PDF contienen sólo la selección y resumen respeta cobro parcial",
      async () => {
        const filters = "?from=2000-01-01&to=2000-01-01";
        const report = await api(
          "/reports" + filters,
          "GET",
          undefined,
          "CONTADOR",
        );
        assert.equal(report.status, 200);
        assert.equal(report.data.records.length, 1);
        assert.equal(report.data.summary.pending, 600);
        assert.equal(report.data.records[0].vehicleId, undefined);
        assert.equal(report.data.records[0].driverId, undefined);
        const csv = await api(
          "/reports/export" + filters,
          "GET",
          undefined,
          "CONTADOR",
        );
        assert.equal(csv.status, 200);
        assert.ok(csv.data.includes(report.data.records[0].code));
        assert.ok(!csv.data.includes("VJ-2026-"));
        assert.ok(!csv.data.includes("HIST-001"));
        const excelResponse = await fetch(base + "/reports/excel" + filters, {
          headers: { Authorization: `Bearer ${tokens.CONTADOR}` },
        });
        assert.equal(excelResponse.status, 200);
        assert.match(excelResponse.headers.get("content-type") || "", /spreadsheetml\.sheet/);
        const workbook = new ExcelJS.Workbook();
        await workbook.xlsx.load(Buffer.from(await excelResponse.arrayBuffer()));
        const sheet = workbook.getWorksheet("Viajes")!;
        assert.equal(sheet.rowCount, 2);
        assert.equal(sheet.getCell("A1").value, "Viaje");
        assert.equal(sheet.getCell("B1").value, "Empresa");
        assert.equal(sheet.getCell("A2").value, report.data.records[0].code);
        assert.equal(sheet.getCell("G2").value, report.data.records[0].accounting.freight);
        assert.ok(sheet.getCell("D2").value instanceof Date);
        assert.equal(sheet.getCell("G2").numFmt, "#,##0.00");
        const pdf = await api(
          "/reports/pdf" + filters,
          "GET",
          undefined,
          "CONTADOR",
        );
        assert.equal(pdf.status, 200);
        assert.match(pdf.data, /^%PDF/);
        const management = await api(
          "/reports/summary" + filters,
          "GET",
          undefined,
          "GERENCIA",
        );
        assert.equal(management.status, 200);
        assert.equal(management.data.totalTrips, 1);
        assert.ok(!JSON.stringify(management.data).includes(tripId));
        assert.ok(
          !JSON.stringify(management.data).includes("Conductor histórico"),
        );
        assert.equal(
          (await api("/reports?from=2000-01-03&to=2000-01-01")).status,
          400,
        );
      },
    );
    await t.test(
      "conversión explícita conserva el resumen y evita reemplazar saldos al agregar detalle",
      async () => {
        const candidate = (await api("/accounting/trips")).data.find(
          (t: any) =>
            t.id !== tripId && !t.accounting.closed && t.stage !== "CANCELADO",
        );
        assert.ok(candidate);
        const original = {
          freight: 1000,
          cost: 300,
          fuel: 50,
          advance: 100,
          invoice: "FAC-RESUMEN-01",
          paid: true,
          currency: "USD",
        };
        assert.equal(
          (
            await api(
              `/trips/${candidate.id}/accounting`,
              "PATCH",
              original,
              "CONTADOR",
            )
          ).status,
          200,
        );
        const expense = {
          category: "OTRO",
          currency: "USD",
          amount: 25,
          incurredAt: "2000-01-02T12:00:00Z",
          reference: "NUEVO-GASTO",
        };
        assert.equal(
          (
            await api(
              `/accounting/trips/${candidate.id}/expenses`,
              "POST",
              expense,
              "CONTADOR",
            )
          ).status,
          409,
        );
        const input = {
          acknowledgeSummary: true,
          motivo: "Conservar saldos al iniciar detalle",
          recordedAt: "2000-01-02T12:00:00Z",
        };
        const initialized = await api(
          `/accounting/trips/${candidate.id}/ledger/initialize`,
          "POST",
          input,
          "CONTADOR",
        );
        assert.equal(initialized.status, 201, JSON.stringify(initialized.data));
        for (const [key, value] of Object.entries(original))
          assert.equal(initialized.data.accounting[key], value, key);
        assert.equal(initialized.data.totals.collected, 1000);
        assert.equal(initialized.data.totals.pending, 0);
        assert.equal(initialized.data.totals.expenses, 350);
        assert.equal(initialized.data.totals.unreconciled, 1);
        const added = await api(
          `/accounting/trips/${candidate.id}/expenses`,
          "POST",
          expense,
          "CONTADOR",
        );
        assert.equal(added.status, 201);
        assert.equal(added.data.accounting.cost, 325);
        assert.equal(added.data.accounting.fuel, 50);
        assert.equal(added.data.accounting.paid, true);
        assert.equal(
          (
            await api(
              `/accounting/trips/${candidate.id}/ledger/initialize`,
              "POST",
              input,
              "CONTADOR",
            )
          ).status,
          409,
        );
      },
    );
    await t.test(
      "matriz rol × listados de módulos nuevos devuelve 200 o 403",
      async () => {
        const endpoints: [string, Permiso][] = [
          ["/import/history", "importacion:ejecutar"],
          ["/documents", "documentos:leer"],
          ["/alerts", "alertas:leer"],
          ["/companies", "empresas:leer"],
          ["/trailers", "arrastres:leer"],
          [`/accounting/trips/${tripId}/ledger`, "contabilidad:leer"],
          ["/reports/pdf", "reportes:exportar"],
        ];
        for (const role of [
          "ADMIN",
          "SUPERVISOR",
          "CONTADOR",
          "GERENCIA",
        ] as const)
          for (const [endpoint, permission] of endpoints) {
            const result = await api(endpoint, "GET", undefined, role);
            assert.equal(
              result.status,
              can(permisosPorRol[role], permission) ? 200 : 403,
              `${role} GET ${endpoint}`,
            );
          }
      },
    );
  } finally {
    await app.close();
    assert.ok(
      resolve(folder).startsWith(resolve(tmpdir()) + sep) &&
        basename(folder).startsWith("transporte-ext-"),
    );
    await rm(folder, { recursive: true, force: true });
  }
});
