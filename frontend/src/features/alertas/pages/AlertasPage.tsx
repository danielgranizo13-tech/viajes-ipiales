import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, ArrowRight, Clock3, RefreshCw } from "lucide-react";
import { useApp } from "../../../app/context";
import {
  Card,
  EmptyState,
  ErrorMessage,
  PageHeader,
  Stat,
} from "../../../components/ui";
import { api } from "../../../lib/api/client";
import { dateTime } from "../../../lib/utils/format";
interface Alert {
  id: string;
  type:
    | "ATRASO"
    | "SIN_ACTUALIZACION"
    | "BLOQUEO"
    | "DOCUMENTO_VENCIDO"
    | "DOCUMENTO_POR_VENCER";
  severity: "alta" | "media";
  title: string;
  detail: string;
  entityType: "TRIP" | "DOCUMENT";
  entityId: string;
  at: string;
}
interface AlertsResponse {
  generatedAt: string;
  thresholds: { staleHours: number; documentDays: number };
  total: number;
  alerts: Alert[];
}
const labels: Record<Alert["type"], string> = {
  ATRASO: "Estimación vencida",
  SIN_ACTUALIZACION: "Sin actualización",
  BLOQUEO: "Bloqueo activo",
  DOCUMENTO_VENCIDO: "Documento vencido",
  DOCUMENTO_POR_VENCER: "Documento por vencer",
};
export default function AlertasPage() {
  const { can } = useApp();
  const [data, setData] = useState<AlertsResponse | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const [type, setType] = useState("");
  const [severity, setSeverity] = useState("");
  async function load() {
    setBusy(true);
    setError(null);
    try {
      setData(await api<AlertsResponse>("/alerts"));
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    void load();
  }, []);
  const visible =
    data?.alerts.filter(
      (alert) =>
        (!type || alert.type === type) &&
        (!severity || alert.severity === severity),
    ) || [];
  return (
    <div className="stack">
      <PageHeader
        eyebrow="Atención operativa"
        title="Alertas"
        description="Revisa bloqueos, retrasos, falta de novedades y documentos próximos a vencer."
        actions={
          <button
            className="button secondary"
            disabled={busy}
            onClick={() => void load()}
          >
            <RefreshCw size={17} />
            {busy ? "Actualizando…" : "Actualizar alertas"}
          </button>
        }
      />
      <ErrorMessage error={error} />
      {data && (
        <>
          <div className="stats-grid">
            <Stat
              label="Alertas activas"
              value={data.total}
              icon={<AlertTriangle size={20} />}
            />
            <Stat
              label="Prioridad alta"
              value={
                data.alerts.filter((alert) => alert.severity === "alta").length
              }
              color="red"
            />
            <Stat
              label="Prioridad media"
              value={
                data.alerts.filter((alert) => alert.severity === "media").length
              }
              icon={<Clock3 size={20} />}
              color="amber"
            />
          </div>
          <Card
            title="Alertas para revisar"
            subtitle={`Consulta generada: ${dateTime(data.generatedAt)}`}
          >
            <div className="filters">
              <select
                aria-label="Filtrar alertas por tipo"
                value={type}
                onChange={(event) => setType(event.target.value)}
              >
                <option value="">Todos los tipos</option>
                {Object.entries(labels).map(([value, label]) => (
                  <option value={value} key={value}>
                    {label}
                  </option>
                ))}
              </select>
              <select
                aria-label="Filtrar alertas por prioridad"
                value={severity}
                onChange={(event) => setSeverity(event.target.value)}
              >
                <option value="">Todas las prioridades</option>
                <option value="alta">Alta</option>
                <option value="media">Media</option>
              </select>
            </div>
            {visible.length ? (
              <div className="stack">
                {visible.map((alert) => (
                  <article className="panel" key={alert.id}>
                    <div className="panel-heading">
                      <div>
                        <span
                          className={`badge ${alert.severity === "alta" ? "rojo" : "amarillo"}`}
                        >
                          {alert.severity === "alta"
                            ? "Prioridad alta"
                            : "Prioridad media"}{" "}
                          · {labels[alert.type]}
                        </span>
                        <h3>{alert.title}</h3>
                      </div>
                      {alert.entityType === "TRIP" && can("viajes:leer") && (
                        <Link
                          className="button secondary"
                          to={`/seguimiento/${alert.entityId}`}
                        >
                          Revisar viaje
                          <ArrowRight size={16} />
                        </Link>
                      )}
                      {alert.entityType === "DOCUMENT" &&
                        can("documentos:leer") && (
                          <Link
                            className="button secondary"
                            to={`/documentos?id=${alert.entityId}`}
                          >
                            Revisar documento
                            <ArrowRight size={16} />
                          </Link>
                        )}
                    </div>
                    <p>{alert.detail}</p>
                    <p className="muted small">
                      Fecha de referencia: {dateTime(alert.at)}
                    </p>
                  </article>
                ))}
              </div>
            ) : (
              <EmptyState
                title="No hay alertas en esta consulta"
                description="Cambia los filtros o actualiza los registros para volver a consultar."
              />
            )}
            <p className="muted small">
              Umbrales de esta consulta: {data.thresholds.staleHours} horas sin
              actualización y {data.thresholds.documentDays} días para el
              vencimiento documental.
            </p>
          </Card>
        </>
      )}
      {busy && !data && <p role="status">Consultando alertas…</p>}
    </div>
  );
}
