-- Additive migration: existing users, trips and accounting records remain intact.
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "lastLoginAt" TIMESTAMPTZ(3);
ALTER TABLE "Vehicle" ADD COLUMN IF NOT EXISTS "companyId" TEXT;
ALTER TABLE "Vehicle" ADD COLUMN IF NOT EXISTS "active" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "Driver" ADD COLUMN IF NOT EXISTS "companyId" TEXT;
ALTER TABLE "Driver" ADD COLUMN IF NOT EXISTS "active" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "Route" ADD COLUMN IF NOT EXISTS "active" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "Trip" ADD COLUMN IF NOT EXISTS "trailerId" TEXT;
ALTER TABLE "Trip" ADD COLUMN IF NOT EXISTS "companyId" TEXT;
ALTER TABLE "Trip" ADD COLUMN IF NOT EXISTS "cancellationReason" TEXT;
ALTER TABLE "Trip" ADD COLUMN IF NOT EXISTS "cancelledAt" TIMESTAMPTZ(3);
ALTER TABLE "Trip" ADD COLUMN IF NOT EXISTS "historical" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Trip" ADD COLUMN IF NOT EXISTS "sourceReference" TEXT;
ALTER TABLE "Accounting" ADD COLUMN IF NOT EXISTS "currency" VARCHAR(3) NOT NULL DEFAULT 'USD';
ALTER TABLE "Vehicle" DROP CONSTRAINT IF EXISTS "Vehicle_capacity_check";
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='Vehicle_capacity_valid') THEN
    ALTER TABLE "Vehicle" ADD CONSTRAINT "Vehicle_capacity_valid" CHECK ("capacity" >= 0 AND "capacity" < 'Infinity'::float8 AND (NOT "active" OR "capacity" > 0));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='Accounting_currency_valid') THEN
    ALTER TABLE "Accounting" ADD CONSTRAINT "Accounting_currency_valid" CHECK ("currency" IN ('USD','PEN','COP'));
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "RolePermission" (
  "role" "Role" PRIMARY KEY, "permisos" TEXT[] NOT NULL,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL, "updatedBy" TEXT
);
CREATE TABLE IF NOT EXISTS "Company" (
  "id" TEXT PRIMARY KEY, "name" VARCHAR(150) NOT NULL,
  "ruc" VARCHAR(40), "active" BOOLEAN NOT NULL DEFAULT true
);
CREATE UNIQUE INDEX IF NOT EXISTS "Company_name_key" ON "Company"("name");
CREATE TABLE IF NOT EXISTS "Trailer" (
  "id" TEXT PRIMARY KEY, "plate" VARCHAR(30) NOT NULL, "companyId" TEXT,
  "capacity" DOUBLE PRECISION NOT NULL,
  "active" BOOLEAN NOT NULL DEFAULT true,
  CONSTRAINT "Trailer_capacity_valid" CHECK ("capacity" >= 0 AND "capacity" < 'Infinity'::float8 AND (NOT "active" OR "capacity" > 0)),
  CONSTRAINT "Trailer_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "Trailer_plate_key" ON "Trailer"("plate");

-- Deterministic UUIDs match legacyCompanyId() in the JSON migration.
WITH names AS (
  SELECT "company" FROM "Vehicle" UNION SELECT "company" FROM "Driver"
), grouped AS (
  SELECT lower(regexp_replace(btrim("company"), '\s+', ' ', 'g')) AS key,
         min(regexp_replace(btrim("company"), '\s+', ' ', 'g')) AS name
  FROM names WHERE length(btrim("company")) > 0 GROUP BY 1
), hashes AS (SELECT key, name, md5(key) AS hash FROM grouped)
INSERT INTO "Company" ("id", "name", "active")
SELECT substr(hash,1,8)||'-'||substr(hash,9,4)||'-5'||substr(hash,14,3)||'-8'||substr(hash,18,3)||'-'||substr(hash,21,12), name, true
FROM hashes ON CONFLICT DO NOTHING;
UPDATE "Vehicle" v SET "companyId"=c."id" FROM "Company" c
WHERE v."companyId" IS NULL AND lower(regexp_replace(btrim(v."company"), '\s+', ' ', 'g'))=lower(regexp_replace(btrim(c."name"), '\s+', ' ', 'g'));
UPDATE "Driver" d SET "companyId"=c."id" FROM "Company" c
WHERE d."companyId" IS NULL AND lower(regexp_replace(btrim(d."company"), '\s+', ' ', 'g'))=lower(regexp_replace(btrim(c."name"), '\s+', ' ', 'g'));
UPDATE "Trip" t SET "companyId"=v."companyId" FROM "Vehicle" v WHERE t."vehicleId"=v."id" AND t."companyId" IS NULL;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='Vehicle_companyId_fkey') THEN
    ALTER TABLE "Vehicle" ADD CONSTRAINT "Vehicle_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='Driver_companyId_fkey') THEN
    ALTER TABLE "Driver" ADD CONSTRAINT "Driver_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='Trip_trailerId_fkey') THEN
    ALTER TABLE "Trip" ADD CONSTRAINT "Trip_trailerId_fkey" FOREIGN KEY ("trailerId") REFERENCES "Trailer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='Trip_companyId_fkey') THEN
    ALTER TABLE "Trip" ADD CONSTRAINT "Trip_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

