ALTER TABLE "PublicAvailabilityCheckIn"
  ADD COLUMN "queuePosition" INTEGER,
  ADD COLUMN "assignedTurnNumber" INTEGER,
  ADD COLUMN "invoiceNumber" VARCHAR(80),
  ADD COLUMN "trailerPlate" VARCHAR(30),
  ADD COLUMN "destination" VARCHAR(160),
  ADD COLUMN "dispatchedAt" TIMESTAMPTZ(3);

UPDATE "PublicAvailabilityCheckIn"
SET "queuePosition" = "sequence"
WHERE "status" = 'WAITING';

ALTER TABLE "PublicAvailabilityCheckIn"
  DROP CONSTRAINT "PublicAvailabilityCheckIn_status_check",
  ADD CONSTRAINT "PublicAvailabilityCheckIn_status_check"
    CHECK ("status" IN ('WAITING', 'IN_ROUTE', 'COMPLETED')),
  ADD CONSTRAINT "PublicAvailabilityCheckIn_queue_position_check"
    CHECK (
      ("status" = 'WAITING' AND "queuePosition" IS NOT NULL)
      OR ("status" <> 'WAITING' AND "queuePosition" IS NULL)
    );

CREATE UNIQUE INDEX "PublicAvailabilityCheckIn_queuePosition_key"
  ON "PublicAvailabilityCheckIn"("queuePosition");
CREATE INDEX "PublicAvailabilityCheckIn_status_queuePosition_idx"
  ON "PublicAvailabilityCheckIn"("status", "queuePosition");
