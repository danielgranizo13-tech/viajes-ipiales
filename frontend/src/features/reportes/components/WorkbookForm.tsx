import { useState, type FormEvent, type ReactNode } from "react";
import { reportKind, reportCxc, reportMonth, workbookColumns, type RouteReportFields, type RouteReportKind } from "@transporte/shared/route-report";
import { useApp } from "../../../app/context";
import { ErrorMessage, StatusBadge } from "../../../components/ui";
import { api } from "../../../lib/api/client";
import { ReportField } from "./ReportField";

export type Detail = { id: string; code: string; tipo: RouteReportKind; routeName: string; fields: RouteReportFields };

export function WorkbookForm({ tipo, detail, busy, setBusy, onSaved, onCancel, countrySelector, draft, onDraftChange }: {
  tipo: RouteReportKind | null; detail: Detail | null; busy: boolean; setBusy: (value: boolean) => void;
  countrySelector?: ReactNode;
  draft?: RouteReportFields;
  onDraftChange?: (next: RouteReportFields) => void;
  onSaved: (row: Detail) => void; onCancel?: () => void;
}) {
  const { can, data, availability } = useApp();
  const [form, setForm] = useState<RouteReportFields>(() => ({ ...(detail?.fields ?? draft) }));
  const [requestId] = useState(() => crypto.randomUUID());
  const [error, setError] = useState<unknown>(null);
  const columns = tipo ? workbookColumns(tipo) : [];
  const companyKey = tipo === "PERU" ? "empresa" : "operadora";
  const choices: Record<string, string[]> = {
    ruta: can("rutas:leer") ? data.routes.filter(r => r.active !== false && reportKind(r.country, r.destination + " " + r.name) === tipo).map(r => r.name) : [],
    placa: can("vehiculos:leer") ? data.vehicles.filter(v => v.active !== false).map(v => v.plate) : [],
    conductor: can("conductores:leer") ? data.drivers.filter(d => d.active !== false).map(d => d.name) : [],
    [companyKey]: can("empresas:leer") ? (data.companies || []).filter(c => c.active).map(c => c.name) : [],
  };
  const selectedVehicle = can("disponibilidad:leer") && availability.find(row =>
    row.vehicle.plate.toUpperCase() === String(form.placa || "").trim().toUpperCase());
  const editable = can("informes_ruta:editar");
  async function save(event: FormEvent) {
    event.preventDefault();
    if (!tipo || !editable || busy || !form.fecha) return;
    setBusy(true); setError(null);
    const fields = Object.fromEntries(columns.filter(c => c.type !== "derived").map(c => [c.key, form[c.key] ?? ""]));
    try {
      const saved = detail
        ? await api<Detail>(`/reports/routes/${encodeURIComponent(detail.id)}`, "PUT", { fields })
        : await api<Detail>("/reports/routes", "POST", { tipo, requestId, fields });
      onSaved(saved);
    } catch (cause) { setError(cause); } finally { setBusy(false); }
  }
  return <form className="stack" onSubmit={save}>
    <fieldset disabled={busy} className="finance-fieldset">
      {countrySelector}
      <ErrorMessage error={error} /><div className="form-grid">{columns.map(column => {
        const value = column.key === "mes" ? (detail && detail.fields.fecha === form.fecha ? detail.fields.mes ?? "" : reportMonth(String(form.fecha || "")))
          : column.key === "cxcTci" ? reportCxc(form) : form[column.key] ?? "";
        const isCatalogSelect = column.key === "ruta" || column.key === companyKey;
        const options = choices[column.key] ?? [];
        if (isCatalogSelect && typeof value === "string" && value && !options.includes(value)) options.unshift(value);
        return <ReportField key={column.key} column={column} value={value} disabled={busy || !editable} choices={options} select={isCatalogSelect}
          note={column.key === "placa" && selectedVehicle ? <StatusBadge value={selectedVehicle} /> : undefined}
          onChange={value => {
            const next = { ...form, [column.key]: value };
            setForm(next);
            onDraftChange?.(next);
          }} />;
      })}</div>
    </fieldset>
    {tipo && <div className="form-actions">
      {!detail && onCancel && <button className="button secondary" type="button" disabled={busy} onClick={onCancel}>Cancelar</button>}
      {editable && <button className="button primary" disabled={busy || !form.fecha}>
        {busy ? "Guardando…" : detail ? "Guardar cambios" : "Guardar ruta"}
      </button>}
    </div>}
  </form>;
}
