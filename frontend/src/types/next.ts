export type Currency = "USD" | "PEN" | "COP";

export interface AgendaVehicle {
  vehicleId: string;
  plate: string;
  companyId: string | null;
  tripId: string | null;
  stage: string | null;
  color: "verde" | "amarillo" | "rojo" | "gris";
  label: string;
  reason: string;
  estimatedAvailableAt: string | null;
  daysUntilEstimate: number | null;
  withinHorizon: boolean;
  confidence: "CONFIRMED" | "ESTIMATED" | "UNKNOWN";
  draftCount: number;
}
export interface FleetAgenda { generatedAt: string; horizonDays: number; vehicles: AgendaVehicle[] }
export interface TripDraft {
  id: string;
  routeId: string | null;
  departureAt: string | null;
  cargo: string;
  client: string;
  vehicleId: string | null;
  driverId: string | null;
  trailerId: string | null;
  status: "DRAFT" | "DISPATCHED" | "CANCELLED";
  tripId: string | null;
  createdAt: string;
  updatedAt: string;
}
export interface ImportAlias { id: string; source: string; routeId: string; active: boolean; updatedAt: string }
export interface ImportQuality {
  batchId: string;
  status: "PREVIEW" | "CONFIRMED";
  fileName: string;
  sheetName: string;
  counts: { total: number; eligible: number; invalid: number; duplicate: number; imported: number; pending: number };
  issues: { message: string; count: number }[];
  routes: { source: string; count: number; matched: number; routeId: string | null }[];
  financials: null | { currency: Currency; eligible: { freight: number; cost: number; fuel: number; advance: number }; imported: { freight: number; cost: number; fuel: number; advance: number } };
  note: string;
}
export interface RouteTariff {
  id: string; routeId: string; companyId: string | null; currency: Currency; amount: number;
  effectiveFrom: string; effectiveTo: string | null; active: boolean; note: string; updatedAt: string;
}
export interface TariffOptions {
  routes: { id: string; name: string; country: string }[];
  companies: { id: string; name: string }[];
}
export interface DocumentRequirement { entityType: "TRIP" | "VEHICLE" | "DRIVER"; category: string }
export interface RouteRequirements { routeId: string; requiredDocuments: DocumentRequirement[]; active: boolean }
export interface OperationDetail {
  tripId: string; code: string; country: "Colombia" | "Perú";
  fields: null | { planilla: string; cpi: string; carrierInvoice: string; cashReference: string; note: string };
  reportFields?: Record<string, string | number>;
  readiness: { policyActive: boolean; requiredDocuments: DocumentRequirement[]; missingDocuments: DocumentRequirement[]; canClose: boolean };
}
export interface OperationsMetrics {
  generatedAt: string; basis: string;
  totals: { trips: number; active: number; completedWithEvents: number; overdue: number; withoutUpdate24h: number };
  byRoute: { routeId?: string; routeName: string; country: string; plannedCycleDays: number; totalTrips: number; activeTrips: number; completedWithEvents: number; averageActualDays: number | null; overdueTrips: number; withoutUpdate24h: number }[];
}
