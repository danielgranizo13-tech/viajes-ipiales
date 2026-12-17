import { z } from "zod";
import type { AppState, Trip } from "../../domain/types";
const day = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((v) => {
    const d = new Date(v + "T12:00:00Z");
    return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === v;
  }, "Fecha inválida.");
export const reportFilterSchema = z
  .object({
    from: day.optional(),
    to: day.optional(),
    route: z.string().trim().max(150).optional(),
    country: z.enum(["Perú", "Colombia"]).optional(),
    company: z.string().trim().max(150).optional(),
    currency: z.enum(["USD", "PEN", "COP"]).optional(),
    status: z
      .enum(["todos", "abiertos", "cerrados", "por-cobrar"])
      .default("todos"),
  })
  .strict()
  .refine(
    (v) => !v.from || !v.to || v.from <= v.to,
    "La fecha inicial no puede superar la fecha final.",
  );
export type ReportFilters = z.infer<typeof reportFilterSchema>;
export function tripCompany(state: AppState, trip: Trip) {
  return (
    state.companies.find((c) => c.id === trip.companyId)?.name ||
    state.vehicles.find((v) => v.id === trip.vehicleId)?.company ||
    ""
  );
}
export function filteredReportState(
  state: AppState,
  filters: ReportFilters,
): AppState {
  const start = filters.from
      ? Date.parse(filters.from + "T00:00:00-05:00")
      : -Infinity,
    end = filters.to
      ? Date.parse(filters.to + "T23:59:59.999-05:00")
      : Infinity;
  return {
    ...state,
    trips: state.trips.filter((trip) => {
      const at = Date.parse(trip.departureAt);
      return (
        !trip.withoutAccounting && at >= start &&
        at <= end &&
        (!filters.country || state.routes.find((r) => r.id === trip.routeId)?.country === filters.country) &&
        (!filters.route ||
          state.routes.find((r) => r.id === trip.routeId)?.name ===
            filters.route) &&
        (!filters.company || tripCompany(state, trip) === filters.company) &&
        (!filters.currency ||
          (trip.accounting.currency || "USD") === filters.currency) &&
        (filters.status === "todos" ||
          (filters.status === "cerrados" && trip.accounting.closed) ||
          (filters.status === "abiertos" && !trip.accounting.closed) ||
          (filters.status === "por-cobrar" && !trip.accounting.paid))
      );
    }),
  };
}
