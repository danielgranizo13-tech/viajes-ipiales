import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { type RouteReportKind } from "@transporte/shared/route-report";
import { useApp } from "../../../app/context";
import { Card, EmptyState, ErrorMessage, Field, PageHeader } from "../../../components/ui";
import { api } from "../../../lib/api/client";
import { CountrySelect } from "../components/CountrySelect";
import { WorkbookForm, type Detail } from "../components/WorkbookForm";
import { RouteExcelButton } from "../components/RouteExcelButton";
import { NewWorkbookRowButton, WorkbookRowDialog } from "../components/NewWorkbookRowButton";

type Row = { id: string; code: string; tipo: RouteReportKind; routeName: string; conductor: string };

export default function InformeRutasPage() {
  const [params, setParams] = useSearchParams();
  const { can, notify } = useApp();
  const country = params.get("pais") === "Perú" ? "Perú" : "Colombia";
  const tipo = country === "Perú" ? "PERU" : "IPIALES";
  const creating = params.get("nueva") === "1" && can("informes_ruta:editar");
  const [rows, setRows] = useState<Row[]>([]);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(0);
  const countryRows = rows.filter(row => row.tipo === tipo);
  const id = params.get("viaje") || countryRows[0]?.id || "";

  useEffect(() => {
    let active = true;
    setError(null);
    if (creating) return;
    setLoading(true);
    api<Row[]>(`/reports/routes?tipo=${tipo}`).then(result => {
      if (active) setRows(result);
    }).catch(cause => { if (active) setError(cause); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [tipo, creating, version]);

  useEffect(() => {
    let active = true;
    setDetail(null);
    if (creating || !id) return;
    api<Detail>(`/reports/routes/${encodeURIComponent(id)}`).then(result => {
      if (active && result.tipo === tipo) setDetail(result);
    }).catch(cause => { if (active) setError(cause); });
    return () => { active = false; };
  }, [id, tipo, creating, version]);

  function showSaved(row: Detail) {
    setParams({ pais: row.tipo === "PERU" ? "Perú" : "Colombia", viaje: row.id });
    setVersion(v => v + 1);
  }
  return <div className="stack next-page">
    <PageHeader eyebrow="INFORME OPERATIVO" title="Rutas registradas"
      description="Registra o consulta las filas de la plantilla de cada país."
      actions={<div className="form-actions">{!creating && <NewWorkbookRowButton country={country} onSaved={showSaved} />}
        <RouteExcelButton key={country} initial={country} onError={setError} /></div>} />
    <ErrorMessage error={error} />
    {!creating && <Card title="Consultar registros">
      <fieldset className="finance-fieldset" disabled={busy}><div className="form-grid">
        <CountrySelect value={country} onChange={next => {
          setRows([]); setDetail(null); setError(null);
          setParams({ pais: next });
        }} />
        {!creating && <Field label="Registro"><select value={id} disabled={!countryRows.length || loading}
          onChange={event => setParams({ pais: country, viaje: event.target.value })}>
          {countryRows.map(row => <option key={row.id} value={row.id}>{row.code} · {row.routeName} · {row.conductor}</option>)}
        </select></Field>}
      </div></fieldset>
    </Card>}
    {!creating && !loading && !countryRows.length && !error && <EmptyState title="Sin registros para este país" description="Agrega la primera fila con los datos de su plantilla." />}
    {creating && <WorkbookRowDialog initialCountry={params.has("pais") ? country : undefined}
      onClose={() => setParams({ pais: country })} onSaved={showSaved} />}
    {!creating && detail && detail.id === id && detail.tipo === tipo &&
      <Card title={country === "Perú" ? "Plantilla de Perú" : "Plantilla de Colombia (Ipiales)"} subtitle={detail.code}>
        <WorkbookForm key={detail.id + ":" + version} tipo={tipo} detail={detail} busy={busy} setBusy={setBusy}
          onCancel={() => {}} onSaved={row => { showSaved(row); notify("Ficha guardada."); }} />
      </Card>}
  </div>;
}
