import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, FileSpreadsheet, RefreshCw, Search } from "lucide-react";
import { useApp } from "../../../app/context";
import {
  Card,
  EmptyState,
  ErrorMessage,
  Field,
  Modal,
  PageHeader,
  Stat,
} from "../../../components/ui";
import { api } from "../../../lib/api/client";
import { dateOnly, dateTime, money } from "../../../lib/utils/format";
import {
  fieldLabels,
  type ImportBatchDetail,
  type ImportField,
  type ImportRow,
} from "../types";
import type { ImportQuality } from "../../../types/next";
import "../styles/importacion.css";
import "../../next/next.css";

export default function ImportacionDetallePage() {
  const { id } = useParams();
  const { can } = useApp();
  const [batch, setBatch] = useState<ImportBatchDetail | null>(null);
  const [quality, setQuality] = useState<ImportQuality | null>(null);
  const [qualityError, setQualityError] = useState<unknown>(null);
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [page, setPage] = useState(1);
  const [detail, setDetail] = useState<ImportRow | null>(null);
  const [tab, setTab] = useState<"rows" | "mapping">("rows");
  useEffect(() => {
    let active = true;
    setBatch(null);
    setQuality(null);
    setQualityError(null);
    setError(null);
    setLoading(true);
    setDetail(null);
    setPage(1);
    setQuery("");
    setStatus("all");
    if (!id) {
      setLoading(false);
      return;
    }
    api<ImportBatchDetail>(`/import/${encodeURIComponent(id)}`)
      .then((result) => {
        if (active) setBatch(result);
        void api<ImportQuality>(`/import/${encodeURIComponent(id)}/quality`)
          .then((review) => { if (active) setQuality(review); })
          .catch((reviewError) => { if (active) setQualityError(reviewError); });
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
  }, [id, attempt]);
  const records = new Map((batch?.records || []).map((r) => [r.rowNumber, r]));
  const filtered = (batch?.rows || []).filter(
    (row) =>
      (status === "all" ||
        (status === "imported" && records.has(row.rowNumber)) ||
        (status === "invalid" && row.issues.length > 0) ||
        (status === "duplicates" && row.duplicate) ||
        (status === "valid" && !row.issues.length && !row.duplicate)) &&
      `${row.rowNumber} ${row.values.plate} ${row.values.driver} ${row.values.company} ${row.values.route} ${row.values.reference} ${row.values.client}`
        .toLocaleLowerCase()
        .includes(query.trim().toLocaleLowerCase()),
  );
  const pages = Math.max(1, Math.ceil(filtered.length / 20)),
    current = Math.min(page, pages);
  return (
    <div className="stack import-detail-page">
      <Link className="button ghost" to="/importacion">
        <ArrowLeft size={17} />
        Volver a importaciones
      </Link>
      <PageHeader
        eyebrow="TRAZABILIDAD DEL ARCHIVO"
        title={batch?.fileName || "Detalle de importación"}
        description="Consulta la validación, la correspondencia de columnas y los registros guardados de este lote."
        actions={
          <button
            className="button secondary"
            disabled={loading}
            onClick={() => setAttempt((v) => v + 1)}
          >
            <RefreshCw size={16} />
            Actualizar lote
          </button>
        }
      />
      <ErrorMessage error={error} />
      {loading && <p role="status">Cargando el lote…</p>}
      {!loading && !batch && !error && (
        <EmptyState title="No se encontró el lote" />
      )}
      {batch && (
        <>
          <div className="stats-grid">
            <Stat
              label="Filas revisadas"
              value={batch.rows.length}
              icon={<FileSpreadsheet size={20} />}
            />
            <Stat
              label="Viajes guardados"
              value={batch.records.length}
              detail={
                batch.status === "CONFIRMED"
                  ? "Confirmación registrada"
                  : "Lote sin confirmar"
              }
            />
            <Stat
              label="Filas con errores"
              value={batch.summary.invalid}
              detail="Requieren corregir el archivo de origen"
            />
            <Stat
              label="Posibles duplicados"
              value={batch.summary.duplicates}
              detail="Excluidos de la selección válida"
            />
          </div>
          {qualityError && <ErrorMessage error={qualityError} />}
          {quality && <Card title="Control del lote" subtitle="Comparación de filas válidas de la vista previa con las realmente guardadas.">
            <div className="stats-grid">
              <Stat label="Aptas para selección" value={quality.counts.eligible} color="green" />
              <Stat label="Guardadas" value={quality.counts.imported} />
              <Stat label="Aptas sin guardar" value={quality.counts.pending} />
              <Stat label="Rutas detectadas" value={quality.routes.length} />
            </div>
            {quality.financials && <div className="next-quality-financials"><h3>Sumas del lote · {quality.financials.currency}</h3><div className="table-wrap"><table className="data-table"><thead><tr><th>Concepto</th><th>Filas aptas</th><th>Filas guardadas</th></tr></thead><tbody>{(["freight", "cost", "fuel", "advance"] as const).map((field) => <tr key={field}><td>{{ freight: "Flete", cost: "Costo transporte", fuel: "Combustible", advance: "Anticipo" }[field]}</td><td>{money(quality.financials!.eligible[field], quality.financials!.currency)}</td><td>{money(quality.financials!.imported[field], quality.financials!.currency)}</td></tr>)}</tbody></table></div></div>}
            {quality.issues.length > 0 && <div className="next-quality-issues"><h3>Incidencias más frecuentes</h3><ul>{quality.issues.slice(0, 8).map((item) => <li key={item.message}>{item.message} <strong>{item.count}</strong></li>)}</ul></div>}
            <p className="muted small">{quality.note}</p>
          </Card>}
          <Card
            title="Información del lote"
            action={
              <span
                className={`badge ${batch.status === "CONFIRMED" ? "verde" : "azul"}`}
              >
                {batch.status === "CONFIRMED" ? "Confirmado" : "Vista previa"}
              </span>
            }
          >
            <dl className="import-batch-meta">
              <div>
                <dt>Hoja / encabezados</dt>
                <dd>
                  {batch.sheetName} · fila {batch.options.headerRow}
                </dd>
              </div>
              <div>
                <dt>Validado el</dt>
                <dd>{dateTime(batch.createdAt)}</dd>
              </div>
              <div>
                <dt>Confirmado el</dt>
                <dd>
                  {batch.confirmedAt
                    ? dateTime(batch.confirmedAt)
                    : "Sin confirmación"}
                </dd>
              </div>
              <div>
                <dt>Moneda declarada</dt>
                <dd className="mono">{batch.options.currency}</dd>
              </div>
              <div>
                <dt>Importación contable</dt>
                <dd>
                  {batch.options.includeFinancials
                    ? "Importes mapeados incluidos"
                    : "Sólo datos históricos; importes de origen conservados"}
                </dd>
              </div>
            </dl>
            <p className="import-history-note">
              La información de este lote conserva el archivo de origen y su
              validación. Los viajes guardados son históricos y no confirman
              disponibilidad de flota.{" "}
              {batch.status === "PREVIEW"
                ? "Para confirmar una importación, vuelve a validar el archivo en la pantalla Importar Excel."
                : ""}
            </p>
          </Card>
          <div
            className="import-detail-tabs"
            role="tablist"
            aria-label="Contenido del lote"
          >
            <button
              role="tab"
              aria-selected={tab === "rows"}
              onClick={() => setTab("rows")}
            >
              Filas del archivo
            </button>
            <button
              role="tab"
              aria-selected={tab === "mapping"}
              onClick={() => setTab("mapping")}
            >
              Correspondencia de columnas
            </button>
          </div>
          {tab === "mapping" ? (
            <Card title="Correspondencia utilizada">
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Campo del sistema</th>
                      <th>Columna de origen</th>
                    </tr>
                  </thead>
                  <tbody>
                    {Object.entries(batch.options.mapping).map(
                      ([field, column]) => (
                        <tr key={field}>
                          <td>{fieldLabels[field as ImportField] || field}</td>
                          <td>
                            {column} ·{" "}
                            {batch.options.headers?.find(
                              (h) => h.column === column,
                            )?.label || "Sin encabezado"}
                          </td>
                        </tr>
                      ),
                    )}
                  </tbody>
                </table>
              </div>
              <p className="muted small">
                El mapeo de un lote guardado no se modifica. Una validación
                nueva produce un lote independiente y vuelve a detectar
                duplicados.
              </p>
            </Card>
          ) : (
            <Card
              title="Registros del archivo"
              subtitle="El estado Guardada corresponde a una fila confirmada en este lote; una fila válida puede no haberse seleccionado."
            >
              <div className="form-grid">
                <Field label="Buscar en el lote">
                  <div className="search-input">
                    <Search size={16} />
                    <input
                      type="search"
                      value={query}
                      placeholder="Fila, placa, empresa o referencia"
                      onChange={(e) => {
                        setQuery(e.target.value);
                        setPage(1);
                      }}
                    />
                  </div>
                </Field>
                <Field label="Estado de la fila">
                  <select
                    value={status}
                    onChange={(e) => {
                      setStatus(e.target.value);
                      setPage(1);
                    }}
                  >
                    <option value="all">Todas las filas</option>
                    <option value="imported">Guardadas</option>
                    <option value="valid">Válidas en la revisión</option>
                    <option value="invalid">Con errores</option>
                    <option value="duplicates">Posibles duplicados</option>
                  </select>
                </Field>
              </div>
              {!filtered.length ? (
                <EmptyState title="No hay filas con estos filtros" />
              ) : (
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Fila / fecha</th>
                        <th>Placa / conductor</th>
                        <th>Empresa / ruta</th>
                        <th>Estado</th>
                        <th>Viaje generado</th>
                        <th>Origen</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filtered
                        .slice((current - 1) * 20, current * 20)
                        .map((row) => {
                          const record = records.get(row.rowNumber);
                          return (
                            <tr key={row.rowNumber}>
                              <td>
                                <strong className="mono">
                                  #{row.rowNumber}
                                </strong>
                                <small>
                                  {row.values.date
                                    ? dateOnly(row.values.date)
                                    : "Fecha inválida"}
                                </small>
                              </td>
                              <td>
                                <strong className="mono">
                                  {row.values.plate || "Sin placa"}
                                </strong>
                                <small>
                                  {row.values.driver || "Sin conductor"}
                                </small>
                              </td>
                              <td>
                                {row.values.company || "Sin empresa"}
                                <small>{row.values.route || "Sin ruta"}</small>
                              </td>
                              <td>
                                <span
                                  className={`badge ${record ? "verde" : row.issues.length ? "rojo" : row.duplicate ? "amarillo" : "gris"}`}
                                >
                                  {record
                                    ? "Guardada"
                                    : row.issues.length
                                      ? "Con errores"
                                      : row.duplicate
                                        ? "Posible duplicado"
                                        : "No guardada"}
                                </span>
                              </td>
                              <td>
                                {record ? (
                                  can("viajes:leer") ? (
                                    <Link
                                      className="mono"
                                      to={`/seguimiento/${record.tripId}`}
                                    >
                                      {record.code || "Ver viaje"}
                                    </Link>
                                  ) : (
                                    <span className="mono">{record.code}</span>
                                  )
                                ) : (
                                  "—"
                                )}
                              </td>
                              <td>
                                <button
                                  className="button ghost"
                                  onClick={() => setDetail(row)}
                                  aria-label={`Ver origen de fila ${row.rowNumber}`}
                                >
                                  Ver origen
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                    </tbody>
                  </table>
                </div>
              )}
              <div className="ops-pagination">
                <span className="small muted">
                  {filtered.length} filas · Página {current} de {pages}
                </span>
                <div className="form-actions">
                  <button
                    className="button secondary"
                    disabled={current === 1}
                    onClick={() => setPage(current - 1)}
                  >
                    Anterior
                  </button>
                  <button
                    className="button secondary"
                    disabled={current === pages}
                    onClick={() => setPage(current + 1)}
                  >
                    Siguiente
                  </button>
                </div>
              </div>
            </Card>
          )}
          {detail && (
            <Modal
              title={`Origen · fila ${detail.rowNumber}`}
              onClose={() => setDetail(null)}
            >
              <div className="stack">
                {detail.issues.length > 0 && (
                  <ErrorMessage error={detail.issues.join(" ")} />
                )}
                {detail.warnings.length > 0 && (
                  <ul>
                    {detail.warnings.map((warning, i) => (
                      <li key={i}>{warning}</li>
                    ))}
                  </ul>
                )}
                {batch.options.includeFinancials && (
                  <p>
                    Flete mapeado:{" "}
                    <strong>
                      {money(detail.values.freight, batch.options.currency)}
                    </strong>
                    . Moneda declarada en el lote; sin conversión automática.
                  </p>
                )}
                {records.has(detail.rowNumber) && can("contabilidad:leer") && (
                  <Link
                    className="button secondary"
                    to={`/contabilidad/${records.get(detail.rowNumber)!.tripId}`}
                  >
                    Consultar contabilidad del viaje
                  </Link>
                )}
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Columna original</th>
                        <th>Valor</th>
                      </tr>
                    </thead>
                    <tbody>
                      {Object.entries(detail.original).map(([key, value]) => (
                        <tr key={key}>
                          <td>{key}</td>
                          <td>{value === null ? "Vacío" : String(value)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </Modal>
          )}
        </>
      )}
    </div>
  );
}
