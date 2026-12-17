ALTER TABLE "DocumentRecord"
  DROP CONSTRAINT "DocumentRecord_entityType_check";

ALTER TABLE "DocumentRecord"
  ADD CONSTRAINT "DocumentRecord_entityType_check"
  CHECK ("entityType" IN ('VEHICLE','DRIVER','TRIP','COMPANY','AVAILABILITY'));
