import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  BarChart3,
  CheckCircle2,
  Download,
  FileText,
  ReceiptText,
  Wallet,
} from "lucide-react";
import { RouteExcelButton } from "../components/RouteExcelButton";
import { useApp } from "../../../app/context";
import {
  Card,
  EmptyState,
  ErrorMessage,
  Field,
  PageHeader,
  StageBadge,
  Stat,
} from "../../../components/ui";
import CurrencyTotals from "../../../components/ui/CurrencyTotals";
import { api, downloadAuthorized, exportExcel } from "../../../lib/api/client";
import {
  dateOnly,
  money,
  stageLabels,
  stageList,
} from "../../../lib/utils/format";
import type {
  AccountingTrip,
  ReportOptions,
  ReportSummary,
} from "../../../types";
import "../../contabilidad/styles/finance.css";

type Filters = {
  from: string;
  to: string;
  route: string;
  company: string;
  currency: string;
  status: string;
};
const blankFilters: Filters = {
  from: "",
  to: "",
  route: "",
  company: "",
  currency: "",
  status: "todos",
};
interface ReportResponse {
  summary: ReportSummary;
  records: AccountingTrip[];
  options: ReportOptions;
}
function queryFor(filters: Filters) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters))
    if (value && !(key === "status" && value === "todos"))
      params.set(key, value);
  return params.size ? `?${params}` : "";
}

