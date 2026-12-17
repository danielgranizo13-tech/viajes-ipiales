CREATE TABLE "RouteWorkbookRow" (
  "id" TEXT PRIMARY KEY,
  "tipo" TEXT NOT NULL CHECK ("tipo" IN ('IPIALES','PERU')),
  "rowNumber" INTEGER NOT NULL,
  "fields" JSONB NOT NULL,
  "overrides" JSONB NOT NULL
);
