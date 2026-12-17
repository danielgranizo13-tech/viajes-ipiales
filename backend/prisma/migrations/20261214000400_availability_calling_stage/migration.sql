ALTER TABLE "PublicAvailabilityCheckIn"
  DROP CONSTRAINT "PublicAvailabilityCheckIn_status_check",
  ADD CONSTRAINT "PublicAvailabilityCheckIn_status_check"
    CHECK ("status" IN ('WAITING', 'CALLED', 'IN_ROUTE', 'COMPLETED'));
