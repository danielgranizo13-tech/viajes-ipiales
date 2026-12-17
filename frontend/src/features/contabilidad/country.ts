import type { CountryScope } from "../reportes/components/CountrySelect";

const preference = "transporteops.contabilidad.pais";
export function accountingCountry(query: string | null, tripCountry?: string): CountryScope {
  for (const value of [query, tripCountry, sessionStorage.getItem(preference)]) {
    if (value === "Colombia" || value === "Perú" || value === "todos") return value;
  }
  return "Colombia";
}
export function rememberCountry(country: CountryScope) {
  sessionStorage.setItem(preference, country);
}
