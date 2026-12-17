import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { useApp } from "../../../app/context";
import { Card, EmptyState, PageHeader } from "../../../components/ui";
import { dateOnly, dateTime, isActiveTrip } from "../../../lib/utils/format";
import type { AvailabilityRow, Trip } from "../../../types";

function statusFor(row: AvailabilityRow, trip?: Trip) {
  if (trip?.stage === "PROGRAMADO")
    return { label: "Por salir", color: "amarillo" } as const;
  if (trip && isActiveTrip(trip.stage))
    return { label: "En viaje", color: "rojo" } as const;
  if (row.color === "verde")
    return { label: "Disponible", color: "verde" } as const;
  if (row.color === "amarillo")
    return { label: "Disponible pronto", color: "amarillo" } as const;
  return { label: "Por validar", color: "gris" } as const;
}

export default function InicioPage() {
  const { user, data, availability } = useApp();
  const rows = [...availability].sort((a, b) => {
    const order = { rojo: 0, amarillo: 1, verde: 2, gris: 3 } as const;
    const aStatus = statusFor(
      a,
      data.trips.find((trip) => trip.id === a.tripId),
    );
    const bStatus = statusFor(
      b,
      data.trips.find((trip) => trip.id === b.tripId),
    );
    return order[aStatus.color] - order[bStatus.color];
  });
  const counts = rows.reduce<Record<string, number>>((result, row) => {
    const status = statusFor(
      row,
      data.trips.find((trip) => trip.id === row.tripId),
    );
    result[status.label] = (result[status.label] || 0) + 1;
    return result;
  }, {});

  return (
    <div className="stack">
      <PageHeader
        eyebrow="INICIO"
        title={`Hola, ${user.name.split(" ")[0]}`}
        description="Aquí puedes ver quién está en viaje, quién está por salir y qué vehículos están disponibles."
      />
      <Card
        title="Semáforo de disponibilidad"
        subtitle={`${dateOnly(new Date().toISOString())} · estado de la flota registrada`}
      >
        <div
          className="semaphore-summary"
          aria-label="Resumen de disponibilidad"
        >
          {[
            ["En viaje", "rojo"],
            ["Por salir", "amarillo"],
            ["Disponible", "verde"],
            ["Por validar", "gris"],
          ].map(([label, color]) => (
            <span key={label} className="semaphore-pill">
              <i className={`status-dot ${color}`} />
              {label}: <strong>{counts[label] || 0}</strong>
            </span>
          ))}
        </div>
        {rows.length ? (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Vehículo</th>
                  <th>Conductor</th>
                  <th>Estado</th>
                  <th>Viaje / ruta</th>
                  <th>Disponibilidad</th>
                  <th>
                    <span className="sr-only">Detalle</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const trip = data.trips.find(
                    (item) => item.id === row.tripId,
                  );
                  const driver =
                    data.drivers.find(
                      (item) => item.id === row.vehicle.ownerDriverId,
                    ) ||
                    data.drivers.find((item) => item.id === trip?.driverId);
                  const route = data.routes.find(
                    (item) => item.id === trip?.routeId,
                  );
                  const status = statusFor(row, trip);
                  return (
                    <tr key={row.vehicle.id}>
                      <td>
                        <strong className="mono">{row.vehicle.plate}</strong>
                        <small>{row.vehicle.company}</small>
                      </td>
                      <td>{driver?.name || "Sin pareja fija"}</td>
                      <td>
                        <span className={`badge ${status.color}`}>
                          <i className={`status-dot ${status.color}`} />
                          {status.label}
                        </span>
                      </td>
                      <td>
                        {trip ? (
                          <>
                            <strong className="mono">{trip.code}</strong>
                            <small>
                              {trip.declaredRoute || route?.name || trip.cargo}
                            </small>
                          </>
                        ) : (
                          "Sin viaje asignado"
                        )}
                      </td>
                      <td>
                        {row.estimatedAvailableAt ? (
                          <>
                            <strong>
                              {dateTime(row.estimatedAvailableAt)}
                            </strong>
                            <small>{row.reason}</small>
                          </>
                        ) : (
                          row.reason
                        )}
                      </td>
                      <td>
                        {trip ? (
                          <Link
                            className="icon-button"
                            to={`/seguimiento/${trip.id}`}
                            aria-label={`Ver viaje ${trip.code}`}
                          >
                            <ArrowRight size={17} />
                          </Link>
                        ) : (
                          "—"
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            title="No hay vehículos registrados"
            description="Registra una placa para verla en este semáforo."
          />
        )}
      </Card>
      <p className="muted small">
        La disponibilidad estimada no libera una unidad por sí sola. La salida y
        el retorno deben confirmarse en el viaje.
      </p>
    </div>
  );
}
