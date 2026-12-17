import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { CheckCircle2, FileSpreadsheet, RefreshCw, Upload } from "lucide-react";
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
  importFields,
  type ImportField,
  type ImportHistory,
  type ImportPreview,
  type ImportResult,
  type ImportRow,
} from "../types";
import "../styles/importacion.css";

export default function ImportacionPage() {
  const { data, can, mutate, notify } = useApp();
  const [file, setFile] = useState<File | null>(null);
  const [sheet, setSheet] = useState("");
  const [header, setHeader] = useState("");
  const [mapping, setMapping] = useState<Partial<Record<ImportField, number>>>(
    {},
  );
  const [routeMappings, setRouteMappings] = useState<Record<string, string>>(
    {},
  );
  const [currency, setCurrency] = useState<"USD" | "PEN" | "COP">("USD");
  const [financials, setFinancials] = useState(false);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [dirty, setDirty] = useState(false);
  const [selected, setSelected] = useState<number[]>([]);
  const [motivo, setMotivo] = useState("");
  const [historical, setHistorical] = useState(false);
  const [resources, setResources] = useState(false);
  const [busy, setBusy] = useState<"preview" | "confirm" | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [history, setHistory] = useState<ImportHistory[]>([]);
  const [historyError, setHistoryError] = useState<unknown>(null);
  const [page, setPage] = useState(1);
  const [filter, setFilter] = useState("all");
  const [detail, setDetail] = useState<ImportRow | null>(null);
  const loadHistory = async () => {
    try {
      setHistory(await api<ImportHistory[]>("/import/history"));
      setHistoryError(null);
    } catch (err) {
      setHistoryError(err);
    }
  };
  useEffect(() => {
    void loadHistory();
  }, []);
  const change = () => {
    setDirty(true);
    setResult(null);
    setSelected([]);
    setHistorical(false);
    setResources(false);
  };
  async function validate(event: FormEvent) {
    event.preventDefault();
    if (!file || busy || !can("importacion:ejecutar")) return;
    setError(null);
    if (
      !file.name.toLowerCase().endsWith(".xlsx") ||
      file.size > 8 * 1024 * 1024
    ) {
      setError(new Error("Selecciona un archivo .xlsx de hasta 8 MB."));
      return;
    }
    const options = {
      ...(sheet.trim() ? { sheet: sheet.trim() } : {}),
      ...(header ? { headerRow: Number(header) } : {}),
      ...(Object.keys(mapping).length ? { mapping } : {}),
      routeMappings,
      currency,
      includeFinancials: financials,
    };
    const body = new FormData();
    body.append("file", file);
    body.append("options", JSON.stringify(options));
    setBusy("preview");
    try {
      const next = await api<ImportPreview>("/import/preview", "POST", body);
      setPreview(next);
      setSheet(next.sheetName);
      setHeader(String(next.headerRow));
      setMapping(next.mapping);
      setDirty(false);
      setSelected([]);
      setResult(null);
      setMotivo("");
      setHistorical(false);
      setResources(false);
      setPage(1);
      setFilter("all");
      await loadHistory();
      notify("Vista previa validada. Revisa las filas antes de confirmar.");
    } catch (err) {
      setError(err);
      setDirty(true);
    } finally {
      setBusy(null);
    }
  }
  async function confirm(event: FormEvent) {
    event.preventDefault();
    if (!preview || busy || dirty || result || !can("importacion:ejecutar"))
      return;
    const valid = new Set(
      preview.rows
        .filter((row) => !row.duplicate && !row.issues.length)
        .map((row) => row.rowNumber),
    );
    if (
      !selected.length ||
      selected.some((row) => !valid.has(row)) ||
      !historical ||
      !resources ||
      motivo.trim().length < 5
    ) {
      setError(
        new Error(
          "Selecciona filas válidas, completa las dos confirmaciones y explica el motivo con al menos cinco caracteres.",
        ),
      );
      return;
    }
    setBusy("confirm");
    setError(null);
    try {
      const saved = await mutate<ImportResult>("/import/confirm", "POST", {
        batchId: preview.batchId,
        selectedRows: selected,
        motivo: motivo.trim(),
        acknowledgeHistorical: true,
        acknowledgeNewResources: true,
      });
      setResult(saved);
      await loadHistory();
      notify(`${saved.imported} registros históricos importados.`);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(null);
    }
  }
  const visible =
    preview?.rows.filter(
      (row) =>
        filter === "all" ||
        (filter === "valid" && !row.duplicate && !row.issues.length) ||
        (filter === "invalid" && row.issues.length > 0) ||
        (filter === "duplicates" && row.duplicate),
    ) || [];
  const pages = Math.max(1, Math.ceil(visible.length / 20));
  const current = Math.min(page, pages);
  return (
    <div className="stack">
      <PageHeader
        eyebrow="Datos históricos"
        title="Importar desde Excel"
        description="Valida el archivo, relaciona sus columnas y selecciona las filas que deseas guardar."
        actions={<Link className="button secondary" to="/importacion/equivalencias">Equivalencias de rutas</Link>}
      />
      <ErrorMessage error={error} />
      <Card
        title="1. Archivo y configuración"
        subtitle="La vista previa no crea viajes ni cambia la disponibilidad de la flota."
      >
        <form className="stack" onSubmit={validate}>
          <fieldset disabled={Boolean(busy)} className="finance-fieldset">
            <div className="form-grid">
              <Field
                label="Archivo Excel (.xlsx)"
                hint="Máximo 8 MB y 5.000 filas por hoja."
              >
                <input
                  type="file"
                  accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                  required
                  onChange={(event) => {
                    setFile(event.target.files?.[0] || null);
                    setPreview(null);
                    setMapping({});
                    setRouteMappings({});
                    setSheet("");
                    setHeader("");
                    change();
                  }}
                />
              </Field>
              <Field
                label="Hoja del archivo"
                hint="Vacío para detección automática; puedes escribir el nombre exacto."
              >
                <input
                  value={sheet}
                  list="import-sheets"
                  onChange={(event) => {
                    setSheet(event.target.value);
                    setMapping({});
                    change();
                  }}
                  placeholder="Detección automática"
                />
                <datalist id="import-sheets">
                  {preview?.sheets.map((item) => (
                    <option key={item.name} value={item.name}>
                      {item.rows} filas
                    </option>
                  ))}
                </datalist>
              </Field>
              <Field
                label="Fila de encabezados"
                hint="Numeración desde 1. Vacío para detectar el encabezado."
              >
                <input
                  type="number"
                  min={1}
                  max={30}
                  value={header}
                  onChange={(event) => {
                    setHeader(event.target.value);
                    setMapping({});
                    change();
                  }}
                />
              </Field>
              <Field label="Moneda de los registros">
                <select
                  value={currency}
                  onChange={(event) => {
                    setCurrency(event.target.value as typeof currency);
                    change();
                  }}
                >
                  <option value="USD">USD · Dólares</option>
                  <option value="PEN">PEN · Soles</option>
                  <option value="COP">COP · Pesos colombianos</option>
                </select>
              </Field>
            </div>
            <label className="finance-checkbox">
              <input
                type="checkbox"
                checked={financials}
                onChange={(event) => {
                  setFinancials(event.target.checked);
                  change();
                }}
              />
              <span>
                Importar también los valores contables después de revisar su
                correspondencia
              </span>
            </label>
            <p className="info-note">
              De forma predeterminada, los importes se conservan en los datos
              originales y no se convierten en contabilidad. Los registros
              importados serán históricos.
            </p>
            <details className="import-options">
              <summary>Correspondencia de columnas</summary>
              <p className="muted small">
                Usa la columna de Excel numerada desde 1. Fecha, conductor,
                placa, empresa y ruta son obligatorias si defines una
                correspondencia manual.
              </p>
              <div className="form-grid">
                {importFields.map((field) => (
                  <Field label={fieldLabels[field]} key={field}>
                    {preview?.headers.length ? (
                      <select
                        value={mapping[field] || ""}
                        onChange={(event) => {
                          const next = { ...mapping };
                          if (event.target.value)
                            next[field] = Number(event.target.value);
                          else delete next[field];
                          setMapping(next);
                          change();
                        }}
                      >
                        <option value="">Sin asignar</option>
                        {preview.headers.map((column) => (
                          <option value={column.column} key={column.column}>
                            {column.column}. {column.label}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type="number"
                        min={1}
                        max={100}
                        value={mapping[field] || ""}
                        onChange={(event) => {
                          const next = { ...mapping };
                          if (event.target.value)
                            next[field] = Number(event.target.value);
                          else delete next[field];
                          setMapping(next);
                          change();
                        }}
                      />
                    )}
                  </Field>
                ))}
              </div>
            </details>
            {preview && (
              <details
                className="import-options"
                open={preview.rows.some((row) => !row.values.routeId)}
              >
                <summary>Relacionar rutas del archivo</summary>
                <div className="form-grid">
                  {preview.routeValues.map((raw) => (
                    <Field label={raw || "Ruta vacía en el archivo"} key={raw}>
                      <select
                        value={routeMappings[raw] || ""}
                        onChange={(event) => {
                          const next = { ...routeMappings };
                          if (event.target.value)
                            next[raw] = event.target.value;
                          else delete next[raw];
                          setRouteMappings(next);
                          change();
                        }}
                      >
                        <option value="">
                          Coincidencia automática por nombre
                        </option>
                        {data.routes
                          .filter((route) => route.active !== false)
                          .map((route) => (
                            <option value={route.id} key={route.id}>
                              {route.name}
                            </option>
                          ))}
                      </select>
                    </Field>
                  ))}
                </div>
              </details>
            )}
          </fieldset>
          <div className="form-actions">
            {dirty && preview && (
              <span className="badge amarillo">
                Cambios pendientes de validar
              </span>
            )}
            <button
              className="button primary"
              disabled={!file || Boolean(busy)}
            >
              <FileSpreadsheet size={18} />
              {busy === "preview"
                ? "Validando archivo…"
                : preview
                  ? "Volver a validar"
                  : "Validar archivo"}
            </button>
          </div>
        </form>
      </Card>
      {preview && (
        <>
          <div className="stats-grid">
            <Stat label="Filas detectadas" value={preview.summary.total} />
            <Stat
              label="Válidas para importar"
              value={preview.summary.valid}
              color="green"
            />
            <Stat
              label="Con errores"
              value={preview.summary.invalid}
              color="red"
            />
            <Stat
              label="Duplicadas"
              value={preview.summary.duplicates}
              detail={`${preview.summary.warnings} filas con observaciones`}
            />
          </div>
          <Card
            title="2. Revisar y seleccionar filas"
            subtitle={`${preview.fileName} · ${preview.sheetName} · Encabezado en fila ${preview.headerRow}`}
          >
            <div className="filters">
              <select
                aria-label="Filtrar filas de importación"
                value={filter}
                onChange={(event) => {
                  setFilter(event.target.value);
                  setPage(1);
                }}
              >
                <option value="all">Todas las filas</option>
                <option value="valid">Válidas sin duplicados</option>
                <option value="invalid">Con errores</option>
                <option value="duplicates">Duplicadas</option>
              </select>
              <button
                className="button secondary"
                disabled={dirty || Boolean(busy) || Boolean(result)}
                onClick={() =>
                  setSelected(
                    preview.rows
                      .filter((row) => !row.duplicate && !row.issues.length)
                      .map((row) => row.rowNumber),
                  )
                }
              >
                Seleccionar todas las válidas
              </button>
              <button
                className="button ghost"
                disabled={Boolean(busy) || Boolean(result)}
                onClick={() => setSelected([])}
              >
                Limpiar selección
              </button>
              <span className="badge azul">
                {selected.length} seleccionadas
              </span>
            </div>
            {visible.length ? (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Importar</th>
                      <th>Fila / fecha</th>
                      <th>Vehículo / conductor</th>
                      <th>Empresa / ruta</th>
                      <th>Revisión</th>
                      {preview.includeFinancials && <th>Flete</th>}
                      <th>Origen</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visible
                      .slice((current - 1) * 20, current * 20)
                      .map((row) => (
                        <tr key={row.rowNumber}>
                          <td>
                            <input
                              type="checkbox"
                              aria-label={`Importar fila ${row.rowNumber}`}
                              checked={selected.includes(row.rowNumber)}
                              disabled={
                                dirty ||
                                Boolean(busy) ||
                                Boolean(result) ||
                                row.duplicate ||
                                row.issues.length > 0
                              }
                              onChange={(event) =>
                                setSelected((previous) =>
                                  event.target.checked
                                    ? [...previous, row.rowNumber]
                                    : previous.filter(
                                        (value) => value !== row.rowNumber,
                                      ),
                                )
                              }
                            />
                          </td>
                          <td>
                            Fila {row.rowNumber}
                            <small>
                              {row.values.date
                                ? dateOnly(row.values.date)
                                : "Fecha inválida"}
                            </small>
                          </td>
                          <td>
                            <strong className="mono">{row.values.plate}</strong>
                            <small>{row.values.driver}</small>
                          </td>
                          <td>
                            {row.values.company}
                            <small>{row.values.route}</small>
                          </td>
                          <td>
                            <span
                              className={`badge ${row.duplicate ? "gris" : row.issues.length ? "rojo" : "verde"}`}
                            >
                              {row.duplicate
                                ? "Duplicada"
                                : row.issues.length
                                  ? "Requiere corrección"
                                  : "Válida"}
                            </span>
                            {row.issues.map((issue, index) => (
                              <small key={index} className="import-issue">
                                {issue}
                              </small>
                            ))}
                            {row.warnings.length > 0 && (
                              <small>{row.warnings.length} observaciones</small>
                            )}
                          </td>
                          {preview.includeFinancials && (
                            <td>
                              {money(row.values.freight, preview.currency)}
                            </td>
                          )}
                          <td>
                            <button
                              className="button ghost"
                              onClick={() => setDetail(row)}
                            >
                              Ver fila {row.rowNumber}
                            </button>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <EmptyState title="No hay filas con este filtro" />
            )}
            <div className="form-actions">
              <span className="muted small">
                Página {current} de {pages}
              </span>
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
          </Card>
          <Card
            title="3. Confirmar importación"
            subtitle="Solo se guardan las filas válidas seleccionadas, una vez revisadas."
          >
            {result ? (
              <div className="stack" role="status">
                <CheckCircle2 size={28} />
                <h3>{result.imported} registros históricos guardados</h3>
                <p>
                  El proceso conserva el origen y no confirma regreso, descanso
                  ni disponibilidad actual.
                </p>
                {result.createdResources && (
                  <p className="muted small">
                    Nuevos recursos: {result.createdResources.vehicles}{" "}
                    vehículos, {result.createdResources.drivers} conductores y{" "}
                    {result.createdResources.trailers} arrastres. Completa y
                    activa sus datos en Maestros antes de asignarlos.
                  </p>
                )}
              </div>
            ) : (
              <form className="stack" onSubmit={confirm}>
                <fieldset
                  disabled={dirty || Boolean(busy)}
                  className="finance-fieldset"
                >
                  <Field label="Motivo de la importación">
                    <textarea
                      required
                      minLength={5}
                      maxLength={1000}
                      value={motivo}
                      onChange={(event) => setMotivo(event.target.value)}
                      rows={3}
                    />
                  </Field>
                  <label className="finance-checkbox">
                    <input
                      type="checkbox"
                      required
                      checked={historical}
                      onChange={(event) => setHistorical(event.target.checked)}
                    />
                    <span>
                      Entiendo que estos datos son históricos y no confirman
                      posición, regreso, descanso ni disponibilidad.
                    </span>
                  </label>
                  <label className="finance-checkbox">
                    <input
                      type="checkbox"
                      required
                      checked={resources}
                      onChange={(event) => setResources(event.target.checked)}
                    />
                    <span>
                      Entiendo que los vehículos, conductores y arrastres nuevos
                      quedarán inactivos hasta completar y validar sus datos.
                    </span>
                  </label>
                </fieldset>
                <div className="form-actions">
                  <button
                    className="button primary"
                    disabled={
                      dirty ||
                      Boolean(busy) ||
                      !selected.length ||
                      !historical ||
                      !resources
                    }
                  >
                    <Upload size={17} />
                    {busy === "confirm"
                      ? "Importando…"
                      : `Importar ${selected.length} filas seleccionadas`}
                  </button>
                </div>
              </form>
            )}
          </Card>
        </>
      )}
      <Card
        title="Historial de importaciones"
        action={
          <button className="button ghost" onClick={() => void loadHistory()}>
            <RefreshCw size={16} />
            Actualizar historial
          </button>
        }
      >
        <ErrorMessage error={historyError} />
        {history.length ? (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Archivo / hoja</th>
                  <th>Fecha</th>
                  <th>Estado</th>
                  <th>Importadas</th>
                  <th>Detalle</th>
                </tr>
              </thead>
              <tbody>
                {history.map((batch) => (
                  <tr key={batch.id}>
                    <td>
                      {batch.fileName}
                      <small>{batch.sheetName}</small>
                    </td>
                    <td>{dateTime(batch.createdAt)}</td>
                    <td>
                      <span
                        className={`badge ${batch.status === "CONFIRMED" ? "verde" : "azul"}`}
                      >
                        {batch.status === "CONFIRMED"
                          ? "Confirmada"
                          : "Vista previa"}
                      </span>
                    </td>
                    <td>{batch.imported}</td>
                    <td>
                      <Link
                        className="button ghost"
                        to={`/importacion/${batch.id}`}
                      >
                        Ver lote
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          !historyError && (
            <EmptyState
              title="Todavía no hay importaciones"
              description="Las validaciones y confirmaciones quedarán registradas aquí."
            />
          )
        )}
      </Card>
      {detail && (
        <Modal
          title={`Origen · fila ${detail.rowNumber}`}
          onClose={() => setDetail(null)}
        >
          <div className="stack">
            {detail.issues.length > 0 && (
              <ErrorMessage error={detail.issues.join(" ")} />
            )}
            <ul>
              {detail.warnings.map((warning, index) => (
                <li key={index}>{warning}</li>
              ))}
            </ul>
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
    </div>
  );
}
