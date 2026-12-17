import { findAccountingTrip as tripIn } from "./contabilidad.projection";
import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { StoreService } from "../../database/store.service";
import { money, text } from "../../common/validation";
import { requirePermission } from "../../common/permissions/permissions.service";
import type { AppState, Trip, User } from "../../domain/types";
import { audit } from "../auditoria/auditoria.service";
const currency = z.enum(["USD", "PEN", "COP"]);
const date = z
  .string()
  .datetime({ offset: true })
  .refine(
    (v) =>
      Date.parse(v) >= Date.UTC(1990, 0, 1) &&
      Date.parse(v) <= Date.now() + 365 * 86400000,
    "Fecha fuera del intervalo admitido.",
  );
const invoiceFields = {
    number: text(100),
    currency,
    total: money.refine((v) => v > 0),
    issuedAt: date,
    dueAt: date.optional(),
    note: z.string().trim().max(1000).default(""),
  };
const invoiceDatesValid = (v: { issuedAt: string; dueAt?: string }) => !v.dueAt || Date.parse(v.dueAt) >= Date.parse(v.issuedAt);
export const invoiceSchema = z
  .object(invoiceFields)
  .strict()
  .refine(
    invoiceDatesValid,
    "El vencimiento no puede ser anterior a la factura.",
  );
export const editInvoiceSchema = invoiceSchema;
const paymentFields = {
    invoiceId: z.string().uuid(),
    currency,
    amount: money.refine((v) => v > 0),
    paidAt: date,
    reference: text(150),
    note: z.string().trim().max(1000).default(""),
  };
export const paymentSchema = z.object(paymentFields).strict();
export const editPaymentSchema = paymentSchema;
const expenseFields = {
    category: z.enum([
      "TRANSPORTE",
      "COMBUSTIBLE",
      "PEAJE",
      "DESCARGA",
      "ESTADIA",
      "OTRO",
    ]),
    currency,
    amount: money.refine((v) => v > 0),
    incurredAt: date,
    reference: text(150),
    note: z.string().trim().max(1000).default(""),
  };
export const expenseSchema = z.object(expenseFields).strict();
export const editExpenseSchema = expenseSchema;
export const reconcileSchema = z
  .object({ reconciled: z.boolean(), motivo: text(1000).min(5) })
  .strict();
export const initializeLedgerSchema = z
  .object({
    acknowledgeSummary: z.literal(true),
    motivo: text(1000).min(5),
    recordedAt: date,
  })
  .strict();
const round = (n: number) => Math.round(n * 100) / 100;

