BEGIN;

ALTER TABLE "Vehicle"
  DROP CONSTRAINT "Vehicle_capacity_valid",
  ADD CONSTRAINT "Vehicle_capacity_valid"
    CHECK ("capacity" >= 0 AND "capacity" < 'Infinity'::float8);

ALTER TABLE "Trailer"
  DROP CONSTRAINT "Trailer_capacity_valid",
  ADD CONSTRAINT "Trailer_capacity_valid"
    CHECK ("capacity" >= 0 AND "capacity" < 'Infinity'::float8);

COMMIT;
