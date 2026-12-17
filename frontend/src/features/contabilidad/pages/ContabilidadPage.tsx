
import { useState, type FormEvent } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import {
  Pencil,
  ReceiptText,
  UnlockKeyhole,
  Search,
} from "lucide-react";
import { useApp } from "../../../app/context";
import {
  Card,
  EmptyState,
  ErrorMessage,
  Field,
  Modal,
  PageHeader,
  StageBadge,
} from "../../../components/ui";
import { CountrySelect } from "../../reportes/components/CountrySelect";
import type { CountryScope } from "../../reportes/components/CountrySelect";
import { accountingCountry, rememberCountry } from "../country";
import { reportKind } from "@transporte/shared/route-report";
import { api } from "../../../lib/api/client";
import { dateTime, money, totalsByCurrency } from "../../../lib/utils/format";
import type { Accounting, AccountingTrip } from "../../../types";
import CurrencyForm from "../components/CurrencyForm";

import "../styles/finance.css";

type Status = "todos" | "abiertos" | "cerrados" | "por-cobrar";

export default function ContabilidadPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { id: pathTripId } = useParams();
  const { accountingTrips, can, mutate, notify } = useApp();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<Status>("todos");
  const selectedId = searchParams.get("viaje") || pathTripId;
  const [editing, setEditing] = useState<AccountingTrip | null>(null);
  const [detailed, setDetailed] = useState(false);
  const [loadingEdit, setLoadingEdit] = useState(false);
  const [currencyTrip, setCurrencyTrip] = useState<AccountingTrip | null>(null);
  const [reopening, setReopening] = useState<AccountingTrip | null>(null);
  const linkedCountry = accountingTrips.find((t) => t.id === searchParams.get("viaje"))?.country;
  const country = accountingCountry(searchParams.get("pais"), linkedCountry);
  function selectCountry(next: CountryScope) {
    rememberCountry(next);
    setSearchParams({ pais: next });
  }
  const [exportError, setExportError] = useState<unknown>(null);

  const trips = accountingTrips
    .filter((trip) => {
      const a = trip.accounting;
      if (!a || (country !== "todos" && trip.country !== country)) return false;
      const match = `${trip.code} ${trip.client} ${trip.routeName} ${a.invoice}`
        .toLocaleLowerCase()
        .includes(search.toLocaleLowerCase());
      return (
        match &&
        (status === "todos" ||
          (status === "abiertos" && !a.closed) ||
          (status === "cerrados" && a.closed) ||
          (status === "por-cobrar" && !a.paid))
      );
    })
    .sort((a, b) => b.departureAt.localeCompare(a.departureAt));
  const selected = trips.find((trip) => trip.id === selectedId) || trips[0];
  async function openEdit(trip: AccountingTrip) {
    setLoadingEdit(true);
    setExportError(null);
    try {
      const ledger = await api<{ detailed: boolean; accounting: Accounting }>(
        `/accounting/trips/${trip.id}/ledger`,
      );
      setDetailed(ledger.detailed);
      setEditing({ ...trip, accounting: ledger.accounting });
    } catch (error) {
      setExportError(error);
    } finally {
      setLoadingEdit(false);
    }
  }
  async function openCurrency(trip: AccountingTrip) {
    if (!can("contabilidad:editar") || trip.stage === "CANCELADO") return;
    setLoadingEdit(true);
    setExportError(null);
    try {
      const ledger = await api<{ detailed: boolean; accounting: Accounting }>(
        `/accounting/trips/${trip.id}/ledger`,
      );
      if (ledger.detailed || ledger.accounting.closed)
        throw new Error(
          "La moneda no puede cambiarse con movimientos detallados o con la contabilidad cerrada.",
        );
      setCurrencyTrip({ ...trip, accounting: ledger.accounting });
    } catch (error) {
      setExportError(error);
    } finally {
      setLoadingEdit(false);
    }
  }
  return (
    <div className="stack finance-page">
      <PageHeader
        eyebrow="CONTABILIDAD"
        title="Contabilidad"
        description="Selecciona un viaje, revisa sus importes y guárdalo como abierto o cerrado."
      />
      <CountrySelect both value={country} onChange={selectCountry} />
      <ErrorMessage error={exportError} />
      <div className="finance-workspace">
        <Card
          title="Viajes para liquidación"
          subtitle="Selecciona un viaje para ver su detalle."
        >
          <div className="filters finance-filters">
            <label className="search-input">
              <Search size={17} />
              <input
                aria-label="Buscar viaje contable"
                placeholder="Viaje, ruta, cliente o factura"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </label>
            <select
              aria-label="Estado contable"
              value={status}
              onChange={(e) => setStatus(e.target.value as Status)}
            >
              <option value="todos">Todos los estados</option>
              <option value="abiertos">Contabilidad abierta</option>
              <option value="cerrados">Contabilidad cerrada</option>
              <option value="por-cobrar">Pendiente de cobro</option>
            </select>
          </div>
          <div className="finance-trip-list">
            {trips.map((trip) => {
              return (
                <button
                  key={trip.id}
                  className={`finance-trip ${selected?.id === trip.id ? "is-selected" : ""}`}
                  onClick={() => setSearchParams({ pais: country, viaje: trip.id }, { replace: true })}
                  aria-pressed={selected?.id === trip.id}
                >
                  <span>
                    <strong className="mono">{trip.code}</strong>
                    <small>{country === "todos" ? trip.country + " · " : ""}{trip.routeName}</small>
                    <small>{trip.client}</small>
                  </span>
                  <span className="finance-trip-amount">
                    <strong>
                      {money(trip.accounting.freight, trip.accounting.currency)}
                    </strong>
                    <span
                      className={`badge ${trip.accounting!.closed ? "verde" : "amarillo"}`}
                    >
                      {trip.accounting!.closed ? "Cerrada" : "Abierta"}
                    </span>
                  </span>
                </button>
              );
            })}
            {!trips.length && (
              <EmptyState
                title="No hay viajes con estos filtros"
                description="Prueba otro texto o estado contable."
              />
            )}
          </div>
        </Card>
        {selected ? (
          <TripFinancialDetail
            trip={selected}
            onEdit={() => void openEdit(selected)}
            loadingEdit={loadingEdit}
            onCurrency={() => void openCurrency(selected)}
            onReopen={() => setReopening(selected)}
          />
        ) : (
          <Card>
            <EmptyState
              title="Selecciona un viaje"
              description="El detalle contable aparecerá aquí."
            />
          </Card>
        )}
      </div>

      {editing && can("contabilidad:editar") && (
        <AccountingForm
          trip={editing}
          detailed={detailed}
          onClose={() => setEditing(null)}
          onSave={async (accounting) => {
            await mutate(
              `/trips/${editing.id}/accounting`,
              "PATCH",
              accounting,
            );
            setEditing(null);
            notify("Contabilidad actualizada.");
          }}
        />
      )}
      {currencyTrip && can("contabilidad:editar") && (
        <CurrencyForm
          trip={currencyTrip}
          onClose={() => setCurrencyTrip(null)}
          onSave={async (currency) => {
            await mutate(`/trips/${currencyTrip.id}/accounting`, "PATCH", {
              currency,
            });
            setCurrencyTrip(null);
            notify(
              "Moneda de registro actualizada. Los importes se conservaron sin conversión.",
            );
          }}
        />
      )}
      {reopening && can("contabilidad:reabrir") && (
        <ReopenForm
          trip={reopening}
          onClose={() => setReopening(null)}
          onSave={async (note) => {
            await mutate(`/trips/${reopening.id}/reopen-accounting`, "POST", {
              note,
            });
            setReopening(null);
            notify("Contabilidad reabierta.");
          }}
        />
      )}
    </div>
  );
}

