import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ReceiptText, RefreshCw } from "lucide-react";
import { Card, ErrorMessage } from "../../../components/ui";
import { api } from "../../../lib/api/client";
import { money } from "../../../lib/utils/format";
import type { AccountingTrip } from "../../../types";
import type { Ledger } from "../types";
import { TripRequirements } from "./TripRequirements";

export function TripLiquidacion({ trip, detailUrl }: { trip: AccountingTrip; detailUrl: string }) {
  const [ledger, setLedger] = useState<Ledger | null>(null);
  const [version, setVersion] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  useEffect(() => {
    let active = true;
    setLoading(true); setError(null);
    api<Ledger>(`/accounting/trips/${trip.id}/ledger`).then((result) => {
      if (active) setLedger(result);
    }).catch((cause) => { if (active) setError(cause); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [trip.id, version]);
  return <>
    <Card className="finance-detail-entry" title="Movimientos registrados" subtitle={`${trip.code} · ${trip.accounting.currency || "USD"}`}
      action={<button type="button" className="button secondary" disabled={loading} onClick={() => setVersion(v => v + 1)}>
        <RefreshCw size={15} /> Actualizar liquidación
      </button>}>
      <ErrorMessage error={error} />
      {loading && !ledger && <p>Cargando movimientos…</p>}
      {ledger?.tripId === trip.id && <dl className="finance-detail-grid">
        <div><dt>Facturas ({ledger.invoices.length})</dt><dd>{money(ledger.totals.invoiced, ledger.currency)}</dd></div>
        <div><dt>Cobros ({ledger.payments.length})</dt><dd>{money(ledger.totals.collected, ledger.currency)}</dd></div>
        <div><dt>Gastos ({ledger.expenses.length})</dt><dd>{money(ledger.totals.expenses, ledger.currency)}</dd></div>
        <div><dt>Saldo por cobrar</dt><dd>{money(ledger.totals.pending, ledger.currency)}</dd></div>
      </dl>}
      <Link className="button primary" to={detailUrl}><ReceiptText size={17} />Ver facturas, cobros y gastos</Link>
    </Card>
    <TripRequirements trip={trip} version={version} />
  </>;
}
