import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Search } from "lucide-react";
import { useApp } from "../../../app/context";
import {
  Card,
  EmptyState,
  Field,
  PageHeader,
  StageBadge,
} from "../../../components/ui";
import { dateTime, stageLabels, stageList } from "../../../lib/utils/format";
import "../../disponibilidad/pages/operaciones.css";

export default function ViajesPage() {
  const { data } = useApp();
  const [query, setQuery] = useState("");
  const [stage, setStage] = useState("");
  const [routeFilter, setRouteFilter] = useState("");
  const [page, setPage] = useState(1);

  const filtered = useMemo(
    () =>
      data.trips
        .filter((t) => {
          const vehicle = data.vehicles.find((v) => v.id === t.vehicleId);
          const driver = data.drivers.find((d) => d.id === t.driverId);
          const route = data.routes.find((r) => r.id === t.routeId);
          return (
            (!stage || t.stage === stage) &&
            (!routeFilter || t.routeId === routeFilter) &&
            [
              t.code,
              t.client,
              t.cargo,
              vehicle?.plate,
              driver?.name,
              route?.name,
              t.declaredRoute,
            ]
              .join(" ")
              .toLocaleLowerCase()
              .includes(query.trim().toLocaleLowerCase())
          );
        })
        .sort((a, b) => Date.parse(b.departureAt) - Date.parse(a.departureAt)),
    [data, query, stage, routeFilter],
  );
  const pages = Math.max(1, Math.ceil(filtered.length / 8));
  const currentPage = Math.min(page, pages);
  const visible = filtered.slice((currentPage - 1) * 8, currentPage * 8);
  return (
    <div className="stack ops-page">
      <PageHeader
        eyebrow="PLANIFICACIÓN DE OPERACIONES"
        title="Viajes"
        description="Consulta los viajes registrados, sus rutas y estados."
      />
      <Card>
        <div className="ops-filter-grid ops-three-filters">
          <Field label="Buscar viaje">
            <div className="ops-search">
              <Search size={18} />
              <input
                type="search"
                placeholder="Código, placa, cliente o conductor"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(1);
                }}
              />
            </div>
          </Field>
          <Field label="Estado del viaje">
            <select
              value={stage}
              onChange={(e) => {
                setStage(e.target.value);
                setPage(1);
              }}
            >
              <option value="">Todos los estados</option>
              {[...stageList, "CANCELADO" as const, "HISTORICO" as const].map(
                (s) => (
                  <option value={s} key={s}>
                    {stageLabels[s]}
                  </option>
                ),
              )}
            </select>
          </Field>
          <Field label="Ruta">
            <select
              value={routeFilter}
              onChange={(e) => {
                setRouteFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">Todas las rutas</option>
              {data.routes.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </Field>
        </div>
      </Card>
      <Card
        title="Programación de viajes"
        subtitle={`${filtered.length} registros ${stage || routeFilter || query ? "con los filtros seleccionados" : "en el sistema"}`}
      >
        {!filtered.length ? (
          <EmptyState
            title="No hay viajes para mostrar"
            description={
              data.trips.length
                ? "Ajusta los filtros para encontrar otros viajes."
                : "Crea el primer viaje con los vehículos y rutas registrados."
            }
          />
        ) : (
          <>
            <div className="table-wrap">
              <table className="data-table ops-trips-table">
                <thead>
                  <tr>
                    <th scope="col">Viaje / cliente</th>
                    <th scope="col">Ruta</th>
                    <th scope="col">Vehículo / conductor</th>
                    <th scope="col">Salida</th>
                    <th scope="col">Estado</th>
                    <th scope="col">
                      <span className="ops-sr-only">Acciones</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((t) => {
                    const vehicle = data.vehicles.find(
                      (v) => v.id === t.vehicleId,
                    );
                    const driver = data.drivers.find(
                      (d) => d.id === t.driverId,
                    );
                    const route = data.routes.find((r) => r.id === t.routeId);
                    return (
                      <tr key={t.id}>
                        <td>
                          <Link
                            className="ops-text-button mono"
                            to={`/seguimiento/${t.id}`}
                          >
                            {t.code}
                          </Link>
                          <span className="ops-cell-note">{t.client}</span>
                        </td>
                        <td>
                          {t.declaredRoute ||
                            route?.name ||
                            "Ruta no encontrada"}
                          <span className="ops-cell-note">
                            {route?.country}
                          </span>
                        </td>
                        <td>
                          <strong className="mono">
                            {vehicle?.plate || "Sin vehículo"}
                          </strong>
                          <span className="ops-cell-note">
                            {driver?.name || "Sin conductor"}
                          </span>
                        </td>
                        <td className="small">{dateTime(t.departureAt)}</td>
                        <td>
                          <StageBadge stage={t.stage} />
                          {t.blocked && (
                            <span className="ops-cell-note ops-danger-text">
                              Bloqueo activo
                            </span>
                          )}
                        </td>
                        <td>
                          <Link
                            className="icon-button"
                            to={`/seguimiento/${t.id}`}
                            aria-label={`Ver viaje ${t.code}`}
                          >
                            <ArrowRight size={18} />
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="ops-pagination">
              <span className="muted small">
                Mostrando {(currentPage - 1) * 8 + 1} a{" "}
                {Math.min(currentPage * 8, filtered.length)} de{" "}
                {filtered.length}
              </span>
              <div className="ops-inline">
                <button
                  className="button secondary"
                  disabled={currentPage === 1}
                  onClick={() => setPage(currentPage - 1)}
                >
                  Anterior
                </button>
                <span className="small">
                  {currentPage} / {pages}
                </span>
                <button
                  className="button secondary"
                  disabled={currentPage === pages}
                  onClick={() => setPage(currentPage + 1)}
                >
                  Siguiente
                </button>
              </div>
            </div>
          </>
        )}
      </Card>
    </div>
  );
}
