import {
  AppState,
  Currency,
  Trip,
  Payment,
  isActiveTrip,
} from "../../domain/types";

const rounded = (value: number) =>
  Math.round((value + Number.EPSILON) * 100) / 100;
export function financialTotals(trips: Trip[], payments: Payment[] = []) {
  const totals = new Map<
    Currency,
    {
      currency: Currency;
      freight: number;
      costs: number;
      margin: number;
      pending: number;
    }
  >();
  for (const trip of trips) {
    if (trip.stage === "CANCELADO") continue;
    const currency = trip.accounting.currency ?? "USD";
    const current = totals.get(currency) ?? {
      currency,
      freight: 0,
      costs: 0,
      margin: 0,
      pending: 0,
    };
    current.freight += trip.accounting.freight;
    current.costs += trip.accounting.cost + trip.accounting.fuel;
    if (!trip.accounting.paid)
      current.pending += Math.max(
        0,
        trip.accounting.freight -
          payments
            .filter((p) => p.tripId === trip.id && p.status !== "VOID")
            .reduce((s, p) => s + p.amount, 0),
      );
    totals.set(currency, current);
  }
  const totalsByCurrency = [...totals.values()]
    .map((entry) => ({
      ...entry,
      freight: rounded(entry.freight),
      costs: rounded(entry.costs),
      margin: rounded(entry.freight - entry.costs),
      pending: rounded(entry.pending),
    }))
    .sort((a, b) => a.currency.localeCompare(b.currency));
  const single = totalsByCurrency.length === 1 ? totalsByCurrency[0] : null;
  const empty = totalsByCurrency.length === 0;
  return {
    currency: single?.currency ?? (empty ? "USD" : null),
    freight: single?.freight ?? (empty ? 0 : null),
    costs: single?.costs ?? (empty ? 0 : null),
    margin: single?.margin ?? (empty ? 0 : null),
    pending: single?.pending ?? (empty ? 0 : null),
    totalsByCurrency,
  };
}

/** Aggregate-only payload: no trip IDs, codes, plates, names or contact details. */
export function reportSummary(state: AppState) {
  const grouped = new Map<
    string,
    { name: string; country: string; currency: Currency; trips: Trip[] }
  >();
  for (const trip of state.trips) {
    if (!trip.routeId) continue;
    const route = state.routes.find((entry) => entry.id === trip.routeId);
    const currency = trip.accounting.currency ?? "USD";
    const key = `${trip.routeId}:${currency}`;
    const entry = grouped.get(key) ?? {
      name: route?.name ?? "Sin ruta",
      country: route?.country ?? "Sin país",
      currency,
      trips: [],
    };
    entry.trips.push(trip);
    grouped.set(key, entry);
  }
  return {
    totalTrips: state.trips.length,
    activeTrips: state.trips.filter(isActiveTrip).length,
    completedTrips: state.trips.filter((trip) => trip.stage === "DISPONIBLE")
      .length,
    cancelledTrips: state.trips.filter((trip) => trip.stage === "CANCELADO")
      .length,
    historicalTrips: state.trips.filter(
      (trip) => trip.historical || trip.stage === "HISTORICO",
    ).length,
    ...financialTotals(state.trips.filter((trip) => Boolean(trip.routeId)), state.payments),
    byRoute: [...grouped.values()].map((entry) => {
      const amount = financialTotals(entry.trips, state.payments);
      return {
        name: entry.name,
        country: entry.country,
        currency: entry.currency,
        trips: entry.trips.length,
        freight: amount.freight,
        costs: amount.costs,
        margin: amount.margin,
      };
    }),
  };
}
