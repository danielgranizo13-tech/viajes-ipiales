import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  ArrowRight,
  CalendarClock,
  Search,
  Truck,
  UserRound,
} from "lucide-react";
import { useApp } from "../../../app/context";
import {
  Card,
  EmptyState,
  Field,
  PageHeader,
  StageBadge,
  StatusBadge,
} from "../../../components/ui";
import { dateTime } from "../../../lib/utils/format";
import type { AvailabilityRow } from "../../../types";
import "./operaciones.css";

const colors: { value: AvailabilityRow["color"]; label: string }[] = [
  { value: "verde", label: "Disponibles" },
  { value: "amarillo", label: "Próximos a liberarse" },
  { value: "rojo", label: "No disponibles" },
  { value: "gris", label: "Por verificar" },
];

export default function DisponibilidadPage() {
  const { can, data, availability } = useApp();
  const [params] = useSearchParams();
  const [query, setQuery] = useState("");
  const [color, setColor] = useState(
    colors.some((c) => c.value === params.get("color"))
      ? params.get("color")!
      : "",
  );
  const [company, setCompany] = useState("");
  const [country, setCountry] = useState("");
  const [selectedId, setSelectedId] = useState("");
  const canOperate = can("viajes:crear");
  const companies = [...new Set(data.vehicles.map((v) => v.company))].sort();
  const visible = useMemo(
    () =>
      availability.filter((row) => {
        const trip = data.trips.find((t) => t.id === row.tripId);
        const driver = data.drivers.find((d) => d.id === trip?.driverId);
        const route = data.routes.find((r) => r.id === trip?.routeId);
        const text = [
          row.vehicle.plate,
          row.vehicle.company,
          driver?.name,
          trip?.code,
          route?.name,
        ]
          .join(" ")
          .toLocaleLowerCase();
        return (
          (!color || row.color === color) &&
          (!company || row.vehicle.company === company) &&
          (!country || route?.country === country) &&
          text.includes(query.trim().toLocaleLowerCase())
        );
      }),
    [availability, data, color, company, country, query],
  );
  const selected = visible.find((row) => row.vehicle.id === selectedId);
  const trip = data.trips.find((t) => t.id === selected?.tripId);
  const driver = data.drivers.find((d) => d.id === trip?.driverId);
  const route = data.routes.find((r) => r.id === trip?.routeId);
  return (
    <div className="stack ops-page">
      <PageHeader
        title="Semáforo de vehículos"
        description="Consulta la disponibilidad actual por placa. Selecciona un estado para filtrar la lista."
      />
      <div
        className="signal-filters"
        role="group"
        aria-label="Estado del vehículo"
      >
        <button
          type="button"
          aria-pressed={!color}
          onClick={() => setColor("")}
        >
          Todos <strong>{availability.length}</strong>
        </button>
        {colors.map((c) => (
          <button
            key={c.value}
            type="button"
            aria-pressed={color === c.value}
            onClick={() => setColor(color === c.value ? "" : c.value)}
          >
            <span className={"status-dot " + c.value} />
            {c.label}{" "}
            <strong>
              {availability.filter((r) => r.color === c.value).length}
            </strong>
          </button>
        ))}
      </div>
      <Card>
        <div className="ops-filter-grid signal-toolbar">
          <Field label="Búsqueda">
            <div className="ops-search">
              <Search size={18} />
              <input
                type="search"
                placeholder="Placa, conductor o viaje"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
          </Field>
          <details className="signal-options">
            <summary>Filtrar por empresa o país</summary>
            <Field label="Empresa transportista">
              <select
                value={company}
                onChange={(e) => setCompany(e.target.value)}
              >
                <option value="">Todas las empresas</option>
                {companies.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </Field>
            <Field label="País de la ruta">
              <select
                value={country}
                onChange={(e) => setCountry(e.target.value)}
              >
                <option value="">Todas las rutas</option>
                <option>Colombia</option>
                <option>Perú</option>
              </select>
            </Field>
          </details>
        </div>
      </Card>
      <div className={selected ? "ops-monitor-grid" : "stack"}>
        <Card
          title="Unidades de transporte"
          subtitle={`${visible.length} de ${availability.length} vehículos`}
        >
          {!visible.length ? (
            <EmptyState
              title="No se encontraron vehículos"
              description="Prueba con otra placa o cambia los filtros."
              action={
                <button
                  className="button secondary"
                  onClick={() => {
                    setQuery("");
                    setCompany("");
                    setCountry("");
                    setColor("");
                  }}
                >
                  Limpiar filtros
                </button>
              }
            />
          ) : (
            <div className="table-wrap">
              <table className="data-table ops-fleet-table">
                <thead>
                  <tr>
                    <th scope="col">Vehículo / empresa</th>
                    <th scope="col">Conductor / ruta</th>
                    <th scope="col">Disponibilidad</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((row) => {
                    const rowTrip = data.trips.find((t) => t.id === row.tripId);
                    const rowRoute = data.routes.find(
                      (r) => r.id === rowTrip?.routeId,
                    );
                    const rowDriver = data.drivers.find(
                      (d) => d.id === rowTrip?.driverId,
                    );
                    return (
                      <tr
                        key={row.vehicle.id}
                        className={
                          selected?.vehicle.id === row.vehicle.id
                            ? "ops-selected-row"
                            : ""
                        }
                      >
                        <td>
                          <button
                            type="button"
                            className="ops-text-button mono"
                            onClick={() =>
                              setSelectedId(
                                selectedId === row.vehicle.id
                                  ? ""
                                  : row.vehicle.id,
                              )
                            }
                            aria-pressed={
                              selected?.vehicle.id === row.vehicle.id
                            }
                            aria-label={`Ver detalle de ${row.vehicle.plate}`}
                          >
                            {row.vehicle.plate}
                            <ArrowRight size={14} />
                          </button>
                          <span className="ops-cell-note">
                            {row.vehicle.company}
                          </span>
                        </td>
                        <td>
                          <span>
                            {rowTrip?.stage !== "DISPONIBLE" && rowDriver
                              ? rowDriver.name
                              : "Sin asignación activa"}
                          </span>
                          <span className="ops-cell-note">
                            {rowTrip?.stage !== "DISPONIBLE" && rowRoute
                              ? rowRoute.name
                              : row.color === "verde"
                                ? "Listo para planificar"
                                : "Sin ruta activa"}
                          </span>
                        </td>
                        <td>
                          <StatusBadge value={row} />
                          <span className="ops-cell-note">
                            {row.color === "verde"
                              ? "Confirmado"
                              : row.estimatedAvailableAt
                                ? dateTime(row.estimatedAvailableAt)
                                : "Fecha pendiente"}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
        {selected && (
          <Card
            title={selected.vehicle.plate}
            subtitle="Detalle de la unidad"
            className="ops-detail-card"
            action={<Truck size={23} />}
          >
            <div className={`ops-status-box ${selected.color}`}>
              <StatusBadge value={selected} />
              <p>{selected.reason}</p>
              {selected.color !== "verde" && (
                <div className="ops-estimate">
                  <span className="small">Liberación estimada</span>
                  <strong>{dateTime(selected.estimatedAvailableAt)}</strong>
                </div>
              )}
            </div>
            <dl className="ops-definition">
              <div>
                <dt>Empresa</dt>
                <dd>{selected.vehicle.company}</dd>
              </div>
              <div>
                <dt>
                  {trip?.stage === "DISPONIBLE"
                    ? "Última ruta"
                    : "Ruta asignada"}
                </dt>
                <dd>{route?.name || "Sin viaje asignado"}</dd>
              </div>
            </dl>
            {trip && (
              <div className="ops-soft-box stack">
                <div className="ops-inline">
                  <CalendarClock size={18} />
                  <strong className="mono">{trip.code}</strong>
                </div>
                <StageBadge stage={trip.stage} />
                <span className="small muted">
                  {trip.stage === "DISPONIBLE" ? "Viaje finalizado" : "Salida"}{" "}
                  · {dateTime(trip.departureAt)}
                </span>
                {driver && (
                  <div className="ops-inline">
                    <UserRound size={17} />
                    <span>{driver.name}</span>
                  </div>
                )}
                <Link
                  className="button secondary"
                  to={`/seguimiento/${trip.id}`}
                >
                  Ver seguimiento
                  <ArrowRight size={16} />
                </Link>
              </div>
            )}
            <p className="small muted ops-footnote">
              El verde requiere disponibilidad confirmada. La fecha estimada
              puede cambiar por novedades del viaje.
            </p>
          </Card>
        )}
      </div>
    </div>
  );
}
