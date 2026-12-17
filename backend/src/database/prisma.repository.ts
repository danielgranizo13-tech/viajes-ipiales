import { blankAccounting } from "../domain/seed";
import { Prisma, PrismaClient } from "@prisma/client";
import type {
  AppState,
  AuthChallenge,
  Currency,
  DocumentRecord,
  ImportBatch,
  Invoice,
  Permiso,
  StateRepository,
} from "../domain/types";
import { isActiveTrip } from "../domain/types";
import { normalizeState } from "../domain/state-migration";
import { assertHistoryPreserved } from "./state-integrity";

type Tx = Prisma.TransactionClient;
const iso = (value: Date | null) => value?.toISOString() ?? null;
const date = (value: string | null | undefined) =>
  value ? new Date(value) : null;
const jsonInput = (
  value: unknown,
): Prisma.InputJsonValue | typeof Prisma.JsonNull =>
  value === null || value === undefined
    ? Prisma.JsonNull
    : (JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue);

export class PrismaRepository implements StateRepository {
  private readonly client: PrismaClient;
  constructor(databaseUrl = process.env.DATABASE_URL) {
    if (!databaseUrl)
      throw new Error("DATABASE_URL es obligatoria para PostgreSQL.");
    this.client = new PrismaClient({
      datasources: { db: { url: databaseUrl } },
    });
  }
  async initialize(seed: () => Promise<AppState>): Promise<void> {
    await this.client.$connect();
    await this.transaction(async (tx) => {
      if ((await tx.user.count()) === 0) {
        if ((await tx.trip.count()) > 0 || (await tx.vehicle.count()) > 0)
          throw new Error(
            "La base contiene datos sin usuarios; revise la inicialización antes de continuar.",
          );
        await this.persist(tx, normalizeState(await seed()));
      } else {
        const prior = await this.load(tx, false);
        await this.persist(tx, normalizeState(prior), prior);
      }
    });
  }
  async read(): Promise<AppState> {
    return this.transaction((tx) => this.load(tx));
  }
  async mutate<T>(operation: (state: AppState) => T | Promise<T>): Promise<T> {
    return this.transaction(async (tx) => {
      const state = await this.load(tx);
      const prior = structuredClone(state);
      const result = await operation(state);
      await this.persist(tx, normalizeState(state), prior);
      return structuredClone(result);
    });
  }
  async close(): Promise<void> {
    await this.client.$disconnect();
  }
  private transaction<T>(work: (tx: Tx) => Promise<T>): Promise<T> {
    return this.client.$transaction(
      async (tx) => {
        // Fixed SQL without user input; the transaction lock serializes state updates.
        await tx.$queryRawUnsafe(
          "SELECT pg_advisory_xact_lock(1731702001::bigint)::text",
        );
        return work(tx);
      },
      { maxWait: 10_000, timeout: 30_000 },
    );
  }
  private async load(tx: Tx, normalize = true): Promise<AppState> {
    const [
      users,
      vehicles,
      drivers,
      routes,
      trips,
      turnRequests,
      audit,
      companies,
      trailers,
      rolePermissions,
      importBatches,
      importRecords,
      documents,
      invoices,
      payments,
      expenses,
      authSessions,
      authChallenges,
      userSecurity,
      tripDrafts,
      routeTariffs,
      routeRequirements,
      operationDetails,
      importAliases,
      routeWorkbookRows,
    ] = await Promise.all([
      tx.user.findMany({ orderBy: { email: "asc" } }),
      tx.vehicle.findMany({ orderBy: { plate: "asc" } }),
      tx.driver.findMany({ orderBy: { name: "asc" } }),
      tx.route.findMany({ orderBy: { name: "asc" } }),
      tx.trip.findMany({
        orderBy: [{ departureAt: "desc" }, { id: "asc" }],
        include: {
          accounting: true,
          events: { orderBy: [{ at: "asc" }, { id: "asc" }] },
        },
      }),
      tx.turnRequest.findMany({ orderBy: [{ requestedAt: "asc" }, { sequence: "asc" }] }),
      tx.audit.findMany({ orderBy: [{ at: "desc" }, { id: "asc" }] }),
      tx.company.findMany({ orderBy: { name: "asc" } }),
      tx.trailer.findMany({ orderBy: { plate: "asc" } }),
      tx.rolePermission.findMany(),
      tx.importBatch.findMany(),
      tx.importRecord.findMany(),
      tx.documentRecord.findMany(),
      tx.invoice.findMany(),
      tx.payment.findMany(),
      tx.expense.findMany(),
      tx.authSession.findMany(),
      tx.authChallenge.findMany(),
      tx.userSecurity.findMany(),
      tx.tripDraft.findMany(),
      tx.routeTariff.findMany(),
      tx.routeRequirement.findMany(),
      tx.operationDetail.findMany(),
      tx.importAlias.findMany(),
      tx.routeWorkbookRow.findMany({ orderBy: [{tipo: "asc"}, {rowNumber: "asc"}] }),
      tx.publicAvailabilityCheckIn.findMany({ orderBy: { sequence: "asc" } }),
    ]);
    const state: AppState = {
      schemaVersion: 2,
      routeWorkbookRows: routeWorkbookRows.map(row => ({
        ...row, tipo: row.tipo as "IPIALES" | "PERU",
        fields: row.fields as Record<string, string | number>,
        overrides: row.overrides as Record<string, string | number>,
      })),
      availabilityCheckIns: (await tx.$queryRaw<Array<{id:string;sequence:number;queuePosition:number|null;assignedTurnNumber:number|null;location:string;loadStatus:string;loadingWhen:string;loadingDate:Date|null;enPlanta:boolean|null;horaEstimadaLlegada:string|null;plate:string;driverName:string;documentId:string;status:string;invoiceNumber:string|null;trailerPlate:string|null;destination:string|null;dispatchedAt:Date|null;completedAt:Date|null;createdAt:Date}>>`SELECT * FROM "PublicAvailabilityCheckIn" ORDER BY "sequence"`).map((row) => ({ ...row, loadStatus: row.loadStatus as "LLENO" | "VACIO", loadingWhen: row.loadingWhen as "TODAY" | "TOMORROW", loadingDate: row.loadingDate ? row.loadingDate.toISOString().slice(0, 10) : null, status: row.status as "WAITING" | "CALLED" | "IN_ROUTE" | "COMPLETED", dispatchedAt: iso(row.dispatchedAt), completedAt: iso(row.completedAt), available: true as const, createdAt: row.createdAt.toISOString() })),
      users: users.map((u) => ({ ...u, lastLoginAt: iso(u.lastLoginAt) })),
      vehicles,
      drivers,
      companies,
      trailers,
      routes: routes.map((route) => {
        if (route.country !== "Colombia" && route.country !== "Perú")
          throw new Error("País inválido encontrado en la base de datos.");
        return { ...route, country: route.country };
      }),
      rolePermissions: rolePermissions.map((config) => ({
        ...config,
        permisos: config.permisos as Permiso[],
        updatedAt: config.updatedAt.toISOString(),
      })),
      trips: trips.map(({ accounting, events, ...trip }) => {
        if (!accounting && !audit.some((entry) => entry.action === "FICHA_DEMO_RETIRADA" && entry.detail === trip.id))
          throw new Error("Falta la ficha contable del viaje " + trip.code);
        return {
          ...trip,
          departureAt: trip.departureAt.toISOString(),
          estimatedAvailableAt: iso(trip.estimatedAvailableAt),
          cancelledAt: iso(trip.cancelledAt),
          events: events.map(({ tripId: _tripId, ...event }) => ({
            ...event,
            at: event.at.toISOString(),
          })),
          ...(!accounting && { withoutAccounting: true as const }),
          accounting: accounting ? {
            currency: accounting.currency as Currency,
            freight: accounting.freight.toNumber(),
            cost: accounting.cost.toNumber(),
            fuel: accounting.fuel.toNumber(),
            advance: accounting.advance.toNumber(),
            invoice: accounting.invoice,
            paid: accounting.paid,
            closed: accounting.closed,
          } : blankAccounting(),
        };
      }),
      turnRequests: turnRequests.map((request) => ({
        ...request,
        arrivalAt: request.arrivalAt.toISOString(),
        requestedAt: request.requestedAt.toISOString(),
        calledAt: iso(request.calledAt),
        fulfilledAt: iso(request.fulfilledAt),
        status: request.status as AppState["turnRequests"][number]["status"],
      })),
      audit: audit.map((entry) => ({ ...entry, at: entry.at.toISOString() })),
      importBatches: importBatches.map((batch) => {
        if (!Array.isArray(batch.rows))
          throw new Error(
            "El lote de importación no contiene una lista de filas.",
          );
        return {
          ...batch,
          status: batch.status as ImportBatch["status"],
          createdAt: batch.createdAt.toISOString(),
          confirmedAt: iso(batch.confirmedAt),
          rows: batch.rows,
        };
      }),
      importRecords,
      documents: documents.map((document) => ({
        ...document,
        entityType: document.entityType as DocumentRecord["entityType"],
        createdAt: document.createdAt.toISOString(),
        expiresAt: iso(document.expiresAt),
      })),
      invoices: invoices.map((invoice) => ({
        ...invoice,
        currency: invoice.currency as Currency,
        status: invoice.status as Invoice["status"],
        total: invoice.total.toNumber(),
        issuedAt: invoice.issuedAt.toISOString(),
        dueAt: iso(invoice.dueAt),
      })),
      payments: payments.map((payment) => ({
        ...payment,
        currency: payment.currency as Currency,
        status: payment.status as "ACTIVE" | "VOID",
        amount: payment.amount.toNumber(),
        paidAt: payment.paidAt.toISOString(),
        reconciledAt: iso(payment.reconciledAt),
      })),
      expenses: expenses.map((expense) => ({
        ...expense,
        currency: expense.currency as Currency,
        status: expense.status as "ACTIVE" | "VOID",
        amount: expense.amount.toNumber(),
        incurredAt: expense.incurredAt.toISOString(),
      })),
      authSessions: authSessions.map((session) => ({
        ...session,
        createdAt: session.createdAt.toISOString(),
        expiresAt: session.expiresAt.toISOString(),
        revokedAt: iso(session.revokedAt),
      })),
      authChallenges: authChallenges.map((challenge) => ({
        ...challenge,
        purpose: challenge.purpose as AuthChallenge["purpose"],
        createdAt: challenge.createdAt.toISOString(),
        expiresAt: challenge.expiresAt.toISOString(),
        usedAt: iso(challenge.usedAt),
      })),
      userSecurity: userSecurity.map((security) => ({
        ...security,
        totpPendingExpiresAt: iso(security.totpPendingExpiresAt),
      })),
      tripDrafts: tripDrafts.map((draft) => ({
        ...draft,
        departureAt: iso(draft.departureAt),
        createdAt: draft.createdAt.toISOString(),
        updatedAt: draft.updatedAt.toISOString(),
        status: draft.status as AppState["tripDrafts"][number]["status"],
      })),
      routeTariffs: routeTariffs.map((tariff) => ({
        ...tariff,
        currency: tariff.currency as Currency,
        amount: tariff.amount.toNumber(),
        effectiveFrom: tariff.effectiveFrom.toISOString(),
        effectiveTo: iso(tariff.effectiveTo),
        updatedAt: tariff.updatedAt.toISOString(),
      })),
      routeRequirements: routeRequirements.map((rule) => ({
        ...rule,
        requiredDocuments: rule.requiredDocuments as unknown as AppState["routeRequirements"][number]["requiredDocuments"],
        updatedAt: rule.updatedAt.toISOString(),
      })),
      operationDetails: operationDetails.map((detail) => ({
        ...detail,
        reportFields: detail.reportFields as Record<string, string | number>,
        updatedAt: detail.updatedAt.toISOString(),
      })),
      importAliases: importAliases.map((alias) => ({
        ...alias,
        updatedAt: alias.updatedAt.toISOString(),
      })),
    };
    return normalize ? normalizeState(state) : state;
  }
  private async persist(
    tx: Tx,
    state: AppState,
    previous?: AppState,
  ): Promise<void> {
    if (state.schemaVersion !== 2)
      throw new Error("Versión de datos no compatible.");
    if (previous) assertHistoryPreserved(previous, state);
    const changes = <T extends { id: string }>(
      next: T[],
      before: T[] = [],
    ): T[] => {
      const prior = new Map(
        before.map((item) => [item.id, JSON.stringify(item)]),
      );
      return next.filter((item) => prior.get(item.id) !== JSON.stringify(item));
    };
    if (previous) {
      const removed = <T extends { id: string }>(before: T[], next: T[]) =>
        before.filter((item) => !next.some((candidate) => candidate.id === item.id)).map((item) => item.id);
      const paymentIds = removed(previous.payments, state.payments);
      const invoiceIds = removed(previous.invoices, state.invoices);
      const expenseIds = removed(previous.expenses, state.expenses);
      if (paymentIds.length) await tx.payment.deleteMany({ where: { id: { in: paymentIds } } });
      if (invoiceIds.length) await tx.invoice.deleteMany({ where: { id: { in: invoiceIds } } });
      if (expenseIds.length) await tx.expense.deleteMany({ where: { id: { in: expenseIds } } });
    }
    for (const user of changes(state.users, previous?.users)) {
      const { permisos: _permisos, lastLoginAt, ...rest } = user;
      const record = { ...rest, lastLoginAt: date(lastLoginAt) };
      await tx.user.upsert({
        where: { id: user.id },
        create: record,
        update: record,
      });
    }
    for (const config of state.rolePermissions) {
      const before = previous?.rolePermissions.find(
        (item) => item.role === config.role,
      );
      if (JSON.stringify(config) === JSON.stringify(before)) continue;
      const record = { ...config, updatedAt: new Date(config.updatedAt) };
      await tx.rolePermission.upsert({
        where: { role: config.role },
        create: record,
        update: record,
      });
    }
    for (const company of changes(state.companies, previous?.companies))
      await tx.company.upsert({
        where: { id: company.id },
        create: company,
        update: company,
      });
    for (const driver of changes(state.drivers, previous?.drivers))
      await tx.driver.upsert({
        where: { id: driver.id },
        create: driver,
        update: driver,
      });
    for (const vehicle of changes(state.vehicles, previous?.vehicles))
      await tx.vehicle.upsert({
        where: { id: vehicle.id },
        create: vehicle,
        update: vehicle,
      });
    for (const route of changes(state.routes, previous?.routes))
      await tx.route.upsert({
        where: { id: route.id },
        create: route,
        update: route,
      });
    for (const trailer of changes(state.trailers, previous?.trailers))
      await tx.trailer.upsert({
        where: { id: trailer.id },
        create: trailer,
        update: trailer,
      });
    const priorTrips = new Map(
      previous?.trips.map((trip) => [trip.id, trip]) ?? [],
    );
    // Release completed/cancelled resources before applying new active assignments.
    const modifiedTrips = changes(state.trips, previous?.trips).sort(
      (a, b) => Number(!isActiveTrip(b)) - Number(!isActiveTrip(a)),
    );
    for (const { events, accounting, withoutAccounting, ...trip } of modifiedTrips) {
      const record = {
        ...trip,
        departureAt: new Date(trip.departureAt),
        estimatedAvailableAt: date(trip.estimatedAvailableAt),
        cancelledAt: date(trip.cancelledAt),
      };
      await tx.trip.upsert({
        where: { id: trip.id },
        create: record,
        update: record,
      });
      const priorTrip = priorTrips.get(trip.id);
      if (
        !withoutAccounting && JSON.stringify(accounting) !== JSON.stringify(priorTrip?.accounting)
      ) {
        const financialData = {
          tripId: trip.id,
          ...accounting,
          currency: accounting.currency ?? "USD",
        };
        await tx.accounting.upsert({
          where: { tripId: trip.id },
          create: financialData,
          update: financialData,
        });
      }
      for (const event of changes(events, priorTrip?.events)) {
        const record = { ...event, tripId: trip.id, at: new Date(event.at) };
        await tx.tripEvent.upsert({
          where: { id: event.id },
          create: record,
          update: record,
        });
      }
    }
    for (const request of changes(state.turnRequests, previous?.turnRequests)) {
      const record = {
        ...request,
        arrivalAt: new Date(request.arrivalAt),
        requestedAt: new Date(request.requestedAt),
        calledAt: date(request.calledAt),
        fulfilledAt: date(request.fulfilledAt),
      };
      await tx.turnRequest.upsert({ where: { id: request.id }, create: record, update: record });
    }
    if (previous) {
      const currentAvailabilityIds = new Set((state.availabilityCheckIns ?? []).map((row) => row.id));
      for (const removed of previous.availabilityCheckIns ?? []) {
        if (!currentAvailabilityIds.has(removed.id))
          await tx.$executeRaw`DELETE FROM "PublicAvailabilityCheckIn" WHERE "id" = ${removed.id}`;
      }
    }
    for (const row of changes(state.availabilityCheckIns ?? [], previous?.availabilityCheckIns ?? [])) {
      await tx.$executeRaw`INSERT INTO "PublicAvailabilityCheckIn" ("id", "sequence", "queuePosition", "assignedTurnNumber", "location", "loadStatus", "loadingWhen", "loadingDate", "enPlanta", "horaEstimadaLlegada", "plate", "driverName", "documentId", "status", "invoiceNumber", "trailerPlate", "destination", "dispatchedAt", "completedAt", "createdAt") VALUES (${row.id}, ${row.sequence}, ${row.queuePosition}, ${row.assignedTurnNumber}, ${row.location}, ${row.loadStatus}, ${row.loadingWhen}, ${date(row.loadingDate)}, ${row.enPlanta}, ${row.horaEstimadaLlegada}, ${row.plate}, ${row.driverName}, ${row.documentId}, ${row.status}, ${row.invoiceNumber}, ${row.trailerPlate}, ${row.destination}, ${date(row.dispatchedAt)}, ${date(row.completedAt)}, ${new Date(row.createdAt)}) ON CONFLICT ("id") DO UPDATE SET "loadingDate" = EXCLUDED."loadingDate", "enPlanta" = EXCLUDED."enPlanta", "horaEstimadaLlegada" = EXCLUDED."horaEstimadaLlegada", "documentId" = EXCLUDED."documentId", "queuePosition" = EXCLUDED."queuePosition", "assignedTurnNumber" = EXCLUDED."assignedTurnNumber", "status" = EXCLUDED."status", "invoiceNumber" = EXCLUDED."invoiceNumber", "trailerPlate" = EXCLUDED."trailerPlate", "destination" = EXCLUDED."destination", "dispatchedAt" = EXCLUDED."dispatchedAt", "completedAt" = EXCLUDED."completedAt"`;
    }
    for (const batch of changes(state.importBatches, previous?.importBatches)) {
      const record = {
        ...batch,
        createdAt: new Date(batch.createdAt),
        confirmedAt: date(batch.confirmedAt),
        options: jsonInput(batch.options),
        rows: jsonInput(batch.rows),
        summary: jsonInput(batch.summary),
      };
      await tx.importBatch.upsert({
        where: { id: batch.id },
        create: record,
        update: record,
      });
    }
    for (const record of changes(state.importRecords, previous?.importRecords))
      await tx.importRecord.upsert({
        where: { id: record.id },
        create: record,
        update: record,
      });
    for (const document of changes(state.documents, previous?.documents)) {
      const record = {
        ...document,
        expiresAt: date(document.expiresAt),
        createdAt: new Date(document.createdAt),
      };
      await tx.documentRecord.upsert({
        where: { id: document.id },
        create: record,
        update: record,
      });
    }
    for (const invoice of changes(state.invoices, previous?.invoices)) {
      const record = {
        ...invoice,
        issuedAt: new Date(invoice.issuedAt),
        dueAt: date(invoice.dueAt),
      };
      await tx.invoice.upsert({
        where: { id: invoice.id },
        create: record,
        update: record,
      });
    }
    for (const payment of changes(state.payments, previous?.payments)) {
      const record = {
        ...payment,
        paidAt: new Date(payment.paidAt),
        reconciledAt: date(payment.reconciledAt),
      };
      await tx.payment.upsert({
        where: { id: payment.id },
        create: record,
        update: record,
      });
    }
    for (const expense of changes(state.expenses, previous?.expenses)) {
      const record = { ...expense, incurredAt: new Date(expense.incurredAt) };
      await tx.expense.upsert({
        where: { id: expense.id },
        create: record,
        update: record,
      });
    }
    for (const draft of changes(state.tripDrafts, previous?.tripDrafts)) {
      const record = { ...draft, departureAt: date(draft.departureAt), createdAt: new Date(draft.createdAt), updatedAt: new Date(draft.updatedAt) };
      await tx.tripDraft.upsert({ where: { id: draft.id }, create: record, update: record });
    }
    for (const tariff of changes(state.routeTariffs, previous?.routeTariffs)) {
      const record = { ...tariff, effectiveFrom: new Date(tariff.effectiveFrom), effectiveTo: date(tariff.effectiveTo), updatedAt: new Date(tariff.updatedAt) };
      await tx.routeTariff.upsert({ where: { id: tariff.id }, create: record, update: record });
    }
    for (const rule of changes(state.routeRequirements, previous?.routeRequirements)) {
      const record = { ...rule, requiredDocuments: jsonInput(rule.requiredDocuments), updatedAt: new Date(rule.updatedAt) };
      await tx.routeRequirement.upsert({ where: { id: rule.id }, create: record, update: record });
    }
    const priorRows = new Set(previous?.routeWorkbookRows.map(row => row.id));
    const changedRows = changes(state.routeWorkbookRows, previous?.routeWorkbookRows);
    const newRows = changedRows.filter(row => !priorRows.has(row.id));
    if (newRows.length) await tx.routeWorkbookRow.createMany({data: newRows});
    for (const row of changedRows.filter(row => priorRows.has(row.id))) {
      await tx.routeWorkbookRow.update({where:{id:row.id},data:{overrides:row.overrides}});
    }
    for (const detail of changes(state.operationDetails, previous?.operationDetails)) {
      const record = { ...detail, reportFields: jsonInput(detail.reportFields), updatedAt: new Date(detail.updatedAt) };
      await tx.operationDetail.upsert({ where: { id: detail.id }, create: record, update: record });
    }
    for (const alias of changes(state.importAliases, previous?.importAliases)) {
      const record = { ...alias, updatedAt: new Date(alias.updatedAt) };
      await tx.importAlias.upsert({ where: { id: alias.id }, create: record, update: record });
    }
    for (const entry of changes(state.audit, previous?.audit))
      await tx.audit.create({ data: { ...entry, at: new Date(entry.at) } });
    for (const session of changes(state.authSessions, previous?.authSessions)) {
      const record = {
        ...session,
        createdAt: new Date(session.createdAt),
        expiresAt: new Date(session.expiresAt),
        revokedAt: date(session.revokedAt),
      };
      await tx.authSession.upsert({
        where: { id: session.id },
        create: record,
        update: record,
      });
    }
    for (const challenge of changes(
      state.authChallenges,
      previous?.authChallenges,
    )) {
      const record = {
        ...challenge,
        createdAt: new Date(challenge.createdAt),
        expiresAt: new Date(challenge.expiresAt),
        usedAt: date(challenge.usedAt),
      };
      await tx.authChallenge.upsert({
        where: { id: challenge.id },
        create: record,
        update: record,
      });
    }
    for (const security of state.userSecurity) {
      if (
        JSON.stringify(security) ===
        JSON.stringify(
          previous?.userSecurity.find(
            (item) => item.userId === security.userId,
          ),
        )
      )
        continue;
      const record = {
        ...security,
        totpPendingExpiresAt: date(security.totpPendingExpiresAt),
      };
      await tx.userSecurity.upsert({
        where: { userId: security.userId },
        create: record,
        update: record,
      });
    }
  }
}
