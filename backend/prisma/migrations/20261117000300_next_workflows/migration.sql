CREATE TABLE "TripDraft" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "routeId" TEXT,
  "departureAt" TIMESTAMPTZ(3),
  "cargo" VARCHAR(500) NOT NULL DEFAULT '',
  "client" VARCHAR(150) NOT NULL DEFAULT '',
  "vehicleId" TEXT,
  "driverId" TEXT,
  "trailerId" TEXT,
  "status" VARCHAR(20) NOT NULL,
  "tripId" TEXT,
  "createdAt" TIMESTAMPTZ(3) NOT NULL,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  "createdBy" TEXT NOT NULL
);
CREATE INDEX "TripDraft_status_departureAt_idx" ON "TripDraft"("status", "departureAt");

CREATE TABLE "RouteTariff" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "routeId" TEXT NOT NULL,
  "companyId" TEXT,
  "currency" VARCHAR(3) NOT NULL,
  "amount" DECIMAL(14,2) NOT NULL,
  "effectiveFrom" TIMESTAMPTZ(3) NOT NULL,
  "effectiveTo" TIMESTAMPTZ(3),
  "active" BOOLEAN NOT NULL DEFAULT true,
  "note" TEXT NOT NULL DEFAULT '',
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  "updatedBy" TEXT NOT NULL
);
CREATE INDEX "RouteTariff_routeId_companyId_effectiveFrom_idx" ON "RouteTariff"("routeId", "companyId", "effectiveFrom");

CREATE TABLE "RouteRequirement" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "routeId" TEXT NOT NULL UNIQUE,
  "requiredDocuments" JSONB NOT NULL,
  "active" BOOLEAN NOT NULL DEFAULT false,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  "updatedBy" TEXT NOT NULL
);

CREATE TABLE "OperationDetail" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "tripId" TEXT NOT NULL UNIQUE,
  "planilla" VARCHAR(100) NOT NULL DEFAULT '',
  "cpi" VARCHAR(100) NOT NULL DEFAULT '',
  "carrierInvoice" VARCHAR(100) NOT NULL DEFAULT '',
  "cashReference" VARCHAR(100) NOT NULL DEFAULT '',
  "note" TEXT NOT NULL DEFAULT '',
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  "updatedBy" TEXT NOT NULL
);

CREATE TABLE "ImportAlias" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "source" VARCHAR(150) NOT NULL UNIQUE,
  "routeId" TEXT NOT NULL,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  "updatedBy" TEXT NOT NULL
);