function editable(trip: Trip) {
  if (trip.accounting.closed)
    throw new ConflictException(
      "La contabilidad está cerrada. Un administrador debe reabrirla antes de registrar cambios.",
    );
  if (trip.stage === "CANCELADO")
    throw new ConflictException("El viaje está cancelado.");
}
function sameCurrency(trip: Trip, value: string) {
  if ((trip.accounting.currency || "USD") !== value)
    throw new BadRequestException(
      "La moneda debe coincidir con la del viaje. No se convierten ni se suman monedas diferentes.",
    );
}
function hasLedger(state: AppState, id: string) {
  return (
    state.invoices.some((v) => v.tripId === id) ||
    state.payments.some((v) => v.tripId === id) ||
    state.expenses.some((v) => v.tripId === id)
  );
}
function requireInitialization(state: AppState, trip: Trip) {
  if (
    !hasLedger(state, trip.id) &&
    (trip.accounting.freight ||
      trip.accounting.cost ||
      trip.accounting.fuel ||
      trip.accounting.invoice ||
      trip.accounting.paid)
  )
    throw new ConflictException(
      "El viaje tiene un resumen contable previo. Usa ledger/initialize para conservar sus saldos antes de agregar detalle.",
    );
}
function recalculate(state: AppState, trip: Trip) {
  const invoices = state.invoices.filter((i) => i.tripId === trip.id),
    active = invoices.filter((i) => i.status === "OPEN");
  const expenses = state.expenses.filter((e) => e.tripId === trip.id),
    activeExpenses = expenses.filter((e) => e.status !== "VOID"),
    payments = state.payments.filter((p) => p.tripId === trip.id),
    activePayments = payments.filter((p) => p.status !== "VOID");
  if (invoices.length) {
    trip.accounting.freight = round(active.reduce((s, i) => s + i.total, 0));
    trip.accounting.invoice =
      active.length === 1
        ? active[0].number
        : active.length
          ? `${active.length} facturas registradas`
          : "";
  }
  if (expenses.length) {
    trip.accounting.cost = round(
      activeExpenses
        .filter((e) => e.category !== "COMBUSTIBLE")
        .reduce((s, e) => s + e.amount, 0),
    );
    trip.accounting.fuel = round(
      activeExpenses
        .filter((e) => e.category === "COMBUSTIBLE")
        .reduce((s, e) => s + e.amount, 0),
    );
  }
  if (invoices.length || payments.length)
    trip.accounting.paid =
      trip.accounting.freight > 0 &&
      round(activePayments.reduce((s, p) => s + p.amount, 0)) >=
        trip.accounting.freight;
  if (
    [trip.accounting.freight, trip.accounting.cost, trip.accounting.fuel].some(
      (v) => v > 100000000,
    )
  )
    throw new BadRequestException(
      "Los totales exceden el límite de 100 millones por concepto.",
    );
  if (trip.accounting.advance > trip.accounting.cost + trip.accounting.fuel)
    throw new ConflictException(
      "El detalle de gastos quedaría por debajo del anticipo existente. Ajusta el anticipo antes de iniciar el desglose.",
    );
}
function projection(state: AppState, id: string) {
  const trip = tripIn(state, id);
  const invoices = state.invoices.filter((i) => i.tripId === id && i.status === "OPEN"),
    payments = state.payments.filter((p) => p.tripId === id && p.status !== "VOID"),
    expenses = state.expenses.filter((e) => e.tripId === id && e.status !== "VOID");
  const activePayments = payments.filter((p) => p.status !== "VOID");
  const activeExpenses = expenses.filter((e) => e.status !== "VOID");
  const invoiced = round(
      invoices
        .filter((i) => i.status === "OPEN")
        .reduce((s, i) => s + i.total, 0),
    ),
    collected = round(activePayments.reduce((s, p) => s + p.amount, 0));
  return {
    tripId: id,
    code: trip.code,
    currency: trip.accounting.currency || "USD",
    accounting: trip.accounting,
    invoices: invoices.map((i) => ({
      ...i,
      paid: round(
        activePayments
          .filter((p) => p.invoiceId === i.id)
          .reduce((s, p) => s + p.amount, 0),
      ),
    })),
    payments,
    expenses,
    totals: {
      invoiced,
      collected,
      pending: round(invoiced - collected),
      expenses: round(activeExpenses.reduce((s, e) => s + e.amount, 0)),
      unreconciled: activePayments.filter((p) => !p.reconciled).length,
    },
    detailed: invoices.length + payments.length + expenses.length > 0,
  };
}
@Injectable()
export class LedgerService {
  constructor(@Inject(StoreService) private readonly store: StoreService) {}
  async get(user: User, id: string) {
    requirePermission(user, "contabilidad:leer");
    return projection(await this.store.repository.read(), id);
  }
  async initialize(
    user: User,
    id: string,
    input: z.infer<typeof initializeLedgerSchema>,
  ) {
    for (const permission of [
      "contabilidad:facturas",
      "contabilidad:pagos",
      "contabilidad:gastos",
    ] as const)
      requirePermission(user, permission);
    return this.store.repository.mutate((state) => {
      const trip = tripIn(state, id);
      editable(trip);
      if (hasLedger(state, id))
        throw new ConflictException("El viaje ya tiene detalle contable.");
      const a = trip.accounting;
      if (!a.freight && !a.cost && !a.fuel)
        throw new BadRequestException(
          "El resumen no tiene importes. Puedes registrar directamente el primer movimiento.",
        );
      if ((a.freight > 0 && !a.invoice) || (a.invoice && !a.freight))
        throw new ConflictException(
          "Completa un número de factura y un flete positivo en el resumen antes de convertirlo a detalle.",
        );
      if (Date.parse(input.recordedAt) > Date.now() + 86400000)
        throw new BadRequestException(
          "La fecha de consolidación no puede ser futura.",
        );
      const currency = a.currency || "USD",
        note = `Consolidación del resumen previo; fecha de registro, no fecha del comprobante original. ${input.motivo}`;
      const before = { ...a };
      if (a.freight > 0) {
        const invoiceId = randomUUID();
        state.invoices.push({
          id: invoiceId,
          tripId: id,
          number: a.invoice,
          currency,
          total: a.freight,
          issuedAt: input.recordedAt,
          status: "OPEN",
          note,
        });
        if (a.paid)
          state.payments.push({
            id: randomUUID(),
            tripId: id,
            invoiceId,
            currency,
            amount: a.freight,
            paidAt: input.recordedAt,
            reference: `RESUMEN-COBRO-${trip.code}`,
            reconciled: false,
            status: "ACTIVE",
            note,
          });
      }
      for (const [category, amount] of [
        ["TRANSPORTE", a.cost],
        ["COMBUSTIBLE", a.fuel],
      ] as const)
        if (amount > 0)
          state.expenses.push({
            id: randomUUID(),
            tripId: id,
            category,
            amount,
            currency,
            incurredAt: input.recordedAt,
            reference: `RESUMEN-${category}-${trip.code}`,
            note,
            status: "ACTIVE",
          });
      recalculate(state, trip);
      audit(
        state,
        user,
        "CONTABILIDAD_DETALLE_INICIADO",
        `${trip.code}: ${input.motivo}. Resumen conservado ${JSON.stringify(before)}.`,
      );
      return projection(state, id);
    });
  }
  async invoice(user: User, id: string, input: z.infer<typeof invoiceSchema>) {
    requirePermission(user, "contabilidad:facturas");
    return this.store.repository.mutate((state) => {
      const trip = tripIn(state, id);
      editable(trip);
      requireInitialization(state, trip);
      sameCurrency(trip, input.currency);
      if (
        state.invoices.some(
          (i) =>
            i.tripId === id &&
            i.status === "OPEN" &&
            i.number.toUpperCase() === input.number.toUpperCase(),
        )
      )
        throw new ConflictException(
          "Ya existe una factura con ese número en el viaje.",
        );
      const invoice = {
        ...input,
        id: randomUUID(),
        tripId: id,
        status: "OPEN" as const,
      };
      state.invoices.push(invoice);
      recalculate(state, trip);
      audit(
        state,
        user,
        "CONTABILIDAD_FACTURA",
        `${trip.code}: factura ${input.number}, ${input.currency} ${input.total}. ${input.note}`,
      );
      return projection(state, id);
    });
  }
  async payment(user: User, id: string, input: z.infer<typeof paymentSchema>) {
    requirePermission(user, "contabilidad:pagos");
    return this.store.repository.mutate((state) => {
      const trip = tripIn(state, id);
      editable(trip);
      sameCurrency(trip, input.currency);
      const invoice = state.invoices.find(
        (i) =>
          i.id === input.invoiceId && i.tripId === id && i.status === "OPEN",
      );
      if (!invoice)
        throw new BadRequestException(
          "Selecciona una factura vigente de este viaje.",
        );
      if (Date.parse(input.paidAt) > Date.now() + 86400000)
        throw new BadRequestException(
          "No puedes registrar un cobro con fecha futura.",
        );
      const paid = state.payments
        .filter((p) => p.invoiceId === invoice.id && p.status !== "VOID")
        .reduce((s, p) => s + p.amount, 0);
      if (round(paid + input.amount) > invoice.total)
        throw new ConflictException(
          "El cobro supera el saldo pendiente de esta factura.",
        );
      if (
        state.payments.some(
          (p) =>
            p.tripId === id &&
            p.status !== "VOID" &&
            p.reference.toUpperCase() === input.reference.toUpperCase(),
        )
      )
        throw new ConflictException("Ya existe un pago con esa referencia.");
      state.payments.push({
        ...input,
        id: randomUUID(),
        tripId: id,
        reconciled: false,
        status: "ACTIVE",
      });
      recalculate(state, trip);
      audit(
        state,
        user,
        "CONTABILIDAD_PAGO",
        `${trip.code}: cobro ${input.currency} ${input.amount}, referencia ${input.reference}. ${input.note}`,
      );
      return projection(state, id);
    });
  }
  async expense(user: User, id: string, input: z.infer<typeof expenseSchema>) {
    requirePermission(user, "contabilidad:gastos");
    return this.store.repository.mutate((state) => {
      const trip = tripIn(state, id);
      editable(trip);
      requireInitialization(state, trip);
      sameCurrency(trip, input.currency);
      if (
        state.expenses.some(
          (e) =>
            e.tripId === id &&
            e.status !== "VOID" &&
            e.reference.toUpperCase() === input.reference.toUpperCase(),
        )
      )
        throw new ConflictException("Ya existe un gasto con esa referencia.");
      state.expenses.push({ ...input, id: randomUUID(), tripId: id, status: "ACTIVE" });
      recalculate(state, trip);
      audit(
        state,
        user,
        "CONTABILIDAD_GASTO",
        `${trip.code}: ${input.category} ${input.currency} ${input.amount}, referencia ${input.reference}. ${input.note}`,
      );
      return projection(state, id);
    });
  }
  async editInvoice(user: User, id: string, invoiceId: string, input: z.infer<typeof editInvoiceSchema>) {
    requirePermission(user, "contabilidad:facturas");
    return this.store.repository.mutate((state) => {
      const trip = tripIn(state, id);
      editable(trip);
      sameCurrency(trip, input.currency);
      const invoice = state.invoices.find((item) => item.id === invoiceId && item.tripId === id);
      if (!invoice) throw new NotFoundException("Factura no encontrada.");
      if (invoice.status !== "OPEN") throw new ConflictException("Una factura anulada no se puede editar.");
      if (state.invoices.some((item) => item.tripId === id && item.id !== invoiceId && item.status === "OPEN" && item.number.toUpperCase() === input.number.toUpperCase()))
        throw new ConflictException("Ya existe una factura con ese número en el viaje.");
      const paid = round(state.payments.filter((item) => item.invoiceId === invoiceId && item.status !== "VOID").reduce((sum, item) => sum + item.amount, 0));
      if (input.total < paid) throw new ConflictException("El importe de la factura no puede ser menor que sus cobros vigentes.");
      Object.assign(invoice, input, { dueAt: input.dueAt ?? null });
      recalculate(state, trip);
      return projection(state, id);
    });
  }
  async editPayment(user: User, id: string, paymentId: string, input: z.infer<typeof editPaymentSchema>) {
    requirePermission(user, "contabilidad:pagos");
    return this.store.repository.mutate((state) => {
      const trip = tripIn(state, id);
      editable(trip);
      sameCurrency(trip, input.currency);
      const payment = state.payments.find((item) => item.id === paymentId && item.tripId === id);
      if (!payment) throw new NotFoundException("Cobro no encontrado.");
      if (payment.status === "VOID") throw new ConflictException("Un cobro anulado no se puede editar.");
      if (payment.reconciled) throw new ConflictException("Revierte la conciliación antes de corregir el cobro.");
      const invoice = state.invoices.find((item) => item.id === input.invoiceId && item.tripId === id && item.status === "OPEN");
      if (!invoice) throw new BadRequestException("Selecciona una factura vigente de este viaje.");
      if (Date.parse(input.paidAt) > Date.now() + 86400000) throw new BadRequestException("No puedes registrar un cobro con fecha futura.");
      if (state.payments.some((item) => item.id !== paymentId && item.tripId === id && item.status !== "VOID" && item.reference.toUpperCase() === input.reference.toUpperCase()))
        throw new ConflictException("Ya existe un pago con esa referencia.");
      const otherPaid = round(state.payments.filter((item) => item.id !== paymentId && item.invoiceId === invoice.id && item.status !== "VOID").reduce((sum, item) => sum + item.amount, 0));
      if (round(otherPaid + input.amount) > invoice.total) throw new ConflictException("El cobro supera el saldo pendiente de esta factura.");
      Object.assign(payment, input);
      recalculate(state, trip);
      return projection(state, id);
    });
  }
  async editExpense(user: User, id: string, expenseId: string, input: z.infer<typeof editExpenseSchema>) {
    requirePermission(user, "contabilidad:gastos");
    return this.store.repository.mutate((state) => {
      const trip = tripIn(state, id);
      editable(trip);
      sameCurrency(trip, input.currency);
      const expense = state.expenses.find((item) => item.id === expenseId && item.tripId === id);
      if (!expense) throw new NotFoundException("Gasto no encontrado.");
      if (expense.status === "VOID") throw new ConflictException("Un gasto anulado no se puede editar.");
      if (state.expenses.some((item) => item.id !== expenseId && item.tripId === id && item.status !== "VOID" && item.reference.toUpperCase() === input.reference.toUpperCase()))
        throw new ConflictException("Ya existe un gasto con esa referencia.");
      Object.assign(expense, input);
      recalculate(state, trip);
      return projection(state, id);
    });
  }
  async deletePayment(user: User, id: string, paymentId: string) {
    requirePermission(user, "contabilidad:pagos");
    return this.store.repository.mutate((state) => {
      const trip = tripIn(state, id);
      editable(trip);
      const payment = state.payments.find((item) => item.id === paymentId && item.tripId === id);
      if (!payment) throw new NotFoundException("Cobro no encontrado.");
      if (payment.status === "VOID") throw new ConflictException("El cobro ya está anulado.");
      if (payment.reconciled) throw new ConflictException("Revierte la conciliación antes de anular el cobro.");
      state.payments.splice(state.payments.indexOf(payment), 1);
      recalculate(state, trip);
      return projection(state, id);
    });
  }
  async deleteExpense(user: User, id: string, expenseId: string) {
    requirePermission(user, "contabilidad:gastos");
    return this.store.repository.mutate((state) => {
      const trip = tripIn(state, id);
      editable(trip);
      const expense = state.expenses.find((item) => item.id === expenseId && item.tripId === id);
      if (!expense) throw new NotFoundException("Gasto no encontrado.");
      if (expense.status === "VOID") throw new ConflictException("El gasto ya está anulado.");
      state.expenses.splice(state.expenses.indexOf(expense), 1);
      if (!state.expenses.some((item) => item.tripId === id)) {
        trip.accounting.cost = 0;
        trip.accounting.fuel = 0;
      }
      recalculate(state, trip);
      return projection(state, id);
    });
  }
  async reconcile(
    user: User,
    id: string,
    paymentId: string,
    input: z.infer<typeof reconcileSchema>,
  ) {
    requirePermission(user, "contabilidad:conciliar");
    return this.store.repository.mutate((state) => {
      const trip = tripIn(state, id);
      editable(trip);
      const payment = state.payments.find(
        (p) => p.id === paymentId && p.tripId === id && p.status !== "VOID",
      );
      if (!payment) throw new NotFoundException("Pago no encontrado.");
      payment.reconciled = input.reconciled;
      payment.reconciledAt = new Date().toISOString();
      payment.reconciledBy = user.id;
      audit(
        state,
        user,
        "CONTABILIDAD_CONCILIACION",
        `${trip.code}: ${payment.reference}, conciliado=${input.reconciled}. ${input.motivo}`,
      );
      return projection(state, id);
    });
  }
  async deleteInvoice(
    user: User,
    id: string,
    invoiceId: string,
  ) {
    requirePermission(user, "contabilidad:facturas");
    return this.store.repository.mutate((state) => {
      const trip = tripIn(state, id);
      editable(trip);
      const invoice = state.invoices.find(
        (i) => i.id === invoiceId && i.tripId === id,
      );
      if (!invoice) throw new NotFoundException("Factura no encontrada.");
      if (invoice.status === "VOID") throw new ConflictException("La factura ya está anulada.");
      if (state.payments.some((p) => p.invoiceId === invoiceId && p.status !== "VOID"))
        throw new ConflictException(
          "Elimina primero los cobros asociados a esta factura.",
        );
      state.payments = state.payments.filter((p) => p.invoiceId !== invoiceId);
      state.invoices.splice(state.invoices.indexOf(invoice), 1);
      if (!state.invoices.some((item) => item.tripId === id)) {
        trip.accounting.freight = 0;
        trip.accounting.invoice = "";
        trip.accounting.paid = false;
      }
      recalculate(state, trip);
      return projection(state, id);
    });
  }
}