function TripFinancialDetail({
  trip,
  onEdit,
  onReopen,
  loadingEdit,
  onCurrency,
}: {
  trip: AccountingTrip;
  onEdit: () => void;
  onReopen: () => void;
  loadingEdit: boolean;
  onCurrency: () => void;
}) {
  const { can } = useApp();
  const a = trip.accounting!;
  return (
    <div className="stack">
      <Card
        title={trip.code}
        subtitle={`${trip.routeName} · ${trip.country}`}
        action={<div className="form-actions"><StageBadge stage={trip.stage} />{!a.closed && trip.stage !== "CANCELADO" && can("contabilidad:editar") && <><button className="button secondary" disabled={loadingEdit} onClick={onCurrency}>Cambiar moneda</button><button className="button primary" disabled={loadingEdit} onClick={onEdit}>Editar contabilidad</button></>}{a.closed && trip.stage !== "CANCELADO" && can("contabilidad:reabrir") && <button className="button secondary" onClick={onReopen}>Reabrir contabilidad</button>}</div>}
      >
        <dl className="finance-detail-grid">
          <div>
            <dt>Cliente</dt>
            <dd>{trip.client}</dd>
          </div>
          <div>
            <dt>Carga</dt>
            <dd>{trip.cargo}</dd>
          </div>
          <div>
            <dt>Tipo de registro</dt>
            <dd>
              {trip.historical || trip.stage === "HISTORICO"
                ? "Histórico"
                : "Viaje registrado"}
            </dd>
          </div>
          <div>
            <dt>Salida registrada</dt>
            <dd>{dateTime(trip.departureAt)}</dd>
          </div>
          <div>
            <dt>Factura</dt>
            <dd>{a.invoice || "Sin registrar"}</dd>
          </div>
          <div>
            <dt>Estado del cobro</dt>
            <dd>
              <span className={`badge ${a.paid ? "verde" : "amarillo"}`}>
                {a.paid ? "Pagado" : "Pendiente"}
              </span>
            </dd>
          </div>
        </dl>
      </Card>

    </div>
  );
}

