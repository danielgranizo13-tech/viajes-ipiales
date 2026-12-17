import type { Permiso, Role } from "@transporte/shared";
export { ROLES } from "@transporte/shared";
export type { Role, Permiso } from "@transporte/shared";
export const OPERATIONAL_STAGES = [
  "PROGRAMADO",
  "CARGANDO",
  "EN_RUTA",
  "DESCARGANDO",
  "RETORNANDO",
  "DESCANSO",
  "DISPONIBLE",
] as const;
export const STAGES = [
  ...OPERATIONAL_STAGES,
  "CANCELADO",
  "HISTORICO",
] as const;
export const ACTIVE_STAGES = OPERATIONAL_STAGES.filter(
  (s) => s !== "DISPONIBLE",
);
export type Stage = (typeof STAGES)[number];
export const isActiveTrip = (trip: Pick<Trip, "stage" | "historical">) =>
  !trip.historical &&
  !["DISPONIBLE", "CANCELADO", "HISTORICO"].includes(trip.stage);
export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  lastLoginAt?: string | null;
  permisos?: Permiso[];
}
export interface StoredUser extends User {
  passwordHash: string;
  active: boolean;
  lastLoginAt: string | null;
}
export interface RolePermissionConfig {
  role: Role;
  permisos: Permiso[];
  updatedAt: string;
  updatedBy: string | null;
}
export interface Company {
  id: string;
  name: string;
  ruc?: string | null;
  active: boolean;
}
export interface Trailer {
  id: string;
  plate: string;
  companyId?: string | null;
  capacity: number;
  active: boolean;
}
export interface Vehicle {
  ownerDriverId?: string | null;
  id: string;
  plate: string;
  company: string;
  capacity: number;
  blocked: boolean;
  companyId?: string | null;
  active?: boolean;
}
export interface Driver {
  id: string;
  name: string;
  phone: string;
  company: string;
  companyId?: string | null;
  active?: boolean;
}
export interface Route {
  id: string;
  name: string;
  origin: string;
  destination: string;
  country: "Colombia" | "Perú";
  cycleDays: number;
  yellowHours: number;
  active?: boolean;
}
export interface TripEvent {
  id: string;
  stage: Stage;
  at: string;
  note: string;
  userName: string;
}
export interface Accounting {
  currency?: Currency;
  freight: number;
  cost: number;
  fuel: number;
  advance: number;
  invoice: string;
  paid: boolean;
  closed: boolean;
}
export interface Trip {
  id: string;
  code: string;
  vehicleId: string;
  driverId: string;
  routeId: string | null;
  declaredRoute?: string | null;
  companyId?: string | null;
  trailerId?: string | null;
  departureAt: string;
  estimatedAvailableAt?: string | null;
  stage: Stage;
  cargo: string;
  client: string;
  blocked: boolean;
  cancellationReason?: string | null;
  cancelledAt?: string | null;
  historical?: boolean;
  sourceReference?: string | null;
  events: TripEvent[];
  withoutAccounting?: true;
  accounting: Accounting;
}
export type TurnRequestStatus = "WAITING" | "CALLED" | "FULFILLED" | "CANCELLED";
export interface TurnRequest {
  id: string;
  code: string;
  tripId: string;
  vehicleId: string;
  driverId: string;
  sequence: number;
  arrivalAt: string;
  requestedAt: string;
  status: TurnRequestStatus;
  calledAt: string | null;
  calledBy: string | null;
  fulfilledAt: string | null;
  newTripId: string | null;
}
export interface PublicAvailabilityCheckIn {
  id: string;
  sequence: number;
  queuePosition: number | null;
  assignedTurnNumber: number | null;
  location: string;
  loadStatus: "LLENO" | "VACIO";
  loadingWhen: "TODAY" | "TOMORROW";
  /** Exact local calendar day selected for loading; null only on legacy records. */
  loadingDate: string | null;
  available: true;
  /** Null only for historical records created before presence was collected. */
  enPlanta: boolean | null;
  horaEstimadaLlegada: string | null;
  plate: string;
  driverName: string;
  documentId: string;
  status: "WAITING" | "CALLED" | "IN_ROUTE" | "COMPLETED";
  invoiceNumber: string | null;
  trailerPlate: string | null;
  destination: string | null;
  dispatchedAt: string | null;
  completedAt: string | null;
  createdAt: string;
}
export interface Audit {
  id: string;
  at: string;
  userName: string;
  action: string;
  detail: string;
}
export interface AppState {
  schemaVersion: 2;
  vehicles: Vehicle[];
  drivers: Driver[];
  routes: Route[];
  trips: Trip[];
  turnRequests: TurnRequest[];
  availabilityCheckIns?: PublicAvailabilityCheckIn[];
  audit: Audit[];
  users: StoredUser[];
  companies: Company[];
  trailers: Trailer[];
  rolePermissions: RolePermissionConfig[];
  importBatches: ImportBatch[];
  importRecords: ImportRecord[];
  documents: DocumentRecord[];
  invoices: Invoice[];
  payments: Payment[];
  expenses: Expense[];
  authSessions: AuthSession[];
  authChallenges: AuthChallenge[];
  userSecurity: UserSecurity[];
  tripDrafts: TripDraft[];
  routeTariffs: RouteTariff[];
  routeRequirements: RouteRequirement[];
  operationDetails: OperationDetail[];
  routeWorkbookRows: RouteWorkbookRow[];
  importAliases: ImportAlias[];
}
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
  createdBy: string;
}
export interface RouteTariff {
  id: string;
  routeId: string;
  companyId: string | null;
  currency: Currency;
  amount: number;
  effectiveFrom: string;
  effectiveTo: string | null;
  active: boolean;
  note: string;
  updatedAt: string;
  updatedBy: string;
}
export interface RouteRequirement {
  id: string;
  routeId: string;
  requiredDocuments: { entityType: "TRIP" | "VEHICLE" | "DRIVER"; category: string }[];
  active: boolean;
  updatedAt: string;
  updatedBy: string;
}
export interface OperationDetail {
  id: string;
  tripId: string;
  planilla: string;
  cpi: string;
  carrierInvoice: string;
  cashReference: string;
  note: string;
  reportFields: Record<string, string | number>;
  updatedAt: string;
  updatedBy: string;
}
export interface RouteWorkbookRow {
  id: string;
  tipo: "IPIALES" | "PERU";
  rowNumber: number;
  fields: Record<string, string | number>;
  overrides: Record<string, string | number>;
}
export interface ImportAlias {
  id: string;
  source: string;
  routeId: string;
  active: boolean;
  updatedAt: string;
  updatedBy: string;
}
export interface AuthSession {
  id: string;
  userId: string;
  tokenHash: string;
  createdAt: string;
  expiresAt: string;
  revokedAt: string | null;
  ip: string;
}
export interface AuthChallenge {
  id: string;
  userId: string;
  tokenHash: string;
  purpose: "TOTP_LOGIN" | "PASSWORD_RESET";
  createdAt: string;
  expiresAt: string;
  usedAt: string | null;
  attempts: number;
}
export interface UserSecurity {
  userId: string;
  totpSecretEncrypted: string | null;
  totpPendingSecretEncrypted: string | null;
  totpPendingExpiresAt: string | null;
  lastTotpTimeStep: number | null;
}
export interface ImportBatch {
  id: string;
  fileName: string;
  sha256: string;
  sheetName: string;
  createdAt: string;
  createdBy: string;
  status: "PREVIEW" | "CONFIRMED";
  confirmedAt?: string | null;
  options: unknown;
  rows: unknown[];
  summary: unknown;
}
export interface ImportRecord {
  id: string;
  batchId: string;
  rowNumber: number;
  fingerprint: string;
  tripId: string;
}
export interface DocumentRecord {
  id: string;
  originalName: string;
  storedName: string;
  mimeType: string;
  size: number;
  sha256: string;
  entityType: "VEHICLE" | "DRIVER" | "TRIP" | "COMPANY" | "AVAILABILITY";
  entityId: string;
  category: string;
  expiresAt?: string | null;
  createdAt: string;
  createdBy: string;
  active: boolean;
}
export type Currency = "USD" | "PEN" | "COP";
export interface Invoice {
  id: string;
  tripId: string;
  number: string;
  currency: Currency;
  total: number;
  issuedAt: string;
  dueAt?: string | null;
  status: "OPEN" | "VOID";
  note: string;
}
export interface Payment {
  id: string;
  tripId: string;
  invoiceId?: string | null;
  currency: Currency;
  amount: number;
  paidAt: string;
  reference: string;
  reconciled: boolean;
  reconciledAt?: string | null;
  reconciledBy?: string | null;
  note: string;
  status?: "ACTIVE" | "VOID";
}
export interface Expense {
  id: string;
  tripId: string;
  category: string;
  amount: number;
  currency: Currency;
  incurredAt: string;
  reference: string;
  note: string;
  status?: "ACTIVE" | "VOID";
}
export interface Availability {
  color: "verde" | "amarillo" | "rojo" | "gris";
  label: string;
  reason: string;
  estimatedAvailableAt: string | null;
  remainingHours: number | null;
}
export interface StateRepository {
  initialize(seed: () => Promise<AppState>): Promise<void>;
  read(): Promise<AppState>;
  mutate<T>(operation: (state: AppState) => T | Promise<T>): Promise<T>;
  close(): Promise<void>;
}
