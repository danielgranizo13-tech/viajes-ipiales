CREATE TYPE "Role" AS ENUM ('ADMIN', 'SUPERVISOR', 'CONTADOR');
CREATE TYPE "Stage" AS ENUM ('PROGRAMADO', 'CARGANDO', 'EN_RUTA', 'DESCARGANDO', 'RETORNANDO', 'DESCANSO', 'DISPONIBLE');

CREATE TABLE "User" (
  "id" TEXT PRIMARY KEY,
  "name" VARCHAR(120) NOT NULL,
  "email" VARCHAR(254) NOT NULL,
  "role" "Role" NOT NULL,
  "passwordHash" TEXT NOT NULL,
  "active" BOOLEAN NOT NULL DEFAULT true
);
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

CREATE TABLE "Vehicle" (
  "id" TEXT PRIMARY KEY,
  "plate" VARCHAR(30) NOT NULL,
  "company" VARCHAR(150) NOT NULL,
  "capacity" DOUBLE PRECISION NOT NULL CHECK ("capacity" > 0 AND "capacity" < 'Infinity'::float8),
  "blocked" BOOLEAN NOT NULL DEFAULT false
);
CREATE UNIQUE INDEX "Vehicle_plate_key" ON "Vehicle"("plate");

CREATE TABLE "Driver" (
  "id" TEXT PRIMARY KEY,
  "name" VARCHAR(120) NOT NULL,
  "phone" VARCHAR(40) NOT NULL,
  "company" VARCHAR(150) NOT NULL
);

CREATE TABLE "Route" (
  "id" TEXT PRIMARY KEY,
  "name" VARCHAR(150) NOT NULL,
  "origin" VARCHAR(120) NOT NULL,
  "destination" VARCHAR(120) NOT NULL,
  "country" VARCHAR(20) NOT NULL CHECK ("country" IN ('Colombia', 'Perú')),
  "cycleDays" DOUBLE PRECISION NOT NULL CHECK ("cycleDays" > 0 AND "cycleDays" < 'Infinity'::float8),
  "yellowHours" DOUBLE PRECISION NOT NULL CHECK ("yellowHours" > 0 AND "yellowHours" < 'Infinity'::float8)
);

CREATE TABLE "Trip" (
  "id" TEXT PRIMARY KEY,
  "code" VARCHAR(40) NOT NULL,
  "vehicleId" TEXT NOT NULL,
  "driverId" TEXT NOT NULL,
  "routeId" TEXT NOT NULL,
  "departureAt" TIMESTAMPTZ(3) NOT NULL,
  "estimatedAvailableAt" TIMESTAMPTZ(3) NOT NULL,
  "stage" "Stage" NOT NULL,
  "cargo" VARCHAR(500) NOT NULL,
  "client" VARCHAR(150) NOT NULL,
  "blocked" BOOLEAN NOT NULL DEFAULT false,
  CONSTRAINT "Trip_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "Trip_driverId_fkey" FOREIGN KEY ("driverId") REFERENCES "Driver"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "Trip_routeId_fkey" FOREIGN KEY ("routeId") REFERENCES "Route"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "Trip_estimate_after_departure" CHECK ("estimatedAvailableAt" >= "departureAt")
);
CREATE UNIQUE INDEX "Trip_code_key" ON "Trip"("code");
CREATE INDEX "Trip_departureAt_idx" ON "Trip"("departureAt");
CREATE INDEX "Trip_routeId_stage_idx" ON "Trip"("routeId", "stage");
CREATE UNIQUE INDEX "Trip_one_active_vehicle" ON "Trip"("vehicleId") WHERE "stage" <> 'DISPONIBLE';
CREATE UNIQUE INDEX "Trip_one_active_driver" ON "Trip"("driverId") WHERE "stage" <> 'DISPONIBLE';

CREATE TABLE "TripEvent" (
  "id" TEXT PRIMARY KEY,
  "tripId" TEXT NOT NULL,
  "stage" "Stage" NOT NULL,
  "at" TIMESTAMPTZ(3) NOT NULL,
  "note" VARCHAR(2000) NOT NULL,
  "userName" VARCHAR(120) NOT NULL,
  CONSTRAINT "TripEvent_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "Trip"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "TripEvent_tripId_at_idx" ON "TripEvent"("tripId", "at");

CREATE TABLE "Accounting" (
  "tripId" TEXT PRIMARY KEY,
  "freight" DECIMAL(14,2) NOT NULL CHECK ("freight" >= 0),
  "cost" DECIMAL(14,2) NOT NULL CHECK ("cost" >= 0),
  "fuel" DECIMAL(14,2) NOT NULL CHECK ("fuel" >= 0),
  "advance" DECIMAL(14,2) NOT NULL CHECK ("advance" >= 0),
  "invoice" VARCHAR(100) NOT NULL DEFAULT '',
  "paid" BOOLEAN NOT NULL DEFAULT false,
  "closed" BOOLEAN NOT NULL DEFAULT false,
  CONSTRAINT "Accounting_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "Trip"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "Accounting_closed_invoice" CHECK (NOT "closed" OR LENGTH(TRIM("invoice")) > 0)
);

CREATE TABLE "Audit" (
  "id" TEXT PRIMARY KEY,
  "at" TIMESTAMPTZ(3) NOT NULL,
  "userName" VARCHAR(120) NOT NULL,
  "action" VARCHAR(100) NOT NULL,
  "detail" TEXT NOT NULL
);
CREATE INDEX "Audit_at_idx" ON "Audit"("at");
