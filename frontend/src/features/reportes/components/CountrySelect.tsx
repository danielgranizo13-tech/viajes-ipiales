import type { RouteCountry } from "@transporte/shared/route-report";
import { Field } from "../../../components/ui";

export type CountryScope = RouteCountry | "todos";
type Props =
  | { both?: false; value: RouteCountry | ""; onChange: (country: RouteCountry) => void }
  | { both: true; value: CountryScope; onChange: (country: CountryScope) => void };

export function CountrySelect(props: Props) {
  return <Field label="País de la ruta"><select aria-label="País de la ruta" value={props.value}
    onChange={(event) => {
      const next = event.target.value;
      if (next === "Colombia" || next === "Perú") props.onChange(next);
      else if (props.both) props.onChange("todos");
    }}>
    {props.value === "" && <option value="" disabled>Seleccionar país</option>}
    <option>Colombia</option><option>Perú</option>
    {props.both && <option value="todos">Ambos países</option>}
  </select></Field>;
}
