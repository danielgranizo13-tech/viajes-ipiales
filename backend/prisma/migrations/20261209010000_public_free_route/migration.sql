-- A driver-declared route is not a catalog route; keep the original text
-- without inferring country, tariff, or an availability forecast.
ALTER TABLE "Trip" ALTER COLUMN "routeId" DROP NOT NULL;
ALTER TABLE "Trip" ALTER COLUMN "estimatedAvailableAt" DROP NOT NULL;
ALTER TABLE "Trip" ADD COLUMN "declaredRoute" VARCHAR(160);
