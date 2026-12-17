import { useState, type FormEvent } from "react";
import { useApp } from "../../../app/context";
import { ErrorMessage, Field, Modal } from "../../../components/ui";
import { money } from "../../../lib/utils/format";
import type { AccountingTrip, Accounting } from "../../../types";

export default function CurrencyForm({
  trip,
  onClose,
  onSave,
}: {
  trip: AccountingTrip;
  onClose: () => void;
  onSave: (currency: Accounting["currency"]) => Promise<void>;
}) {
  const { can } = useApp();
  const [currency, setCurrency] = useState(trip.accounting.currency);
  const [acknowledged, setAcknowledged] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  async function save(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!can("contabilidad:editar")) {
      setError(new Error("No tienes permiso para cambiar la moneda."));
      return;
    }
    if (!acknowledged || currency === trip.accounting.currency) {
      setError(
        new Error(
          "Elige otra moneda y confirma que los importes se conservarán.",
        ),
      );
      return;
    }
    setBusy(true);
    try {
      await onSave(currency);
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  }
  return (
    <Modal
      title={`Cambiar moneda · ${trip.code}`}
      onClose={() => {
        if (!busy) onClose();
      }}
    >
      <form className="stack" onSubmit={save}>
        <ErrorMessage error={error} />
        <p className="info-note">
          Este cambio corrige la moneda de registro del resumen.{" "}
          <strong>
            No convierte los importes ni aplica un tipo de cambio.
          </strong>{" "}
          Las cifras de flete, costos, combustible y anticipo se conservarán
          exactamente. Solo está disponible antes de registrar movimientos
          detallados y con la contabilidad abierta.
        </p>
        <Field label="Nueva moneda">
          <select
            disabled={busy}
            value={currency}
            onChange={(e) => {
              setCurrency(e.target.value as Accounting["currency"]);
              setAcknowledged(false);
            }}
          >
            <option value="USD">USD · Dólar estadounidense</option>
            <option value="PEN">PEN · Sol peruano</option>
            <option value="COP">COP · Peso colombiano</option>
          </select>
        </Field>
        <div className="finance-ledger">
          <div>
            <span>Flete actual</span>
            <strong>
              {money(trip.accounting.freight, trip.accounting.currency)}
            </strong>
          </div>
          <div>
            <span>Flete después del cambio</span>
            <strong>{money(trip.accounting.freight, currency)}</strong>
          </div>
        </div>
        <label className="finance-checkbox">
          <input
            type="checkbox"
            disabled={busy}
            checked={acknowledged}
            onChange={(e) => setAcknowledged(e.target.checked)}
          />
          <span>
            Confirmo que la moneda correcta es {currency} y que los importes no
            se convertirán.
          </span>
        </label>
        <div className="form-actions">
          <button
            className="button secondary"
            type="button"
            disabled={busy}
            onClick={onClose}
          >
            Cancelar
          </button>
          <button
            className="button primary"
            type="submit"
            disabled={
              busy || !acknowledged || currency === trip.accounting.currency
            }
          >
            {busy ? "Guardando…" : "Cambiar moneda sin convertir"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
