CREATE TABLE "PublicAvailabilityCheckIn" (
  "id" TEXT NOT NULL,
  "sequence" INTEGER NOT NULL,
  "location" VARCHAR(160) NOT NULL,
  "loadStatus" VARCHAR(10) NOT NULL,
  "loadingWhen" VARCHAR(10) NOT NULL,
  "plate" VARCHAR(30) NOT NULL,
  "driverName" VARCHAR(120) NOT NULL,
  "documentId" TEXT NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "PublicAvailabilityCheckIn_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "PublicAvailabilityCheckIn_sequence_key" ON "PublicAvailabilityCheckIn"("sequence");
CREATE UNIQUE INDEX "PublicAvailabilityCheckIn_documentId_key" ON "PublicAvailabilityCheckIn"("documentId");
CREATE INDEX "PublicAvailabilityCheckIn_createdAt_idx" ON "PublicAvailabilityCheckIn"("createdAt");
