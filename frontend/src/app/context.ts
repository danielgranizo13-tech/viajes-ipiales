import { createContext, useContext } from "react";
import type {
  User,
  AppData,
  AvailabilityRow,
  Dashboard,
  AccountingTrip,
  ReportSummary,
  RolePermissions,
  Permiso,
  ReportOptions,
} from "../types";
export interface AppContextValue {
  user: User;
  data: AppData;
  dashboard: Dashboard;
  accountingTrips: AccountingTrip[];
  reportSummary: ReportSummary | null;
  reportRecords: AccountingTrip[];
  reportOptions: ReportOptions;
  roles: RolePermissions[];
  permisos: Permiso[];
  can: (permission: Permiso) => boolean;
  availability: AvailabilityRow[];
  refresh: () => Promise<void>;
  mutate: <T = unknown>(
    path: string,
    method: string,
    body?: unknown,
  ) => Promise<T>;
  notify: (message: string) => void;
}
export const AppContext = createContext<AppContextValue | null>(null);
export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("Falta el proveedor de la aplicación");
  return ctx;
}
