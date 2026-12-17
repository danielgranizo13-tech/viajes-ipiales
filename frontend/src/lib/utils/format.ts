import type { Stage, Accounting, CurrencyTotal } from "../../types";
export const stageList: Stage[] = [
  "PROGRAMADO",
  "CARGANDO",
  "EN_RUTA",
  "DESCARGANDO",
  "RETORNANDO",
  "DESCANSO",
  "DISPONIBLE",
];
export const stageLabels: Record<Stage, string> = {
  PROGRAMADO: "Programado",
  CARGANDO: "Cargando",
  EN_RUTA: "En ruta",
  DESCARGANDO: "Descargando",
  RETORNANDO: "Retornando",
  DESCANSO: "En descanso",
  DISPONIBLE: "Finalizado",
  CANCELADO: "Cancelado",
  HISTORICO: "Histórico",
};
export const isActiveTrip = (stage: Stage) =>
  !["DISPONIBLE", "CANCELADO", "HISTORICO"].includes(stage);
export const roleLabels = {
  ADMIN: "Administrador",
  SUPERVISOR: "Supervisor de operaciones",
  CONTADOR: "Contador",
  GERENCIA: "Gerencia",
};
export function dateTime(value?: string | null) {
  if (!value) return "Sin fecha";
  const d = new Date(value);
  return Number.isNaN(d.getTime())
    ? "Fecha no válida"
    : new Intl.DateTimeFormat("es-EC", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "America/Guayaquil",
      }).format(d);
}
export function dateOnly(value?: string | null) {
  return value
    ? new Intl.DateTimeFormat("es-EC", {
        dateStyle: "medium",
        timeZone: "America/Guayaquil",
      }).format(new Date(value))
    : "Sin fecha";
}
export function money(
  value: number | null | undefined,
  currency: string | null = "USD",
) {
  if (value == null || currency === null) return "Ver por moneda";
  return new Intl.NumberFormat("es-EC", {
    style: "currency",
    currency,
  }).format(value);
}
export function totalsByCurrency(
  records: { accounting: Accounting }[],
): CurrencyTotal[] {
  const groups = new Map<Accounting["currency"], CurrencyTotal>();
  for (const { accounting: a } of records) {
    const total = groups.get(a.currency) || {
      currency: a.currency,
      freight: 0,
      costs: 0,
      margin: 0,
      pending: 0,
    };
    total.freight += a.freight;
    total.costs += a.cost + a.fuel;
    total.margin += a.freight - a.cost - a.fuel;
    total.pending += a.paid ? 0 : a.freight;
    groups.set(a.currency, total);
  }
  return [...groups.values()].sort((a, b) =>
    a.currency.localeCompare(b.currency),
  );
}
export function toLocalInput(value: string = new Date().toISOString()) {
  return new Date(new Date(value).getTime() - 5 * 3600000)
    .toISOString()
    .slice(0, 16);
}
export function fromLocalInput(value: string) {
  return new Date(value + "-05:00").toISOString();
}
