import { useEffect, useState, type FormEvent } from "react";
import { accountingReferences, reportKind, workbookColumns, reportCxc, type RouteReportFields } from "@transporte/shared/route-report";
import { useApp } from "../../../app/context";
import { Card, ErrorMessage, Field } from "../../../components/ui";
import { api } from "../../../lib/api/client";
import type { OperationDetail } from "../../../types/next";
import type { AccountingTrip } from "../../../types";
import { ReportField } from "../../reportes/components/ReportField";

const empty = { cpi: "", planilla: "", cashReference: "", carrierInvoice: "", note: "", reportFields: {} as RouteReportFields };
export function TripRequirements({ trip, version = 0 }: { trip: AccountingTrip; version?: number }) {
  const { can, mutate, notify } = useApp();
  const [detail, setDetail] = useState<OperationDetail | null>(null);
  const [form, setForm] = useState(empty);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    setDetail(null); setError(null); setReason("");
    api<OperationDetail>(`/accounting/trips/${trip.id}/operation`).then((result) => {
      if (active) { setDetail(result); setForm({ ...empty, ...result.fields, reportFields: result.reportFields ?? {} }); }
    }).catch((cause) => { if (active) setError(cause); });
    return () => { active = false; };
  }, [trip.id, version]);
  if (!detail || detail.tripId !== trip.id || detail.country !== trip.country) {
    return error ? <ErrorMessage error={error} /> : <p>Cargando requisitos del viaje…</p>;
  }
  const columns = accountingReferences[detail.country];
  const referenceValues: Record<string, string> = { cpi: form.cpi, planilla: form.planilla, cashReference: form.cashReference, carrierInvoice: form.carrierInvoice, note: form.note };
  const savedReferences = detail.fields as Record<string, string> | null;
  const tipo = reportKind(detail.country, trip.routeName);
  const templateColumns = tipo ? workbookColumns(tipo) : [];
  const referenceChanges = Object.fromEntries([...columns.map((col) => col.key), "note" as const]
    .filter((key) => referenceValues[key].trim() !== (savedReferences?.[key] || "").trim())
    .map((key) => [key, referenceValues[key].trim()]));
  const reportChanges = Object.fromEntries(templateColumns
    .filter(({ key }) => String(form.reportFields[key] ?? "") !== String(detail.reportFields?.[key] ?? ""))
    .map(({ key }) => [key, form.reportFields[key] ?? ""]));
  const changes = { ...referenceChanges, ...(Object.keys(reportChanges).length ? { reportFields: reportChanges } : {}) };
  const changed = Object.keys(changes).length > 0;
  const editable = can("contabilidad:editar") && !trip.accounting.closed && trip.stage !== "CANCELADO";
  async function save(event: FormEvent) {
    event.preventDefault();
    if (!editable || !changed || reason.trim().length < 5 || busy) return;
    setBusy(true); setError(null);
    try {
      await mutate(`/accounting/trips/${trip.id}/operation`, "PUT", { ...changes, motivo: reason.trim() });
      const fields = { ...form, ...referenceChanges, reportFields: { ...form.reportFields } };
      setDetail((previous) => previous && { ...previous, fields });
      setForm(fields); setReason(""); notify("Referencias de liquidación guardadas.");
    } catch (cause) { setError(cause); } finally { setBusy(false); }
  }
  const { readiness } = detail;
  return <Card title={`Datos de ${detail.country}`} subtitle={`${trip.code} · ${trip.routeName}`}>
    <ErrorMessage error={error} />
    <form className="stack" onSubmit={save}>
    {tipo && <><h3>Campos de la plantilla</h3><div className="form-grid">{templateColumns.map((column) => <ReportField key={column.key} column={column} value={column.key === "cxcTci" ? reportCxc(form.reportFields) : form.reportFields[column.key] ?? ""} disabled={!editable || busy} onChange={(value) => setForm((previous) => ({ ...previous, reportFields: { ...previous.reportFields, [column.key]: value } }))} />)}</div></>}
    <h3>Referencias para la liquidación</h3><div className="form-grid">
      {columns.map(({ key, label }) => <Field key={key} label={label}><input value={form[key]} maxLength={100}
        disabled={!editable || busy} onChange={(e) => setForm({ ...form, [key]: e.target.value })} /></Field>)}
    </div>
    <Field label="Nota de liquidación"><textarea value={form.note} maxLength={2000} disabled={!editable || busy}
      onChange={(e) => setForm({ ...form, note: e.target.value })} /></Field>
    {editable && <><Field label="Motivo del cambio"><input required minLength={5} maxLength={1000} value={reason} disabled={busy}
      onChange={(e) => setReason(e.target.value)} /></Field>
      <p role="status" className="small muted">{!changed ? "Escribe o modifica una referencia o la nota." : reason.trim().length < 5
        ? "Añade un motivo de al menos cinco caracteres." : "Listo para guardar las referencias."}</p>
      <div className="form-actions"><button className="button primary" disabled={busy || !changed || reason.trim().length < 5}>Guardar referencias</button></div></>}
    </form>
    <h3>Documentos para el cierre</h3>
    {readiness.requiredDocuments.length ? <ul>{readiness.requiredDocuments.map((doc) => {
      const missing = readiness.missingDocuments.some((d) => d.category === doc.category && d.entityType === doc.entityType);
      return <li key={doc.entityType + doc.category}>{doc.category} · {doc.entityType === "TRIP" ? "viaje" : doc.entityType === "DRIVER" ? "conductor" : "vehículo"} · {missing ? "Pendiente" : "Presentado"}</li>;
    })}</ul> : <p className="small muted">Esta ruta no tiene documentos obligatorios configurados para el cierre.</p>}
  </Card>;
}
