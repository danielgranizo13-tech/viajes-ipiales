ALTER TABLE "PublicAvailabilityCheckIn"
  ADD COLUMN "enPlanta" BOOLEAN,
  ADD COLUMN "horaEstimadaLlegada" VARCHAR(5);

-- Historical registrations predate presence collection; retain an explicit unknown state.
