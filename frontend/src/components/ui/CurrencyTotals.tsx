import type { CurrencyTotal } from "../../types";
import { money } from "../../lib/utils/format";
import { Card } from ".";

export default function CurrencyTotals({
  totals,
  pendingLabel = "Pendiente de cobro",
}: {
  totals: CurrencyTotal[];
  pendingLabel?: string;
}) {
  if (totals.length < 2) return null;
  return (
    <Card
      title="Totales por moneda"
      subtitle="Los importes de monedas distintas se presentan por separado, sin conversiones."
    >
      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>Moneda</th>
              <th>Fletes</th>
              <th>Costos</th>
              <th>Margen</th>
              <th>{pendingLabel}</th>
            </tr>
          </thead>
          <tbody>
            {totals.map((total) => (
              <tr key={total.currency}>
                <td>{total.currency}</td>
                <td>{money(total.freight, total.currency)}</td>
                <td>{money(total.costs, total.currency)}</td>
                <td>{money(total.margin, total.currency)}</td>
                <td>{money(total.pending, total.currency)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
