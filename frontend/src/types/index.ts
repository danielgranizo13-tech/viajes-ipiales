import type { Role, Permiso } from "@transporte/shared";
export type { Role, Permiso } from "@transporte/shared";
export type Stage =
  | "PROGRAMADO"
  | "CARGANDO"
  | "EN_RUTA"
  | "DESCARGANDO"
  | "RETORNANDO"
  | "DESCANSO"
  | "DISPONIBLE"
  | "CANCELADO"
  | "HISTORICO";
export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  active?: boolean;
  permisos: Permiso[];
  lastLoginAt?: string | null;
}
export interface LoginChallenge {
  requiresTotp: true;
  challengeToken: string;
  expiresAt: string;
}
export interface Vehicle {
  ownerDriverId?: string | null;
  id: string;
  plate: string;
  company: string;
  companyId?: string | null;
  capacity: number;
  blocked: boolean;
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
  currency: "USD" | "PEN" | "COP";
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
  cancellationReason?: string | null;
  cancelledAt?: string | null;
  departureAt: string;
  estimatedAvailableAt?: string | null;
  stage: Stage;
  cargo: string;
  client: string;
  blocked: boolean;
  events: TripEvent[];
  accounting?: Accounting;
  historical?: boolean;
  sourceReference?: string | null;
}
export interface Audit {
  id: string;
  at: string;
  userName: string;
  action: string;
  detail: string;
}
export interface AppData {
  companies?: Company[];
  trailers?: Trailer[];
  vehicles: Vehicle[];
  drivers: Driver[];
  routes: Route[];
  trips: Trip[];
  audit: Audit[];
  users?: User[];
  meta: { demo: boolean; currency: string; timeZone: string };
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
export interface AvailabilityRow {
  vehicle: Vehicle;
  tripId: string | null;
  color: "verde" | "amarillo" | "rojo" | "gris";
  label: string;
  reason: string;
  estimatedAvailableAt: string | null;
  remainingHours: number | null;
}
export interface AccountingTrip {
  id: string;
  code: string;
  client: string;
  cargo: string;
  departureAt: string;
  stage: Stage;
  routeName: string;
  country: string;
  companyName?: string;
  accounting: Accounting;
  historical?: boolean;
}
export interface ReportSummary {
  totalTrips: number;
  activeTrips: number;
  completedTrips: number;
  cancelledTrips: number;
  currency: Accounting["currency"] | null;
  freight: number | null;
  costs: number | null;
  margin: number | null;
  totalsByCurrency: CurrencyTotal[];
  byRoute: {
    name: string;
    country: string;
    currency: Accounting["currency"];
    trips: number;
    freight: number | null;
    costs: number | null;
    margin: number | null;
  }[];
}
export interface ReportOptions {
  routes: string[];
  companies: string[];
}
export interface Dashboard {
  views: {
    operativo?: {
      activeTrips: number;
      availableVehicles: number;
      soonAvailableVehicles: number;
      blockedVehicles: number;
      overdueTrips: number;
    };
    financiero?: {
      currency: Accounting["currency"] | null;
      freight: number | null;
      costs: number | null;
      margin: number | null;
      pending: number | null;
      closedTrips: number;
      totalsByCurrency: CurrencyTotal[];
    };
    ejecutivo?: ReportSummary;
  };
  meta: { currency: string; timeZone: string; demo: boolean };
}
export interface CurrencyTotal {
  currency: Accounting["currency"];
  freight: number;
  costs: number;
  margin: number;
  pending: number;
}
export interface RolePermissions {
  role: Role;
  permisos: Permiso[];
  updatedAt?: string | null;
  updatedBy?: string | null;
}
