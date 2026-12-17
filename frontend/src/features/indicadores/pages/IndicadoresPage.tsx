import { useEffect, useState } from "react";
import { AlertTriangle, CalendarClock, CheckCircle2, RefreshCw, Route as RouteIcon } from "lucide-react";
import { useApp } from "../../../app/context";
import { Card, EmptyState, ErrorMessage, Field, PageHeader, Stat } from "../../../components/ui";
import { api } from "../../../lib/api/client";
import { dateTime } from "../../../lib/utils/format";
import type { OperationsMetrics } from "../../../types/next";
import "../../next/next.css";

export default function IndicadoresPage() {
  const { can } = useApp();
  const operational = can("dashboard:operativo");
  const executive = can("dashboard:ejecutivo");
  const [mode, setMode] = useState<"operativo" | "ejecutivo">(operational ? "operativo" : "ejecutivo");
  const [metrics, setMetrics] = useState<OperationsMetrics | null>(null);
  const [country, setCountry] = useState("");
  const [version, setVersion] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  useEffect(() => {
    let active = true;
    setLoading(true);
    api<OperationsMetrics>(mode === "operativo" ? "/reports/operations" : "/reports/operations-summary")
      .then((value) => { if (active) { setMetrics(value); setError(null); } })
      .catch((e) => { if (active) { setMetrics(null); setError(e); } })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [mode, version]);
  const rows = metrics?.byRoute.filter((row) => !country || row.country === country) || [];
  return <div className="stack next-page">
    <PageHeader eyebrow="CONTROL DE OPERACIÓN" title={mode === "ejecutivo" ? "Indicadores de gerencia" : "Indicadores operativos"} description="Ciclos reales calculados con eventos registrados y seguimiento de viajes activos por ruta." actions={<button className="button secondary" disabled={loading} onClick={() => setVersion((value) => value + 1)}><RefreshCw size={16}/> Actualizar</button>} />
    <ErrorMessage error={error} />
    {operational && executive && <div className="next-switch" role="group" aria-label="Vista de indicadores"><button className={mode === "operativo" ? "active" : ""} onClick={() => setMode("operativo")}>Operación</button><button className={mode === "ejecutivo" ? "active" : ""} onClick={() => setMode("ejecutivo")}>Gerencia</button></div>}
    {loading && !metrics && <p role="status">Cargando indicadores…</p>}
    {metrics && <>
      <div className="next-kpi-grid"><Stat label="Viajes operativos" value={metrics.totals.trips} detail="Excluye históricos y cancelados" icon={<RouteIcon size={19}/>} /><Stat label="En curso" value={metrics.totals.active} icon={<CalendarClock size={19}/>} /><Stat label="Ciclos con eventos completos" value={metrics.totals.completedWithEvents} detail="Base para promedios reales" color="green" icon={<CheckCircle2 size={19}/>} /><Stat label="Atrasados" value={metrics.totals.overdue} detail={`${metrics.totals.withoutUpdate24h} sin actualización en 24 h`} color="red" icon={<AlertTriangle size={19}/>} /></div>
      <Card title="Desempeño por ruta" subtitle={`Actualizado ${dateTime(metrics.generatedAt)}`}><div className="next-toolbar"><Field label="País"><select value={country} onChange={(e) => setCountry(e.target.value)}><option value="">Todos</option><option value="Colombia">Colombia</option><option value="Perú">Perú</option></select></Field><span className="next-toolbar-note">{rows.length} ruta(s)</span></div>{rows.length ? <><div className="table-wrap next-desktop-table"><table className="data-table next-table"><thead><tr><th>Ruta</th><th>Viajes</th><th>Activos</th><th>Ciclo planificado</th><th>Promedio real</th><th>Atrasados</th><th>Sin actualización 24 h</th></tr></thead><tbody>{rows.map((row) => <tr key={`${row.country}-${row.routeName}`}><td><strong>{row.routeName}</strong><small>{row.country}</small></td><td>{row.totalTrips}</td><td>{row.activeTrips}</td><td>{row.plannedCycleDays} días</td><td>{row.averageActualDays === null ? <span className="muted">Sin ciclos confirmados</span> : <><strong>{row.averageActualDays} días</strong><small>{row.completedWithEvents} ciclos medidos</small></>}</td><td><span className={`badge ${row.overdueTrips ? "rojo" : "verde"}`}>{row.overdueTrips}</span></td><td>{row.withoutUpdate24h}</td></tr>)}</tbody></table></div><div className="next-mobile-cards">{rows.map((row) => <article className="next-mobile-card" key={`${row.country}-${row.routeName}`}><div className="next-mobile-card-head"><strong>{row.routeName}</strong><span className="badge azul">{row.country}</span></div><dl><div><dt>Viajes</dt><dd>{row.totalTrips}</dd></div><div><dt>Activos</dt><dd>{row.activeTrips}</dd></div><div><dt>Ciclo planificado</dt><dd>{row.plannedCycleDays} días</dd></div><div><dt>Promedio real</dt><dd>{row.averageActualDays === null ? "Sin ciclos confirmados" : `${row.averageActualDays} días (${row.completedWithEvents} ciclos)`}</dd></div><div><dt>Atrasados</dt><dd>{row.overdueTrips}</dd></div><div><dt>Sin actualización 24 h</dt><dd>{row.withoutUpdate24h}</dd></div></dl></article>)}</div></> : <EmptyState title="No hay rutas con este filtro" />}</Card>
      <div className="next-two-column"><Card title="Cómo se mide el ciclo"><p>El promedio empieza en un evento de carga o salida a ruta y termina cuando se registra el evento de disponibilidad. Si falta alguno, el viaje no entra en el promedio.</p><p className="next-note">{metrics.basis}</p></Card><Card title="Lectura de los avisos"><ul className="next-issue-list"><li>Un viaje atrasado superó su fecha estimada sin estar disponible.</li><li>Sin actualización significa que no se registró un evento en las últimas 24 horas.</li><li>La vista de Gerencia muestra agregados y no contiene placas, conductores ni datos personales.</li></ul></Card></div>
    </>}
  </div>;
}