export default function ReportesPage() {
  const { can, reportSummary, reportRecords, reportOptions, notify } = useApp();
  const detailed = can("reportes:leer");
  const [filters, setFilters] = useState<Filters>(blankFilters);
  const [appliedQuery, setAppliedQuery] = useState("");
  const [result, setResult] = useState<ReportResponse | null>(() =>
    reportSummary
      ? {
          summary: reportSummary,
          records: reportRecords,
          options: reportOptions,
        }
      : null,
  );
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState<"excel" | "pdf" | null>(null);
  const [error, setError] = useState<unknown>(null);
  const request = useRef(0);
  useEffect(
    () => () => {
      request.current++;
    },
    [],
  );
  useEffect(() => {
    if (!appliedQuery && reportSummary)
      setResult({
        summary: reportSummary,
        records: reportRecords,
        options: reportOptions,
      });
  }, [reportSummary, reportRecords, reportOptions]);
  const dirty = queryFor(filters) !== appliedQuery;
  const summary = detailed ? result?.summary : reportSummary;
  const records = detailed ? result?.records || [] : [];
  const options = result?.options || reportOptions;
  const invalidPeriod = Boolean(
    filters.from && filters.to && filters.from > filters.to,
  );
  async function apply(event?: FormEvent, next: Filters = filters) {
    event?.preventDefault();
    if (!can("reportes:leer") || loading) return;
    if (next.from && next.to && next.from > next.to) {
      setError(
        new Error("La fecha inicial no puede ser posterior a la final."),
      );
      return;
    }
    const id = ++request.current;
    const query = queryFor(next);
    setLoading(true);
    setError(null);
    try {
      const response = await api<ReportResponse>(`/reports${query}`);
      if (id === request.current) {
        setResult(response);
        setAppliedQuery(query);
      }
    } catch (err) {
      if (id === request.current) setError(err);
    } finally {
      if (id === request.current) setLoading(false);
    }
  }
  async function download(format: "excel" | "pdf") {
    if (!can("reportes:exportar") || dirty || loading) return;
    setExporting(format);
    setError(null);
    try {
      if (format === "excel") await exportExcel(appliedQuery);
      else
        await downloadAuthorized(
          `/reports/pdf${appliedQuery}`,
          "transporteops-seleccion.pdf",
        );
      notify(`${format === "excel" ? "Excel" : "PDF"} de la selección descargado.`);
    } catch (err) {
      setError(err);
    } finally {
      setExporting(null);
    }
  }
  const update = (key: keyof Filters, value: string) =>
    setFilters((previous) => ({ ...previous, [key]: value }));
  return (
    <div className="stack finance-page">
      <PageHeader
        eyebrow="Análisis y resultados"
        title="Reportes e indicadores"
        description={
          detailed
            ? "Consulta la selección validada por el servidor y descarga exactamente esos filtros."
            : "Consolidado de gestión sin datos personales ni detalle operativo."
        }
        actions={
          <>
            <RouteExcelButton onError={setError} />
            {can("reportes:exportar") && (<>
              <button
                className="button secondary"
                disabled={Boolean(exporting) || loading || dirty}
                onClick={() => void download("excel")}
              >
                <Download size={17} />
                {exporting === "excel"
                  ? "Exportando…"
                  : "Exportar selección · Excel"}
              </button>
              <button
                className="button primary"
                disabled={Boolean(exporting) || loading || dirty}
                onClick={() => void download("pdf")}
              >
                <FileText size={17} />
                {exporting === "pdf"
                  ? "Generando…"
                  : "Descargar selección · PDF"}
              </button>
            </>)}
          </>
        }
      />
      <ErrorMessage error={error} />
      {detailed && (
        <Card
          title="Filtros del reporte"
          subtitle="El período corresponde a la salida registrada, en hora de Ecuador."
        >
          <form className="stack" onSubmit={(event) => void apply(event)}>
            <div className="report-filters">
              <Field label="Desde">
                <input
                  type="date"
                  value={filters.from}
                  max={filters.to || undefined}
                  onChange={(event) => update("from", event.target.value)}
                />
              </Field>
              <Field label="Hasta">
                <input
                  type="date"
                  value={filters.to}
                  min={filters.from || undefined}
                  onChange={(event) => update("to", event.target.value)}
                />
              </Field>
              <Field label="Ruta">
                <select
                  value={filters.route}
                  onChange={(event) => update("route", event.target.value)}
                >
                  <option value="">Todas las rutas</option>
                  {options.routes.map((name) => (
                    <option value={name} key={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Empresa">
                <select
                  value={filters.company}
                  onChange={(event) => update("company", event.target.value)}
                >
                  <option value="">Todas las empresas</option>
                  {options.companies.map((name) => (
                    <option value={name} key={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Moneda">
                <select
                  value={filters.currency}
                  onChange={(event) => update("currency", event.target.value)}
                >
                  <option value="">Todas las monedas</option>
                  <option value="USD">USD</option>
                  <option value="PEN">PEN</option>
                  <option value="COP">COP</option>
                </select>
              </Field>
              <Field label="Estado contable">
                <select
                  value={filters.status}
                  onChange={(event) => update("status", event.target.value)}
                >
                  <option value="todos">Todos</option>
                  <option value="abiertos">Abiertos</option>
                  <option value="cerrados">Cerrados</option>
                  <option value="por-cobrar">Por cobrar</option>
                </select>
              </Field>
            </div>
            {invalidPeriod && (
              <ErrorMessage error="La fecha inicial no puede ser posterior a la final." />
            )}
            <div className="form-actions">
              {dirty && (
                <span className="badge amarillo">
                  Filtros pendientes de aplicar
                </span>
              )}
              <button
                type="button"
                className="button secondary"
                disabled={loading}
                onClick={() => {
                  setFilters(blankFilters);
                  void apply(undefined, blankFilters);
                }}
              >
                Limpiar y consultar
              </button>
              <button
                type="submit"
                className="button primary"
                disabled={loading || invalidPeriod}
              >
                {loading ? "Consultando…" : "Aplicar filtros"}
              </button>
            </div>
          </form>
        </Card>
      )}
      {summary ? (
        <>
          <div className="stats-grid">
            <Stat
              label={detailed ? "Viajes en la selección" : "Viajes registrados"}
              value={summary.totalTrips}
              icon={<BarChart3 size={19} />}
            />
            <Stat
              label="Viajes finalizados"
              value={summary.completedTrips}
              detail={`${summary.activeTrips} activos · ${summary.cancelledTrips} cancelados`}
              icon={<CheckCircle2 size={19} />}
            />
            <Stat
              label="Fletes registrados"
              value={money(summary.freight, summary.currency)}
              detail="Cancelados excluidos de totales"
              icon={<ReceiptText size={19} />}
            />
            <Stat
              label="Margen registrado"
              value={money(summary.margin, summary.currency)}
              detail={
                typeof summary.freight === "number" &&
                summary.freight > 0 &&
                typeof summary.margin === "number"
                  ? `${((summary.margin / summary.freight) * 100).toFixed(1)} % de los fletes`
                  : "Importes separados por moneda"
              }
              icon={<Wallet size={19} />}
            />
          </div>
          <CurrencyTotals totals={summary.totalsByCurrency} />
          <div className={detailed ? "split-grid" : ""}>
            {detailed && (
              <Card
                title="Distribución de registros"
                subtitle="Estado de los registros devueltos por la consulta."
              >
                {records.length ? (
                  <div className="report-stages">
                    {[
                      ...stageList,
                      "CANCELADO" as const,
                      "HISTORICO" as const,
                    ].map((stage) => {
                      const count = records.filter(
                        (trip) => trip.stage === stage,
                      ).length;
                      return (
                        <div key={stage}>
                          <div className="report-stage-line">
                            <span>{stageLabels[stage]}</span>
                            <strong>{count}</strong>
                          </div>
                          <div className="report-bar-track" aria-hidden="true">
                            <span
                              style={{
                                width: `${(count / records.length) * 100}%`,
                              }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <EmptyState title="Sin registros en esta selección" />
                )}
              </Card>
            )}
            <Card
              title="Fletes y margen por ruta"
              subtitle="Totales del servidor por ruta y moneda."
            >
              {summary.byRoute.length ? (
                summary.byRoute.map((row) => (
                  <div
                    className="report-route"
                    key={`${row.name}-${row.country}-${row.currency}`}
                  >
                    <div className="report-route-heading">
                      <strong>
                        {row.name} · {row.country} · {row.currency}
                      </strong>
                      <span
                        className={`badge ${row.margin !== null && row.margin < 0 ? "rojo" : "azul"}`}
                      >
                        Margen:{" "}
                        {row.margin === null
                          ? "Sin importes"
                          : money(row.margin, row.currency)}
                      </span>
                    </div>
                    <p>
                      {row.trips} {row.trips === 1 ? "viaje" : "viajes"} ·
                      Fletes:{" "}
                      <strong>
                        {row.freight === null
                          ? "Sin importes"
                          : money(row.freight, row.currency)}
                      </strong>{" "}
                      · Costos:{" "}
                      <strong>
                        {row.costs === null
                          ? "Sin importes"
                          : money(row.costs, row.currency)}
                      </strong>
                    </p>
                  </div>
                ))
              ) : (
                <EmptyState title="No hay rutas con registros" />
              )}
            </Card>
          </div>
          {detailed && (
            <Card
              title="Registro financiero de viajes"
              subtitle="Datos contables, sin información de flota ni teléfonos."
            >
              {records.length ? (
                <div className="table-wrap report-table">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Viaje / salida</th>
                        <th>Cliente / empresa</th>
                        <th>Ruta</th>
                        <th>Tipo / estado</th>
                        <th>Flete</th>
                        <th>Costos</th>
                        <th>Margen</th>
                        <th>Contabilidad</th>
                      </tr>
                    </thead>
                    <tbody>
                      {records.map((trip) => {
                        const a = trip.accounting;
                        return (
                          <tr key={trip.id}>
                            <td>
                              <strong className="mono">{trip.code}</strong>
                              <span className="report-cell-secondary">
                                {dateOnly(trip.departureAt)}
                              </span>
                            </td>
                            <td>
                              {trip.client}
                              {trip.companyName && (
                                <span className="report-cell-secondary">
                                  {trip.companyName}
                                </span>
                              )}
                            </td>
                            <td>{trip.routeName}</td>
                            <td>
                              <StageBadge stage={trip.stage} />
                            </td>
                            <td className="mono">
                              {money(a.freight, a.currency)}
                            </td>
                            <td className="mono">
                              {money(a.cost + a.fuel, a.currency)}
                            </td>
                            <td className="mono">
                              {money(a.freight - a.cost - a.fuel, a.currency)}
                            </td>
                            <td>
                              <span
                                className={`badge ${a.closed ? "verde" : "amarillo"}`}
                              >
                                {a.closed ? "Cerrada" : "Abierta"}
                              </span>
                              <span className="report-cell-secondary">
                                {a.paid ? "Cobro completo" : "Cobro pendiente"}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <EmptyState title="No hay registros con estos filtros" />
              )}
              <p className="report-result-count">
                {records.length} registros en pantalla. Las descargas aplican la
                misma selección de filtros validada.
              </p>
            </Card>
          )}
        </>
      ) : (
        <Card>
          <EmptyState
            title="No hay un resumen disponible"
            description="Vuelve a consultar los indicadores."
          />
        </Card>
      )}
    </div>
  );
}
