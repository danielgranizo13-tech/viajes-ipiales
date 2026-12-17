import { NewWorkbookRowButton } from "../components/NewWorkbookRowButton";
import { useEffect, useState } from "react";
import { carrierColumns, type CarrierTripRow, type RouteCountry } from "@transporte/shared/route-report";
import { api } from "../../../lib/api/client";
import { Card, EmptyState, ErrorMessage, Field, PageHeader } from "../../../components/ui";
import { CountrySelect } from "../components/CountrySelect";
import { RouteExcelButton } from "../components/RouteExcelButton";

export default function TransportistasPage() {
  const [country, setCountry] = useState<RouteCountry>("Colombia");
  const [rows, setRows] = useState<CarrierTripRow[]>([]);
  const [query, setQuery] = useState("");
  const [version, setVersion] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  useEffect(() => {
    let active = true;
    setLoading(true); setError(null);
    api<CarrierTripRow[]>(`/reports/routes/carriers?country=${encodeURIComponent(country)}`).then((result) => {
      if (active) setRows(result);
    }).catch((cause) => { if (active) setError(cause); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [country, version]);
  const columns = carrierColumns(country);
  const normalizedQuery = query.trim().toLocaleLowerCase();
  const matching = rows.filter((row) => row.country === country && [
    row.code, row.fields.fecha, row.fields.ruta, row.fields.conductor,
    row.fields.placa, row.fields.operadora, row.fields.empresa,
    row.fields.arrastre, row.fields.planilla, row.fields.facturaTrans,
    row.fields.factura, row.fields.producto, row.fields.cpi,
  ].join(" ").toLocaleLowerCase().includes(normalizedQuery));
  const pages = Math.max(1, Math.ceil(matching.length / 25));
  return <div className="stack finance-page">
    <PageHeader eyebrow="OPERACIÓN" title="Transportistas" description="Consulta el conductor, la empresa y las referencias de cada viaje por país de la ruta."
      actions={<div className="form-actions"><NewWorkbookRowButton country={country} onSaved={row => {
        setCountry(row.tipo === "PERU" ? "Perú" : "Colombia"); setVersion(v => v + 1); setPage(1); setQuery("");
      }} />
        <RouteExcelButton key={country} initial={country} source="transportistas" onError={setError} /></div>} />
    <ErrorMessage error={error} />
    <div className="form-grid"><CountrySelect value={country} onChange={(next) => {
      setCountry(next); setRows([]); setLoading(true); setPage(1); setQuery("");
    }} /><Field label="Buscar transportista"><input type="search" value={query} placeholder="Conductor, empresa, placa o viaje"
      onChange={(event) => { setQuery(event.target.value); setPage(1); }} /></Field></div>
    <Card title={`Viajes de transportistas · ${country}`}>
      {loading ? <p role="status">Cargando viajes…</p> : matching.length ? <>
        <div className="table-wrap"><table className="data-table"><thead><tr><th>Viaje</th>{columns.map((c) => <th key={c.key}>{c.label}</th>)}</tr></thead>
        <tbody>{matching.slice((page - 1) * 25, page * 25).map((row) => <tr key={row.id}><td>{row.code}</td>
          {columns.map((c) => <td key={c.key}>{row.fields[c.key] === "" ? "—" : row.fields[c.key]}</td>)}</tr>)}</tbody></table></div>
        <div className="form-actions"><span>{matching.length} viajes · Página {page} de {pages}</span>
          <button className="button secondary" disabled={page === 1} onClick={() => setPage(page - 1)}>Anterior</button>
          <button className="button secondary" disabled={page >= pages} onClick={() => setPage(page + 1)}>Siguiente</button></div>
      </> : !error && <EmptyState title="Sin viajes para esta selección" description="Revisa el país o el texto de búsqueda." />}
    </Card>
  </div>;
}
