ALTER TABLE "PublicAvailabilityCheckIn"
  ADD COLUMN "status" VARCHAR(20) NOT NULL DEFAULT 'WAITING',
  ADD COLUMN "completedAt" TIMESTAMPTZ(3);

ALTER TABLE "PublicAvailabilityCheckIn"
  ADD CONSTRAINT "PublicAvailabilityCheckIn_status_check"
  CHECK (
    ("status" = 'WAITING' AND "completedAt" IS NULL)
    OR ("status" = 'COMPLETED' AND "completedAt" IS NOT NULL)
  );
