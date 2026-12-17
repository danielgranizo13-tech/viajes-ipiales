import { useEffect, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import {
  ArrowLeft,
  CheckCheck,
  Fuel,
  LockKeyhole,
  Plus,
  ReceiptText,
  RefreshCw,
  TrendingUp,
  UnlockKeyhole,
  Wallet,
} from "lucide-react";
import { useApp } from "../../../app/context";
import {
  Card,
  EmptyState,
  ErrorMessage,
  PageHeader,
  StageBadge,
  Stat,
} from "../../../components/ui";
import { api } from "../../../lib/api/client";
import { dateTime, money } from "../../../lib/utils/format";
import type { AccountingTrip } from "../../../types";
import LedgerActionForm from "../components/LedgerActionForm";
import {
  actionAllowed,
  expenseCategories,
  needsInitialization,
  type Ledger,
  type LedgerAction,
} from "../types";
import "../styles/finance.css";
import "../styles/ledger.css";

export default function LedgerPage() {
  const { id = "" } = useParams();
  const { search, hash } = useLocation();
  const { accountingTrips, can, mutate, notify } = useApp();
  const [ledger, setLedger] = useState<Ledger | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [version, setVersion] = useState(0);
  const [action, setAction] = useState<LedgerAction | null>(null);
  const trip = accountingTrips.find((t) => t.id === id);
  const canRead = can("contabilidad:leer");

  useEffect(() => {
    let active = true;
    setLedger(null);
    setError(null);
    setLoading(true);
    setAction(null);
    if (!canRead) {
      setLoading(false);
      return;
    }
    api<Ledger>(`/accounting/trips/${id}/ledger`)
      .then((value) => {
        if (active) setLedger(value);
      })
      .catch((err) => {
        if (active) setError(err);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id, version, canRead]);

  useEffect(() => {
    if (loading || !ledger || hash !== "#ledger-expenses") return;
    const frame = requestAnimationFrame(() => document.getElementById("ledger-expenses")?.scrollIntoView());
    return () => cancelAnimationFrame(frame);
  }, [loading, ledger, hash]);

  async function save(path: string, method: string, body: unknown) {
    if (!action || !actionAllowed(action, can))
      throw new Error("Ya no tienes permiso para realizar esta acción.");
    const result = await mutate<Ledger | AccountingTrip>(path, method, body);
    if ("totals" in result) setLedger(result);
    else
      setLedger((previous) =>
        previous ? { ...previous, accounting: result.accounting } : null,
      );
    setAction(null);
    notify("Registro contable actualizado.");
  }
  const backParams = new URLSearchParams(search);
  if (id) backParams.set("viaje", id);
  const back = (
    <Link className="button secondary" to={{ pathname: "/contabilidad", search: backParams.toString() }}>
      <ArrowLeft size={16} />
      Volver a contabilidad
    </Link>
  );
  if (!canRead)
    return (
      <Card>
        <EmptyState
          title="Acceso restringido"
          description="Tu cuenta no tiene permiso para consultar el detalle contable."
        />
        <Link className="button secondary" to="/">
          Volver al inicio
        </Link>
      </Card>
    );
  if (loading)
    return (
      <div className="stack">
        <PageHeader title="Detalle contable de viaje" actions={back} />
        <p role="status">Cargando movimientos contables…</p>
      </div>
    );
  if (!ledger)
    return (
      <div className="stack">
        <PageHeader title="Detalle contable de viaje" actions={back} />
        <ErrorMessage error={error} />
        <button
          className="button secondary"
          onClick={() => setVersion((v) => v + 1)}
        >
          <RefreshCw size={16} />
          Reintentar
        </button>
      </div>
    );
  const a = ledger.accounting;
  const previousSummary = needsInitialization(ledger);
  const cancelled = trip?.stage === "CANCELADO";
  const editable = !a.closed && !cancelled;
  const movementsAllowed = editable && !previousSummary;
  const movementBlockReason = cancelled
    ? "El viaje está cancelado y su contabilidad sólo admite consulta."
    : a.closed
      ? "La contabilidad está cerrada. Se requiere reabrirla con permiso y motivo antes de registrar facturas, cobros o gastos."
      : previousSummary
        ? "Primero conserva los saldos del resumen para habilitar Agregar factura, Registrar cobro y Registrar gasto."
        : "";
  const summaryCorrection = a.freight > 0 && !a.invoice
    ? "Falta el número de factura del flete que ya figura en el resumen."
    : a.invoice && !a.freight
      ? "Hay número de factura, pero falta registrar un flete positivo."
      : !(a.freight || a.cost || a.fuel)
        ? "El resumen no tiene importes para conservar; revisa los datos anteriores."
        : "";
  const inconsistentSummary = Boolean(summaryCorrection);
  const canInitialize =
    editable &&
    !inconsistentSummary &&
    actionAllowed({ kind: "initialize" }, can);
  const progress =
    ledger.totals.invoiced > 0
      ? Math.min(
          100,
          Math.round(
            (ledger.totals.collected / ledger.totals.invoiced) * 1000,
          ) / 10,
        )
      : 0;
  const payable = ledger.invoices.some(
    (i) => i.status === "OPEN" && i.total > i.paid,
  );

  return (
    <div className="stack ledger-page">
      <PageHeader
        eyebrow="Contabilidad · detalle del viaje"
        title={ledger.code}
        description={
          trip
            ? `${trip.routeName} · ${trip.client}`
            : "Facturas, cobros y gastos registrados para este viaje."
        }
        actions={back}
      />
      <div className="ledger-meta">
        <span className="badge azul">Moneda: {ledger.currency}</span>
        <span className={`badge ${a.closed ? "verde" : "amarillo"}`}>
          {a.closed ? "Contabilidad cerrada" : "Contabilidad abierta"}
        </span>
        {trip && <StageBadge stage={trip.stage} />}
        {trip?.historical && trip.stage !== "HISTORICO" && (
          <span className="badge gris">Histórico</span>
        )}
        <span className="muted small">
          {ledger.detailed
            ? "Totales calculados desde los movimientos"
            : "Resumen manual sin desglose"}
        </span>
      </div>
      <nav className="ledger-nav" aria-label="Secciones del detalle contable">
        <a href="#ledger-summary">Resumen</a>
        <a href="#ledger-invoices">
          Facturas <span>{ledger.invoices.length}</span>
        </a>
        <a href="#ledger-payments">
          Cobros <span>{ledger.payments.length}</span>
        </a>
        <a href="#ledger-expenses">
          Gastos <span>{ledger.expenses.length}</span>
        </a>
        <a href="#ledger-closing">Conciliación y cierre</a>
      </nav>
      {movementBlockReason && (
        <p className="ledger-notice" id="ledger-movement-requirement">
          {movementBlockReason}
        </p>
      )}
      {previousSummary && (
        <div id="ledger-initialization" className="ledger-preparation-anchor">
        <Card
          title="Conserva el resumen antes de registrar movimientos"
          className="ledger-initialization"
        >
          <div className="ledger-card-body stack">
            <p>
              Este viaje ya tiene importes registrados. Para iniciar las
              facturas, cobros y gastos detallados debes conservar primero esos
              saldos como movimientos iniciales. Todavía no se pueden calcular
              cobros parciales a partir del resumen.
            </p>
            {inconsistentSummary && (
              <p className="ledger-notice">
                {summaryCorrection} Corrige el resumen en{" "}
                <Link to={`/contabilidad?viaje=${id}`}>Contabilidad y liquidación</Link>
                {" "}antes de iniciar el detalle.
              </p>
            )}
            {canInitialize ? (
              <button
                className="button primary"
                onClick={() => setAction({ kind: "initialize" })}
              >
                Conservar saldos e iniciar detalle
              </button>
            ) : (
              <p className="muted small">
                {a.closed
                  ? "Reabre la contabilidad para iniciar el detalle."
                  : !inconsistentSummary
                    ? "Para iniciar el detalle necesitas permisos de facturas, pagos y gastos."
                    : "La corrección se realiza en Contabilidad y liquidación."}
              </p>
            )}
          </div>
        </Card>
        </div>
      )}
      <section
        id="ledger-summary"
        className="ledger-section"
        aria-label="Resumen financiero"
      >
        <div className="ledger-stats">
          <Stat
            label="Flete registrado"
            value={money(a.freight, ledger.currency)}
            icon={<ReceiptText size={19} />}
          />
          <Stat
            label="Otros costos"
            value={money(a.cost, ledger.currency)}
            detail="Gastos distintos del combustible"
          />
          <Stat
            label="Combustible"
            value={money(a.fuel, ledger.currency)}
            icon={<Fuel size={19} />}
          />
          <Stat
            label="Anticipo entregado"
            value={money(a.advance, ledger.currency)}
            detail="Incluido en los costos; no se suma otra vez"
            icon={<Wallet size={19} />}
          />
          <Stat
            label="Margen operativo"
            value={money(a.freight - a.cost - a.fuel, ledger.currency)}
            detail="Flete − otros costos − combustible"
            icon={<TrendingUp size={19} />}
          />
        </div>
        {ledger.detailed && (
          <Card
            title="Estado de cobranza"
            action={<strong className="ledger-percent">{progress}%</strong>}
          >
            <div className="ledger-card-body">
              <progress
                className="ledger-progress"
                max={100}
                value={progress}
                aria-label="Porcentaje del flete cobrado"
              />
              <div className="ledger-spread">
                <span>
                  Cobrado{" "}
                  <strong>
                    {money(ledger.totals.collected, ledger.currency)}
                  </strong>
                </span>
                <span>
                  Saldo por cobrar{" "}
                  <strong>
                    {money(ledger.totals.pending, ledger.currency)}
                  </strong>
                </span>
              </div>
            </div>
          </Card>
        )}
      </section>
      <div id="ledger-invoices" className="ledger-section">
        <Card
          title="Facturas registradas"
          subtitle="Comprobantes asociados a este viaje."
          action={
            can("contabilidad:facturas") && (
              <button
                className="button primary"
                disabled={!movementsAllowed}
                title={movementBlockReason || undefined}
                aria-describedby={
                  movementBlockReason
                    ? "ledger-movement-requirement"
                    : undefined
                }
                onClick={() => setAction({ kind: "invoice" })}
              >
                <Plus size={16} />
                Agregar factura
              </button>
            )
          }
        >
          {movementBlockReason && (
            <p className="ledger-inline-requirement">
              {movementBlockReason}{" "}
              {previousSummary && editable && <a href="#ledger-initialization">Ver el paso previo</a>}
            </p>
          )}
          {ledger.invoices.length ? (
            <div className="table-wrap">
              <table className="data-table ledger-table">
                <thead>
                  <tr>
                    <th scope="col">Número / nota</th>
                    <th scope="col">Emisión / vencimiento</th>
                    <th scope="col">Importe</th>
                    <th scope="col">Cobrado / pendiente</th>
                    <th scope="col">Estado</th>
                    <th scope="col">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {ledger.invoices.map((i) => (
                    <tr key={i.id}>
                      <td>
                        <strong className="mono">{i.number}</strong>
                        {i.note && <small>{i.note}</small>}
                      </td>
                      <td>
                        {dateTime(i.issuedAt)}
                        {i.dueAt && <small>Vence: {dateTime(i.dueAt)}</small>}
                      </td>
                      <td className="mono">{money(i.total, i.currency)}</td>
                      <td>
                        {i.status === "VOID" ? (
                          "No suma al flete"
                        ) : (
                          <>
                            {money(i.paid, i.currency)}
                            <small>
                              Pendiente:{" "}
                              {money(Math.max(0, i.total - i.paid), i.currency)}
                            </small>
                          </>
                        )}
                      </td>
                      <td>
                        <span
                          className={`badge ${i.status === "VOID" ? "gris" : i.paid >= i.total ? "verde" : "amarillo"}`}
                        >
                          {i.status === "VOID"
                            ? "Anulada"
                            : i.paid >= i.total
                              ? "Cobrada"
                              : "Por cobrar"}
                        </span>
                      </td>
                      <td>
                        {movementsAllowed && can("contabilidad:facturas") && i.status === "OPEN" ? (
                          <div className="ledger-row-actions">
                            <button className="button ghost" onClick={() => setAction({ kind: "editInvoice", invoice: i })} aria-label={`Editar factura ${i.number}`}>Editar</button>
                            <button className="button ghost" disabled={i.paid > 0} title={i.paid > 0 ? "Elimina primero los cobros asociados" : undefined} onClick={() => setAction({ kind: "void", invoice: i })} aria-label={`Eliminar factura ${i.number}`}>Eliminar</button>
                          </div>
                        ) : (
                          "—"
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState
              title="Sin facturas detalladas"
              description={
                previousSummary
                  ? "Conserva los saldos del resumen para iniciar el detalle."
                  : "Las facturas registradas aparecerán aquí."
              }
            />
          )}
        </Card>
      </div>
      <div id="ledger-payments" className="ledger-section">
        <Card
          title="Cobros y pagos parciales"
          subtitle="Registro interno de cobros; no realiza transferencias bancarias."
          action={
            can("contabilidad:pagos") && (
              <button
                className="button primary"
                disabled={!movementsAllowed || !payable}
                title={
                  movementBlockReason ||
                  (!payable
                    ? "Se necesita una factura vigente con saldo"
                    : undefined)
                }
                aria-describedby={
                  movementBlockReason
                    ? "ledger-movement-requirement"
                    : !payable
                      ? "ledger-payment-requirement"
                      : undefined
                }
                onClick={() => setAction({ kind: "payment" })}
              >
                <Plus size={16} />
                Registrar cobro
              </button>
            )
          }
        >
          {movementBlockReason && (
            <p className="ledger-inline-requirement">
              {movementBlockReason}{" "}
              {previousSummary && editable && <a href="#ledger-initialization">Ver el paso previo</a>}
            </p>
          )}
          {movementsAllowed && !payable && can("contabilidad:pagos") && (
            <p
              className="ledger-card-body muted small"
              id="ledger-payment-requirement"
            >
              Para registrar un cobro, primero agrega una factura vigente con
              saldo pendiente.
            </p>
          )}
          {ledger.payments.length ? (
            <div className="table-wrap">
              <table className="data-table ledger-table">
                <thead>
                  <tr>
                    <th scope="col">Fecha / factura</th>
                    <th scope="col">Importe</th>
                    <th scope="col">Referencia / nota</th>
                    <th scope="col">Conciliación</th>
                    <th scope="col">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {ledger.payments.map((p) => (
                    <tr key={p.id}>
                      <td>
                        {dateTime(p.paidAt)}
                        <small>
                          {ledger.invoices.find((i) => i.id === p.invoiceId)
                            ?.number || "Sin factura asociada"}
                        </small>
                      </td>
                      <td className="mono">{money(p.amount, p.currency)}</td>
                      <td>
                        <strong>{p.reference}</strong>
                        {p.note && <small>{p.note}</small>}
                      </td>
                      <td>
                        <span
                          className={`badge ${p.status === "VOID" ? "gris" : p.reconciled ? "verde" : "amarillo"}`}
                        >
                          {p.status === "VOID" ? "Anulado" : p.reconciled ? "Conciliado" : "Sin conciliar"}
                        </span>
                        {p.reconciledAt && (
                          <small>{dateTime(p.reconciledAt)}</small>
                        )}
                      </td>
                      <td>
                        {editable && p.status !== "VOID" ? <div className="ledger-row-actions">
                          {can("contabilidad:conciliar") && <button className="button ghost" onClick={() => setAction({ kind: "reconcile", payment: p })} aria-label={`${p.reconciled ? "Revertir conciliación de" : "Conciliar"} ${p.reference}`}>{p.reconciled ? "Revertir" : "Conciliar"}</button>}
                          {can("contabilidad:pagos") && <><button className="button ghost" disabled={p.reconciled} title={p.reconciled ? "Revierte primero la conciliación" : undefined} onClick={() => setAction({ kind: "editPayment", payment: p })} aria-label={`Editar cobro ${p.reference}`}>Editar</button><button className="button ghost" disabled={p.reconciled} title={p.reconciled ? "Revierte primero la conciliación" : undefined} onClick={() => setAction({ kind: "voidPayment", payment: p })} aria-label={`Eliminar cobro ${p.reference}`}>Eliminar</button></>}
                        </div> : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState
              title="Sin cobros detallados"
              description="Registra cada cobro contra una factura vigente y su saldo pendiente."
            />
          )}
        </Card>
      </div>
      <div id="ledger-expenses" className="ledger-section">
        <Card
          title="Gastos operativos"
          subtitle="El combustible se separa del resto de costos al calcular el margen."
          action={
            can("contabilidad:gastos") && (
              <button
                className="button primary"
                disabled={!movementsAllowed}
                title={movementBlockReason || undefined}
                aria-describedby={
                  movementBlockReason
                    ? "ledger-movement-requirement"
                    : undefined
                }
                onClick={() => setAction({ kind: "expense" })}
              >
                <Plus size={16} />
                Registrar gasto
              </button>
            )
          }
        >
          {movementBlockReason && (
            <p className="ledger-inline-requirement">
              {movementBlockReason}{" "}
              {previousSummary && editable && <a href="#ledger-initialization">Ver el paso previo</a>}
            </p>
          )}
          {ledger.expenses.length ? (
            <div className="table-wrap">
              <table className="data-table ledger-table">
                <thead>
                  <tr>
                    <th scope="col">Categoría</th>
                    <th scope="col">Fecha</th>
                    <th scope="col">Importe</th>
                    <th scope="col">Referencia / nota</th>
                    <th scope="col">Estado</th>
                    <th scope="col">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {ledger.expenses.map((e) => (
                    <tr key={e.id}>
                      <td>
                        <span className="badge azul">
                          {expenseCategories[e.category]}
                        </span>
                      </td>
                      <td>{dateTime(e.incurredAt)}</td>
                      <td className="mono">{money(e.amount, e.currency)}</td>
                      <td>
                        <strong>{e.reference}</strong>
                        {e.note && <small>{e.note}</small>}
                      </td>
                      <td><span className={`badge ${e.status === "VOID" ? "gris" : "verde"}`}>{e.status === "VOID" ? "Anulado" : "Vigente"}</span></td>
                      <td>{editable && can("contabilidad:gastos") && e.status !== "VOID" ? <div className="ledger-row-actions"><button className="button ghost" onClick={() => setAction({ kind: "editExpense", expense: e })} aria-label={`Editar gasto ${e.reference}`}>Editar</button><button className="button ghost" onClick={() => setAction({ kind: "voidExpense", expense: e })} aria-label={`Eliminar gasto ${e.reference}`}>Eliminar</button></div> : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState
              title="Sin gastos detallados"
              description="Los gastos se registran en la moneda del viaje con su referencia."
            />
          )}
        </Card>
      </div>
      <div id="ledger-closing" className="ledger-section">
        <Card
          title="Conciliación y cierre contable"
          action={<CheckCheck size={20} />}
        >
          <div className="ledger-card-body stack">
            {ledger.detailed && (
              <div className="ledger-closing-stats">
                <div>
                  <span>Total facturado</span>
                  <strong>
                    {money(ledger.totals.invoiced, ledger.currency)}
                  </strong>
                </div>
                <div>
                  <span>Total cobrado</span>
                  <strong>
                    {money(ledger.totals.collected, ledger.currency)}
                  </strong>
                </div>
                <div>
                  <span>Gastos registrados</span>
                  <strong>
                    {money(ledger.totals.expenses, ledger.currency)}
                  </strong>
                </div>
                <div>
                  <span>Saldo por cobrar</span>
                  <strong>
                    {money(ledger.totals.pending, ledger.currency)}
                  </strong>
                </div>
              </div>
            )}
            {ledger.totals.unreconciled > 0 && (
              <p className="ledger-notice">
                {ledger.totals.unreconciled} cobro(s) pendiente(s) de revisión.
                Puedes conciliarlos en la tabla de cobros si tienes el permiso
                correspondiente.
              </p>
            )}
            <div className="ledger-closing-controls">
              <div>
                <strong>
                  {a.closed
                    ? "Contabilidad protegida por cierre"
                    : "Revisión y cierre del viaje"}
                </strong>
                <p className="muted small">
                  El cierre bloquea cambios contables y se registra en la
                  auditoría. El saldo por cobrar y la conciliación conservan su
                  estado.
                </p>
              </div>
              <div className="ledger-action-group">
                {editable && actionAllowed({ kind: "close" }, can) && (
                  <button
                    className="button primary"
                    onClick={() => setAction({ kind: "close" })}
                  >
                    <LockKeyhole size={16} />
                    Cerrar contabilidad
                  </button>
                )}
                {a.closed && !cancelled && can("contabilidad:reabrir") && (
                  <button
                    className="button secondary"
                    onClick={() => setAction({ kind: "reopen" })}
                  >
                    <UnlockKeyhole size={16} />
                    Reabrir con motivo
                  </button>
                )}
                <Link className="button secondary" to="/contabilidad">
                  Ver resumen contable
                </Link>
              </div>
            </div>
          </div>
        </Card>
      </div>
      {action && (
        <LedgerActionForm
          action={action}
          ledger={ledger}
          onClose={() => setAction(null)}
          onSave={save}
        />
      )}
    </div>
  );
}