-- Released, cancelled and imported historical trips do not reserve resources.
DROP INDEX IF EXISTS "Trip_one_active_vehicle";
DROP INDEX IF EXISTS "Trip_one_active_driver";
CREATE UNIQUE INDEX "Trip_one_active_vehicle" ON "Trip"("vehicleId") WHERE NOT "historical" AND "stage" NOT IN ('DISPONIBLE', 'CANCELADO', 'HISTORICO');
CREATE UNIQUE INDEX "Trip_one_active_driver" ON "Trip"("driverId") WHERE NOT "historical" AND "stage" NOT IN ('DISPONIBLE', 'CANCELADO', 'HISTORICO');
CREATE UNIQUE INDEX IF NOT EXISTS "Trip_one_active_trailer" ON "Trip"("trailerId") WHERE "trailerId" IS NOT NULL AND NOT "historical" AND "stage" NOT IN ('DISPONIBLE', 'CANCELADO', 'HISTORICO');

CREATE TABLE IF NOT EXISTS "ImportBatch" (
  "id" TEXT PRIMARY KEY, "fileName" TEXT NOT NULL, "sha256" VARCHAR(64) NOT NULL, "sheetName" TEXT NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL, "createdBy" TEXT NOT NULL,
  "status" VARCHAR(20) NOT NULL CHECK ("status" IN ('PREVIEW','CONFIRMED')),
  "confirmedAt" TIMESTAMPTZ(3), "options" JSONB NOT NULL, "rows" JSONB NOT NULL, "summary" JSONB NOT NULL
);
CREATE INDEX IF NOT EXISTS "ImportBatch_createdAt_idx" ON "ImportBatch"("createdAt");
CREATE TABLE IF NOT EXISTS "ImportRecord" (
  "id" TEXT PRIMARY KEY, "batchId" TEXT NOT NULL, "rowNumber" INTEGER NOT NULL CHECK ("rowNumber">0),
  "fingerprint" TEXT NOT NULL, "tripId" TEXT NOT NULL,
  CONSTRAINT "ImportRecord_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "ImportBatch"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "ImportRecord_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "Trip"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "ImportRecord_fingerprint_key" ON "ImportRecord"("fingerprint");
CREATE INDEX IF NOT EXISTS "ImportRecord_batchId_idx" ON "ImportRecord"("batchId");
CREATE TABLE IF NOT EXISTS "DocumentRecord" (
  "id" TEXT PRIMARY KEY, "originalName" TEXT NOT NULL, "storedName" TEXT NOT NULL,
  "mimeType" VARCHAR(150) NOT NULL, "size" INTEGER NOT NULL CHECK ("size">=0), "sha256" VARCHAR(64) NOT NULL,
  "entityType" VARCHAR(20) NOT NULL CHECK ("entityType" IN ('VEHICLE','DRIVER','TRIP','COMPANY')),
  "entityId" TEXT NOT NULL, "category" VARCHAR(100) NOT NULL, "expiresAt" TIMESTAMPTZ(3),
  "createdAt" TIMESTAMPTZ(3) NOT NULL, "createdBy" TEXT NOT NULL, "active" BOOLEAN NOT NULL DEFAULT true
);
CREATE UNIQUE INDEX IF NOT EXISTS "DocumentRecord_storedName_key" ON "DocumentRecord"("storedName");
CREATE INDEX IF NOT EXISTS "DocumentRecord_entityType_entityId_idx" ON "DocumentRecord"("entityType","entityId");
CREATE INDEX IF NOT EXISTS "DocumentRecord_expiresAt_idx" ON "DocumentRecord"("expiresAt");
CREATE TABLE IF NOT EXISTS "Invoice" (
  "id" TEXT PRIMARY KEY, "tripId" TEXT NOT NULL, "number" VARCHAR(100) NOT NULL,
  "currency" VARCHAR(3) NOT NULL CHECK ("currency" IN ('USD','PEN','COP')),
  "total" DECIMAL(14,2) NOT NULL CHECK ("total">=0), "issuedAt" TIMESTAMPTZ(3) NOT NULL, "dueAt" TIMESTAMPTZ(3),
  "status" VARCHAR(10) NOT NULL CHECK ("status" IN ('OPEN','VOID')), "note" TEXT NOT NULL,
  CONSTRAINT "Invoice_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "Trip"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "Invoice_tripId_idx" ON "Invoice"("tripId");
CREATE TABLE IF NOT EXISTS "Payment" (
  "id" TEXT PRIMARY KEY, "tripId" TEXT NOT NULL, "invoiceId" TEXT,
  "currency" VARCHAR(3) NOT NULL CHECK ("currency" IN ('USD','PEN','COP')), "amount" DECIMAL(14,2) NOT NULL CHECK ("amount">0),
  "paidAt" TIMESTAMPTZ(3) NOT NULL, "reference" VARCHAR(200) NOT NULL, "reconciled" BOOLEAN NOT NULL DEFAULT false,
  "reconciledAt" TIMESTAMPTZ(3), "reconciledBy" TEXT, "note" TEXT NOT NULL,
  CONSTRAINT "Payment_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "Trip"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "Payment_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "Invoice"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "Payment_tripId_idx" ON "Payment"("tripId");
CREATE TABLE IF NOT EXISTS "Expense" (
  "id" TEXT PRIMARY KEY, "tripId" TEXT NOT NULL, "category" VARCHAR(100) NOT NULL,
  "amount" DECIMAL(14,2) NOT NULL CHECK ("amount">0), "currency" VARCHAR(3) NOT NULL CHECK ("currency" IN ('USD','PEN','COP')),
  "incurredAt" TIMESTAMPTZ(3) NOT NULL, "reference" VARCHAR(200) NOT NULL, "note" TEXT NOT NULL,
  CONSTRAINT "Expense_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "Trip"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "Expense_tripId_idx" ON "Expense"("tripId");
