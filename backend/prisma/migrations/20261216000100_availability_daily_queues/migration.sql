ALTER TABLE "PublicAvailabilityCheckIn"
  ADD COLUMN "loadingDate" DATE;

UPDATE "PublicAvailabilityCheckIn"
SET "loadingDate" = ("createdAt" AT TIME ZONE 'America/Guayaquil')::date
  + CASE WHEN "loadingWhen" = 'TOMORROW' THEN 1 ELSE 0 END
WHERE "loadingDate" IS NULL;

DROP INDEX "PublicAvailabilityCheckIn_queuePosition_key";

CREATE UNIQUE INDEX "PublicAvailabilityCheckIn_loadingDate_queuePosition_key"
  ON "PublicAvailabilityCheckIn"("loadingDate", "queuePosition");

CREATE INDEX "PublicAvailabilityCheckIn_status_loadingDate_queuePosition_idx"
  ON "PublicAvailabilityCheckIn"("status", "loadingDate", "queuePosition");