function AccountingForm({
  trip,
  detailed,
  onClose,
  onSave,
}: {
  trip: AccountingTrip;
  detailed: boolean;
  onClose: () => void;
  onSave: (accounting: Partial<Accounting>) => Promise<void>;
}) {
  const { can } = useApp();
  const a = trip.accounting!;
  const [values, setValues] = useState({
    freight: String(a.freight),
    cost: String(a.cost),
    fuel: String(a.fuel),
    advance: String(a.advance),
    invoice: a.invoice,
    paid: a.paid,
    closed: a.closed,
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  async function save(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (
      !can("contabilidad:editar") ||
      (values.closed && !can("contabilidad:cerrar"))
    ) {
      setError(new Error("Ya no tienes permiso para guardar esta acción."));
      return;
    }
    const next: Accounting = {
      currency: a.currency,
      freight: Number(values.freight),
      cost: Number(values.cost),
      fuel: Number(values.fuel),
      advance: Number(values.advance),
      invoice: values.invoice.trim(),
      paid: values.paid,
      closed: values.closed,
    };
    if (
      [values.freight, values.cost, values.fuel, values.advance].some(
        (value) =>
          !value.trim() ||
          !Number.isFinite(Number(value)) ||
          Number(value) < 0 ||
          Number(value) > 100000000 ||
          Math.abs(Number(value) * 100 - Math.round(Number(value) * 100)) >
            0.00001,
      )
    ) {
      setError(
        new Error(
          "Ingresa importes entre 0 y 100.000.000, con un máximo de dos decimales.",
        ),
      );
      return;
    }
    if ((next.paid || next.closed) && (!next.invoice || next.freight <= 0)) {
      setError(
        new Error(
          "Para cerrar o marcar pagado, registra una factura y un flete mayor a cero.",
        ),
      );
      return;
    }
    if (next.advance > next.cost + next.fuel) {
      setError(
        new Error(
          "El anticipo no puede superar el costo de transporte más combustible.",
        ),
      );
      return;
    }
    setBusy(true);
    try {
      const allowed = detailed
        ? { advance: next.advance, closed: next.closed }
        : next;
      const changed = Object.fromEntries(
        Object.entries(allowed).filter(
          ([key, value]) => a[key as keyof Accounting] !== value,
        ),
      ) as Partial<Accounting>;
      if (!Object.keys(changed).length) {
        setError(new Error("No hay cambios para guardar."));
        setBusy(false);
        return;
      }
      await onSave(changed);
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  }
  return (
    <Modal
      title={`Liquidación · ${trip.code}`}
      onClose={() => {
        if (!busy) onClose();
      }}
    >
      <form onSubmit={save} className="stack">
        <ErrorMessage error={error} />
        {detailed && (
          <div className="info-note finance-detail-guidance">
            <p>
              El costo de transporte y el combustible se calculan desde los gastos del viaje.
              Por eso aquí aparecen solo para consulta. Para cambiar el costo, agrega o edita
              un gasto de transporte; si un gasto está clasificado como combustible por error,
              corrige su categoría en el detalle contable.
            </p>
            <Link className="button secondary" to={`/contabilidad/${trip.id}#ledger-expenses`}>
              Ir a gastos del viaje
            </Link>
          </div>
        )}
        <fieldset disabled={busy} className="finance-fieldset">
          <div className="form-grid">
            {(
              [
                ["freight", "Flete al cliente (USD)"],
                ["cost", "Costo de transporte (USD)"],
                ["fuel", "Combustible (USD)"],
                ["advance", "Anticipo (USD)"],
              ] as const
            ).map(([key, label]) => (
              <Field key={key} label={label.replace("USD", a.currency)}>
                <input
                  type="number"
                  disabled={detailed && key !== "advance"}
                  min="0"
                  max="100000000"
                  step="0.01"
                  required
                  value={values[key]}
                  onChange={(event) =>
                    setValues({ ...values, [key]: event.target.value })
                  }
                />
              </Field>
            ))}
            <Field label="Número de factura">
              <input
                maxLength={100}
                readOnly={detailed}
                value={values.invoice}
                onChange={(event) =>
                  setValues({ ...values, invoice: event.target.value })
                }
                placeholder="Número de factura"
              />
            </Field>
          </div>
          <label className="finance-checkbox">
            <input
              type="checkbox"
              checked={values.paid}
              disabled={detailed}
              onChange={(event) =>
                setValues({ ...values, paid: event.target.checked })
              }
            />
            <span>Marcar el flete como pagado por el cliente</span>
          </label>
          {can("contabilidad:cerrar") && (
            <label className="finance-checkbox">
              <input
                type="checkbox"
                checked={values.closed}
                onChange={(event) =>
                  setValues({ ...values, closed: event.target.checked })
                }
              />
              <span>Cerrar la contabilidad del viaje</span>
            </label>
          )}
          {values.closed && (
            <p className="finance-explanation small">
              Al guardar el cierre, la contabilidad solo podrá reabrirse con el
              permiso correspondiente y un motivo.
            </p>
          )}
        </fieldset>
        <div className="form-actions">
          <button
            type="button"
            className="button secondary"
            disabled={busy}
            onClick={onClose}
          >
            Cancelar
          </button>
          <button className="button primary" disabled={busy} type="submit">
            {busy
              ? "Guardando…"
              : values.closed
                ? "Guardar y cerrar contabilidad"
                : "Guardar cambios"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function ReopenForm({
  trip,
  onClose,
  onSave,
}: {
  trip: AccountingTrip;
  onClose: () => void;
  onSave: (note: string) => Promise<void>;
}) {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  async function save(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (!note.trim()) {
      setError(new Error("Indica el motivo de la reapertura."));
      return;
    }
    setBusy(true);
    try {
      await onSave(note.trim());
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  }
  return (
    <Modal
      title={`Reabrir · ${trip.code}`}
      onClose={() => {
        if (!busy) onClose();
      }}
    >
      <form onSubmit={save} className="stack">
        <p className="muted">
          La reapertura quedará registrada en la auditoría con tu usuario y el
          motivo.
        </p>
        <ErrorMessage error={error} />
        <Field label="Motivo de reapertura">
          <textarea
            required
            maxLength={1000}
            rows={4}
            value={note}
            disabled={busy}
            onChange={(event) => setNote(event.target.value)}
          />
        </Field>
        <div className="form-actions">
          <button
            className="button secondary"
            type="button"
            disabled={busy}
            onClick={onClose}
          >
            Cancelar
          </button>
          <button className="button primary" disabled={busy} type="submit">
            {busy ? "Reabriendo…" : "Reabrir contabilidad"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
