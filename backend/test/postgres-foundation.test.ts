import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { PrismaRepository } from "../src/database/prisma.repository";
import { legacyCompanyId } from "../src/domain/state-migration";

// Opt-in: use a disposable database migrated from the v1 fixture, never the application database.
const url =
  process.env.RUN_POSTGRES_TESTS === "1"
    ? process.env.DATABASE_URL
    : process.env.RUTA_TEST_DATABASE_URL;
test(
  "PostgreSQL migra v1, conserva historia y persiste las nuevas colecciones",
  { skip: !url },
  async () => {
    const parsed = new URL(url!);
    assert.match(parsed.pathname, /^\/transporte_validation_\d+$/);
    assert.equal(parsed.hostname, "127.0.0.1");
    assert.equal(parsed.port, "55432");
    const repository = new PrismaRepository(url);
    try {
      await repository.initialize(async () => {
        throw new Error("No debe inicializar datos nuevos");
      });
      const initial = await repository.read();
      assert.equal(
        initial.users.find((user) => user.id === "legacy-user")!.passwordHash,
        "preserved-hash",
      );
      assert.equal(
        initial.trips.find((trip) => trip.id === "legacy-trip")!.accounting
          .freight,
        250,
      );
      assert.equal(
        initial.vehicles[0].companyId,
        legacyCompanyId("Operadora Sur"),
      );
      assert.equal(initial.trips[0].companyId, initial.vehicles[0].companyId);
      assert.equal(initial.rolePermissions.length, 4);
      assert.equal(initial.audit[0].detail, "Preserve this");
      const tag = randomUUID();
      const at = new Date().toISOString();
      const companyId = initial.vehicles[0].companyId!;
      await repository.mutate((state) => {
        const trip = structuredClone(state.trips[0]);
        trip.id = `history-${tag}`;
        trip.code = `H-${tag.slice(0, 8)}`;
        trip.stage = "HISTORICO";
        trip.historical = true;
        trip.events = [];
        state.trips.push(trip);
        state.vehicles.push({
          id: `inactive-${tag}`,
          plate: `IN-${tag.slice(0, 8)}`,
          company: "Operadora Sur",
          companyId,
          capacity: 0,
          active: false,
          blocked: false,
        });
        state.trailers.push({
          id: `trailer-${tag}`,
          plate: `TR-${tag.slice(0, 8)}`,
          companyId,
          capacity: 0,
          active: false,
        });
        state.importBatches.push({
          id: tag,
          fileName: "test.xlsx",
          sha256: "a".repeat(64),
          sheetName: "Hoja1",
          createdAt: at,
          createdBy: "legacy-user",
          status: "CONFIRMED",
          confirmedAt: at,
          options: { currency: "PEN" },
          rows: [{ number: 1 }],
          summary: { count: 1 },
        });
        state.importRecords.push({
          id: `record-${tag}`,
          batchId: tag,
          rowNumber: 1,
          fingerprint: tag,
          tripId: trip.id,
        });
        state.documents.push({
          id: tag,
          originalName: "test.pdf",
          storedName: `${tag}.pdf`,
          mimeType: "application/pdf",
          size: 20,
          sha256: "b".repeat(64),
          entityType: "TRIP",
          entityId: trip.id,
          category: "Guía",
          createdAt: at,
          createdBy: "legacy-user",
          active: true,
        });
        state.invoices.push({
          id: tag,
          tripId: trip.id,
          number: `I-${tag.slice(0, 8)}`,
          currency: "PEN",
          total: 500.25,
          issuedAt: at,
          status: "OPEN",
          note: "",
        });
        state.payments.push({
          id: tag,
          tripId: trip.id,
          invoiceId: tag,
          currency: "PEN",
          amount: 100.25,
          paidAt: at,
          reference: "Transferencia",
          reconciled: false,
          note: "",
        });
        state.expenses.push({
          id: tag,
          tripId: trip.id,
          category: "Combustible",
          amount: 50.5,
          currency: "PEN",
          incurredAt: at,
          reference: "Recibo",
          note: "",
        });
        state.authSessions.push({
          id: tag,
          userId: "legacy-user",
          tokenHash: tag.replaceAll("-", "").repeat(2),
          createdAt: at,
          expiresAt: at,
          revokedAt: null,
          ip: "127.0.0.1",
        });
        state.authChallenges.push({
          id: tag,
          userId: "legacy-user",
          tokenHash: tag.replaceAll("-", "").repeat(2),
          purpose: "PASSWORD_RESET",
          createdAt: at,
          expiresAt: at,
          usedAt: null,
          attempts: 0,
        });
        const security = {
          userId: "legacy-user",
          totpSecretEncrypted: "encrypted-test-fixture",
          totpPendingSecretEncrypted: null,
          totpPendingExpiresAt: null,
          lastTotpTimeStep: 123,
        };
        const existingSecurity = state.userSecurity.find(
          (item) => item.userId === "legacy-user",
        );
        if (existingSecurity) Object.assign(existingSecurity, security);
        else state.userSecurity.push(security);
      });
      const after = await repository.read();
      assert.equal(
        after.payments.find((item) => item.id === tag)!.amount,
        100.25,
      );
      assert.equal(
        after.invoices.find((item) => item.id === tag)!.currency,
        "PEN",
      );
      assert.deepEqual(
        after.importBatches.find((item) => item.id === tag)!.rows,
        [{ number: 1 }],
      );
      assert.equal(
        after.authSessions.find((item) => item.id === tag)!.revokedAt,
        null,
      );
      assert.equal(after.userSecurity[0].lastTotpTimeStep, 123);
      await assert.rejects(
        repository.mutate((state) => {
          const trip = structuredClone(
            state.trips.find((item) => item.id === "legacy-trip")!,
          );
          trip.id = `conflict-${tag}`;
          trip.code = `C-${tag.slice(0, 8)}`;
          trip.events = [];
          state.trips.push(trip);
        }),
        /Unique constraint/,
      );
      assert.equal(
        (await repository.read()).trips.some(
          (trip) => trip.id === `conflict-${tag}`,
        ),
        false,
      );
      await assert.rejects(
        repository.mutate((state) => {
          state.audit[0].detail = "modified";
        }),
        /inmutable/,
      );
    } finally {
      await repository.close();
    }
  },
);
