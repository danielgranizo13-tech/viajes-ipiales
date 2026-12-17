CREATE TABLE "TurnRequest" (
    "id" TEXT NOT NULL,
    "code" VARCHAR(20) NOT NULL,
    "tripId" TEXT NOT NULL,
    "vehicleId" TEXT NOT NULL,
    "driverId" TEXT NOT NULL,
    "sequence" INTEGER NOT NULL,
    "arrivalAt" TIMESTAMPTZ(3) NOT NULL,
    "requestedAt" TIMESTAMPTZ(3) NOT NULL,
    "status" VARCHAR(20) NOT NULL,
    "calledAt" TIMESTAMPTZ(3),
    "calledBy" TEXT,
    "fulfilledAt" TIMESTAMPTZ(3),
    "newTripId" TEXT,
    CONSTRAINT "TurnRequest_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "TurnRequest" ADD CONSTRAINT "TurnRequest_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "Trip"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "TurnRequest" ADD CONSTRAINT "TurnRequest_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "TurnRequest" ADD CONSTRAINT "TurnRequest_driverId_fkey" FOREIGN KEY ("driverId") REFERENCES "Driver"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE UNIQUE INDEX "TurnRequest_code_key" ON "TurnRequest"("code");
CREATE INDEX "TurnRequest_status_requestedAt_sequence_idx" ON "TurnRequest"("status", "requestedAt", "sequence");
CREATE INDEX "TurnRequest_tripId_idx" ON "TurnRequest"("tripId");
CREATE INDEX "TurnRequest_vehicleId_driverId_status_idx" ON "TurnRequest"("vehicleId", "driverId", "status");
