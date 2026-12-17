import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { PrismaRepository } from "../src/database/prisma.repository";
import { createInitialState } from "../src/domain/seed";

const url = process.env.RUTA_FINANCIAL_TEST_DATABASE_URL;
test("PostgreSQL elimina físicamente factura, cobro y gasto", { skip: !url }, async () => {
  const parsed = new URL(url!);
  assert.match(parsed.pathname, /^\/transporte_validation_\d+$/);
  assert.equal(parsed.hostname, "127.0.0.1");
  assert.equal(parsed.port, "55432");
  const repository = new PrismaRepository(url);
  try {
    await repository.initialize(createInitialState);
    const initial = await repository.read();
    const trip = initial.trips[0];
    assert.ok(trip);
    const invoiceId = randomUUID();
    const paymentId = randomUUID();
    const expenseId = randomUUID();
    const at = new Date().toISOString();
    const currency = trip.accounting.currency || "USD";
    await repository.mutate((state) => {
      state.invoices.push({ id: invoiceId, tripId: trip.id, number: "BORRAR-TEST", currency, total: 100, issuedAt: at, status: "OPEN", note: "" });
      state.payments.push({ id: paymentId, tripId: trip.id, invoiceId, currency, amount: 25, paidAt: at, reference: "COBRO-BORRAR", reconciled: false, note: "", status: "ACTIVE" });
      state.expenses.push({ id: expenseId, tripId: trip.id, category: "COMBUSTIBLE", amount: 10, currency, incurredAt: at, reference: "GASTO-BORRAR", note: "", status: "ACTIVE" });
    });
    await repository.mutate((state) => {
      state.payments = state.payments.filter((item) => item.id !== paymentId);
      state.invoices = state.invoices.filter((item) => item.id !== invoiceId);
      state.expenses = state.expenses.filter((item) => item.id !== expenseId);
    });
    const after = await repository.read();
    assert.equal(after.payments.some((item) => item.id === paymentId), false);
    assert.equal(after.invoices.some((item) => item.id === invoiceId), false);
    assert.equal(after.expenses.some((item) => item.id === expenseId), false);
  } finally {
    await repository.close();
  }
});
