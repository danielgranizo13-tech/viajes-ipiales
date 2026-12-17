import { useState, type FormEvent } from "react";
import { useApp } from "../../../app/context";
import { ErrorMessage, Field, Modal } from "../../../components/ui";
import { fromLocalInput, money, toLocalInput } from "../../../lib/utils/format";
import {
  actionAllowed,
  expenseCategories,
  type Ledger,
  type LedgerAction,
} from "../types";

const titles = {
  invoice: "Registrar factura",
  payment: "Registrar cobro parcial",
  expense: "Registrar gasto",
  initialize: "Conservar saldos e iniciar detalle",
  close: "Cerrar contabilidad",
  reopen: "Reabrir contabilidad",
  void: "Eliminar factura",
  editInvoice: "Editar factura",
  editPayment: "Editar cobro",
  editExpense: "Editar gasto",
  voidPayment: "Eliminar cobro",
  voidExpense: "Eliminar gasto",
  reconcile: "Conciliación del cobro",
};
export default function LedgerActionForm({
  action,
  ledger,
  onClose,
  onSave,
}: {
  action: LedgerAction;
  ledger: Ledger;
  onClose: () => void;
  onSave: (path: string, method: string, body: unknown) => Promise<void>;
}) {
  const { can } = useApp();
  const originalPayment = action.kind === "editPayment" ? action.payment : null;
  const payable = ledger.invoices.filter(
    (i) => i.status === "OPEN" && (i.total > i.paid || i.id === originalPayment?.invoiceId),
  );
  const [invoiceId, setInvoiceId] = useState(originalPayment?.invoiceId || payable[0]?.id || "");
  const [number, setNumber] = useState(action.kind === "editInvoice" ? action.invoice.number : "");
  const [amount, setAmount] = useState(action.kind === "editInvoice" ? String(action.invoice.total) : action.kind === "editPayment" ? String(action.payment.amount) : action.kind === "editExpense" ? String(action.expense.amount) : "");
  const [at, setAt] = useState(action.kind === "editInvoice" ? toLocalInput(action.invoice.issuedAt) : action.kind === "editPayment" ? toLocalInput(action.payment.paidAt) : action.kind === "editExpense" ? toLocalInput(action.expense.incurredAt) : toLocalInput());
  const [dueAt, setDueAt] = useState(action.kind === "editInvoice" && action.invoice.dueAt ? toLocalInput(action.invoice.dueAt) : "");
  const [reference, setReference] = useState(action.kind === "editPayment" ? action.payment.reference : action.kind === "editExpense" ? action.expense.reference : "");
  const [category, setCategory] =
    useState<keyof typeof expenseCategories>(action.kind === "editExpense" ? action.expense.category : "TRANSPORTE");
  const [note, setNote] = useState(action.kind === "editInvoice" ? action.invoice.note : action.kind === "editPayment" ? action.payment.note : action.kind === "editExpense" ? action.expense.note : "");
  const [acknowledged, setAcknowledged] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const selectedInvoice = payable.find((i) => i.id === invoiceId);
  const balance = selectedInvoice
    ? Math.round((selectedInvoice.total - selectedInvoice.paid + (originalPayment?.invoiceId === selectedInvoice.id ? originalPayment.amount : 0)) * 100) / 100
    : 0;
  const isEdit = ["editInvoice", "editPayment", "editExpense"].includes(action.kind);
  const isDelete = ["void", "voidPayment", "voidExpense"].includes(action.kind);
  const isMovement = ["invoice", "payment", "expense", "editInvoice", "editPayment", "editExpense"].includes(action.kind);
  const dateRequired = isMovement || action.kind === "initialize";
  const reasonRequired = !isMovement && !isDelete && action.kind !== "close";
  const requiresAcknowledgement =
    action.kind === "initialize" ||
    action.kind === "close" ||
    action.kind === "void" || action.kind === "voidPayment" || action.kind === "voidExpense";

  async function save(event: FormEvent) {
    event.preventDefault();
    setError(null);
    try {
      if (!actionAllowed(action, can))
        throw new Error("Ya no tienes permiso para realizar esta acción.");
      if (requiresAcknowledgement && !acknowledged)
        throw new Error("Confirma que revisaste los datos antes de continuar.");
      if (reasonRequired && note.trim().length < 5)
        throw new Error("Escribe un motivo de al menos cinco caracteres.");
      const value = Number(amount);
      if (
        isMovement &&
        (!amount.trim() ||
          !Number.isFinite(value) ||
          value <= 0 ||
          value > 100000000 ||
          Math.abs(value * 100 - Math.round(value * 100)) > 0.00001)
      )
        throw new Error(
          "Ingresa un importe mayor a cero, hasta 100.000.000 y con máximo dos decimales.",
        );
      if (dateRequired && !at)
        throw new Error("Ingresa la fecha del registro.");
      const date = dateRequired ? fromLocalInput(at) : "";
      if (
        dateRequired &&
        (!at ||
          Date.parse(date) < Date.UTC(1990, 0, 1) ||
          Date.parse(date) > Date.now() + 365 * 86400000)
      )
        throw new Error("Revisa la fecha del registro.");
      if (
        (action.kind === "payment" || action.kind === "editPayment" || action.kind === "initialize") &&
        Date.parse(date) > Date.now() + 86400000
      )
        throw new Error("La fecha no puede ser futura.");
      let path = `/accounting/trips/${ledger.tripId}`;
      let method = "POST";
      let body: unknown;
      switch (action.kind) {
        case "invoice":
        case "editInvoice": {
          if (!number.trim()) throw new Error("Ingresa el número de factura.");
          const due = dueAt ? fromLocalInput(dueAt) : undefined;
          if (due && Date.parse(due) < Date.parse(date))
            throw new Error(
              "El vencimiento no puede ser anterior a la emisión.",
            );
          path += action.kind === "editInvoice" ? `/invoices/${action.invoice.id}` : "/invoices";
          if (action.kind === "editInvoice") method = "PATCH";
          body = {
            number: number.trim(),
            currency: ledger.currency,
            total: value,
            issuedAt: date,
            ...(due ? { dueAt: due } : {}),
            note: note.trim(),
          };
          break;
        }
        case "payment":
        case "editPayment":
          if (!selectedInvoice)
            throw new Error(
              "Selecciona una factura vigente con saldo pendiente.",
            );
          if (value > balance)
            throw new Error(
              "El cobro supera el saldo pendiente de la factura seleccionada.",
            );
          if (!reference.trim())
            throw new Error("Ingresa la referencia del cobro.");
          path += action.kind === "editPayment" ? `/payments/${action.payment.id}` : "/payments";
          if (action.kind === "editPayment") method = "PATCH";
          body = {
            invoiceId,
            currency: ledger.currency,
            amount: value,
            paidAt: date,
            reference: reference.trim(),
            note: note.trim(),
          };
          break;
        case "expense":
        case "editExpense":
          if (!reference.trim())
            throw new Error("Ingresa la referencia del gasto.");
          path += action.kind === "editExpense" ? `/expenses/${action.expense.id}` : "/expenses";
          if (action.kind === "editExpense") method = "PATCH";
          body = {
            category,
            currency: ledger.currency,
            amount: value,
            incurredAt: date,
            reference: reference.trim(),
            note: note.trim(),
          };
          break;
        case "initialize":
          path += "/ledger/initialize";
          body = {
            acknowledgeSummary: true,
            recordedAt: date,
            motivo: note.trim(),
          };
          break;
        case "void":
          path += `/invoices/${action.invoice.id}`;
          method = "DELETE";
          break;
        case "voidPayment":
          path += `/payments/${action.payment.id}`;
          method = "DELETE";
          break;
        case "voidExpense":
          path += `/expenses/${action.expense.id}`;
          method = "DELETE";
          break;
        case "reconcile":
          path += `/payments/${action.payment.id}/reconcile`;
          method = "PATCH";
          body = {
            reconciled: !action.payment.reconciled,
            motivo: note.trim(),
          };
          break;
        case "close":
          path = `/trips/${ledger.tripId}/accounting`;
          method = "PATCH";
          body = { closed: true };
          break;
        case "reopen":
          path = `/trips/${ledger.tripId}/reopen-accounting`;
          body = { note: note.trim() };
          break;
      }
      setBusy(true);
      await onSave(path, method, body);
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  }
  return (
    <Modal
      title={titles[action.kind]}
      onClose={() => {
        if (!busy) onClose();
      }}
    >
      <form className="stack" onSubmit={save} noValidate>
        <ErrorMessage error={error} />
        <p className="muted small">
          {ledger.code} · Moneda del viaje: <strong>{ledger.currency}</strong>.
          Todos los importes se registran en esta moneda.
        </p>
        {action.kind === "initialize" && (
          <div className="ledger-notice">
            <strong>
              El resumen anterior se conservará como movimientos iniciales.
            </strong>
            <p>
              Factura: {ledger.accounting.invoice || "Sin factura"} · Flete:{" "}
              {money(ledger.accounting.freight, ledger.currency)}. Gastos de
              transporte: {money(ledger.accounting.cost, ledger.currency)};
              combustible: {money(ledger.accounting.fuel, ledger.currency)}.
            </p>
            <p>
              {ledger.accounting.paid
                ? "También se registrará el cobro completo indicado en el resumen, pendiente de conciliación."
                : "El resumen no declara cobro completo. Los cobros parciales deben registrarse después con sus comprobantes."}
            </p>
            <p>
              El anticipo se conserva. La fecha de consolidación es la fecha de
              registro; no reemplaza la fecha de los comprobantes originales.
              Después, la moneda y los totales se gestionan mediante el detalle.
            </p>
          </div>
        )}
        {action.kind === "close" && (
          <div className="ledger-notice">
            <strong>El cierre bloqueará los cambios contables.</strong>
            <p>
              {ledger.detailed
                ? `Saldo por cobrar: ${money(ledger.totals.pending, ledger.currency)}. Cobros sin conciliar: ${ledger.totals.unreconciled}.`
                : "Este viaje conserva un resumen manual; todavía no tiene desglose de movimientos."}{" "}
              El cierre no registra cobros ni concilia pagos automáticamente.
              Para modificarlo después se necesitará permiso de reapertura y un
              motivo.
            </p>
          </div>
        )}
        {action.kind === "reopen" && (
          <p>La reapertura y el motivo quedarán registrados en la auditoría.</p>
        )}
        {action.kind === "void" && (
          <p>
            Se eliminará la factura <strong>{action.invoice.number}</strong> por{" "}
            {money(action.invoice.total, ledger.currency)} y se recalculará el flete.
            Elimina primero sus cobros, si los tiene.
          </p>
        )}
        {(action.kind === "voidPayment" || action.kind === "voidExpense") && (
          <p>Se eliminará el {action.kind === "voidPayment" ? "cobro" : "gasto"} y se recalcularán los totales del viaje.</p>
        )}
        {isEdit && <p>Los datos corregidos actualizarán los totales del viaje.</p>}
        {action.kind === "reconcile" && (
          <p>
            {action.payment.reconciled
              ? "Revertir la conciliación"
              : "Marcar como conciliado"}{" "}
            del cobro <strong>{action.payment.reference}</strong> por{" "}
            {money(action.payment.amount, ledger.currency)}. Esta acción
            registra una revisión interna del comprobante.
          </p>
        )}
        <fieldset disabled={busy} className="finance-fieldset stack">
          <div className="form-grid">
            {(action.kind === "invoice" || action.kind === "editInvoice") && (
              <Field label="Número de factura">
                <input
                  required
                  maxLength={100}
                  value={number}
                  onChange={(e) => setNumber(e.target.value)}
                />
              </Field>
            )}
            {(action.kind === "payment" || action.kind === "editPayment") && (
              <Field label="Factura a cobrar">
                <select
                  value={invoiceId}
                  onChange={(e) => setInvoiceId(e.target.value)}
                  required
                >
                  {!payable.length && (
                    <option value="">No hay facturas con saldo</option>
                  )}
                  {payable.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.number} · {money(i.total - i.paid, ledger.currency)}{" "}
                      pendientes
                    </option>
                  ))}
                </select>
              </Field>
            )}
            {(action.kind === "expense" || action.kind === "editExpense") && (
              <Field label="Categoría del gasto">
                <select
                  value={category}
                  onChange={(e) =>
                    setCategory(e.target.value as typeof category)
                  }
                >
                  {Object.entries(expenseCategories).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </Field>
            )}
            {isMovement && (
              <Field label={`Importe (${ledger.currency})`}>
                <input
                  type="number"
                  min="0.01"
                  max={action.kind === "payment" || action.kind === "editPayment" ? balance : 100000000}
                  step="0.01"
                  required
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                />
              </Field>
            )}
            {dateRequired && (
              <Field
                label={
                  action.kind === "invoice" || action.kind === "editInvoice"
                    ? "Fecha de emisión"
                    : action.kind === "payment" || action.kind === "editPayment"
                      ? "Fecha del cobro"
                      : action.kind === "expense" || action.kind === "editExpense"
                        ? "Fecha del gasto"
                        : "Fecha de consolidación"
                }
                hint="Hora de Ecuador (UTC−5)"
              >
                <input
                  type="datetime-local"
                  required
                  min="1990-01-01T00:00"
                  value={at}
                  onChange={(e) => setAt(e.target.value)}
                />
              </Field>
            )}
            {(action.kind === "invoice" || action.kind === "editInvoice") && (
              <Field
                label="Vencimiento (opcional)"
                hint="Hora de Ecuador (UTC−5)"
              >
                <input
                  type="datetime-local"
                  min={at}
                  value={dueAt}
                  onChange={(e) => setDueAt(e.target.value)}
                />
              </Field>
            )}
            {(["payment", "expense", "editPayment", "editExpense"] as string[]).includes(action.kind) && (
              <Field label="Referencia del comprobante">
                <input
                  required
                  maxLength={150}
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                />
              </Field>
            )}
          </div>
          {(action.kind === "payment" || action.kind === "editPayment") && (
            <p className="ledger-balance" role="status">
              Saldo de la factura seleccionada:{" "}
              <strong>{money(balance, ledger.currency)}</strong>
            </p>
          )}
          {action.kind !== "close" && !isDelete && (
            <Field label={reasonRequired ? "Motivo" : "Nota (opcional)"}>
              <textarea
                rows={3}
                required={reasonRequired}
                minLength={reasonRequired ? 5 : undefined}
                maxLength={1000}
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </Field>
          )}
          {requiresAcknowledgement && (
            <label className="finance-checkbox">
              <input
                type="checkbox"
                checked={acknowledged}
                onChange={(e) => setAcknowledged(e.target.checked)}
              />
              <span>
                {action.kind === "initialize"
                  ? "Revisé el resumen y autorizo conservar estos saldos como movimientos iniciales."
                  : action.kind === "close"
                    ? "Revisé los saldos y confirmo el cierre contable."
                    : `Confirmo que quiero eliminar este ${action.kind === "voidPayment" ? "cobro" : action.kind === "voidExpense" ? "gasto" : "comprobante"}.`}
              </span>
            </label>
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
          <button
            type="submit"
            className={`button ${["void", "voidPayment", "voidExpense"].includes(action.kind) ? "danger" : "primary"}`}
            disabled={busy || (requiresAcknowledgement && !acknowledged)}
          >
            {busy
              ? "Guardando…"
              : action.kind === "reconcile"
                ? action.payment.reconciled
                  ? "Revertir conciliación"
                  : "Confirmar conciliación"
                : titles[action.kind]}
          </button>
        </div>
      </form>
    </Modal>
  );
}
