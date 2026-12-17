import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CalendarClock,
  Check,
  CheckCircle2,
  Circle,
  ClipboardList,
  Clock3,
  Package,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Truck,
  UserRound,
} from "lucide-react";
import { useApp } from "../../../app/context";
import {
  Card,
  EmptyState,
  ErrorMessage,
  Field,
  Modal,
  PageHeader,
  StageBadge,
  StatusBadge,
} from "../../../components/ui";
import {
  dateTime,
  fromLocalInput,
  stageLabels,
  stageList,
  isActiveTrip,
  toLocalInput,
} from "../../../lib/utils/format";
import type { Stage } from "../../../types";
import TripManagement from "../components/TripManagement";
import "../../disponibilidad/pages/operaciones.css";

type Action = { tripId: string } & (
  | { type: "event"; stage: Stage }
  | { type: "incident"; blocked: boolean }
  | { type: "estimate" }
);

export default function SeguimientoPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { can, data, availability, mutate, refresh, notify } = useApp();
  const [query, setQuery] = useState("");
  const [scope, setScope] = useState("activos");
  const [action, setAction] = useState<Action | null>(null);
  const [note, setNote] = useState("");
  const [estimate, setEstimate] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [pageError, setPageError] = useState<unknown>(null);
  useEffect(() => {
    setAction(null);
    setNote("");
    setConfirmed(false);
    setError(null);
    setPageError(null);
  }, [id]);
  const canOperate =
    can("viajes:eventos") ||
    can("viajes:incidentes") ||
    can("viajes:estimacion");
  const actionAllowed = (type: Action["type"]) =>
    can(
      type === "event"
        ? "viajes:eventos"
        : type === "incident"
          ? "viajes:incidentes"
          : "viajes:estimacion",
    );
  const trip = data.trips.find((t) => t.id === id);
  const vehicle = data.vehicles.find((v) => v.id === trip?.vehicleId);
  const driver = data.drivers.find((d) => d.id === trip?.driverId);
  const route = data.routes.find((r) => r.id === trip?.routeId);
  const status = availability.find((row) => row.vehicle.id === trip?.vehicleId);
  const blocked = Boolean(trip?.blocked || vehicle?.blocked);
  const nextStage =
    trip && isActiveTrip(trip.stage)
      ? stageList[stageList.indexOf(trip.stage) + 1]
      : undefined;
  const update = async () => {
    setRefreshing(true);
    setPageError(null);
    try {
      await refresh();
    } catch (e) {
      setPageError(e);
    } finally {
      setRefreshing(false);
    }
  };
  const openAction = (
    next:
      | { type: "event"; stage: Stage }
      | { type: "incident"; blocked: boolean }
      | { type: "estimate" },
  ) => {
    if (!trip || !isActiveTrip(trip.stage) || !actionAllowed(next.type)) return;
    setError(null);
    setNote("");
    setConfirmed(false);
    setEstimate(
      toLocalInput(
        trip &&
          trip.estimatedAvailableAt &&
          Date.parse(trip.estimatedAvailableAt) > Date.now() + 60000
          ? trip.estimatedAvailableAt
          : new Date(Date.now() + 86400000).toISOString(),
      ),
    );
    setAction({ ...next, tripId: trip.id });
  };
  const closeAction = () => {
    if (!busy) {
      setAction(null);
      setError(null);
    }
  };
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (
      !trip ||
      !action ||
      busy ||
      action.tripId !== trip.id ||
      !isActiveTrip(trip.stage) ||
      !actionAllowed(action.type)
    )
      return;
    if (!note.trim()) {
      setError(
        new Error("Escribe una observación para dejar constancia del cambio."),
      );
      return;
    }
    if (
      action.type === "event" &&
      action.stage === "DISPONIBLE" &&
      !confirmed
    ) {
      setError(
        new Error(
          "Confirma el regreso y el fin del descanso antes de liberar el vehículo.",
        ),
      );
      return;
    }
    if (action.type === "event" && action.stage !== nextStage) {
      setError(
        new Error(
          "La etapa del viaje cambió. Cierra el formulario y revisa la información actual.",
        ),
      );
      return;
    }
    setBusy(true);
    setError(null);
    try {
      if (action.type === "event") {
        await mutate(`/trips/${trip.id}/events`, "POST", {
          stage: action.stage,
          note: note.trim(),
        });
        notify(
          action.stage === "DISPONIBLE"
            ? "Regreso y descanso confirmados. Vehículo liberado."
            : "Etapa del viaje actualizada.",
        );
      } else if (action.type === "incident") {
        await mutate(`/trips/${trip.id}/incident`, "POST", {
          blocked: action.blocked,
          note: note.trim(),
        });
        notify(
          action.blocked
            ? "Incidente registrado. El vehículo está bloqueado."
            : "Bloqueo resuelto. Puedes continuar el seguimiento.",
        );
      } else {
        await mutate(`/trips/${trip.id}/estimate`, "PATCH", {
          estimatedAvailableAt: fromLocalInput(estimate),
          note: note.trim(),
        });
        notify("Estimación actualizada y registrada en la auditoría.");
      }
      setAction(null);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };

  if (!id) {
    const filtered = data.trips
      .filter(
        (t) =>
          (scope === "todos" ||
            (scope === "activos"
              ? isActiveTrip(t.stage)
              : t.stage === "DISPONIBLE")) &&
          [
            t.code,
            t.client,
            data.vehicles.find((v) => v.id === t.vehicleId)?.plate,
            data.drivers.find((d) => d.id === t.driverId)?.name,
            data.routes.find((r) => r.id === t.routeId)?.name,
            t.declaredRoute,
          ]
            .join(" ")
            .toLocaleLowerCase()
            .includes(query.trim().toLocaleLowerCase()),
      )
      .sort((a, b) => Date.parse(b.departureAt) - Date.parse(a.departureAt));
    return (
      <div className="stack ops-page">
        <PageHeader
          eyebrow="CONTROL DE OPERACIONES"
          title="Seguimiento de viajes"
          description="Revisa las etapas, novedades y fechas previstas de cada viaje."
          actions={
            <button
              className="button secondary"
              onClick={update}
              disabled={refreshing}
            >
              <RefreshCw size={17} />
              {refreshing ? "Actualizando…" : "Actualizar"}
            </button>
          }
        />
        <ErrorMessage error={pageError} />
        <Card>
          <div className="ops-filter-grid ops-two-filters">
            <Field label="Buscar viaje">
              <div className="ops-search">
                <Search size={18} />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Código, placa, ruta o conductor"
                />
              </div>
            </Field>
            <Field label="Mostrar">
              <select value={scope} onChange={(e) => setScope(e.target.value)}>
                <option value="activos">Viajes activos</option>
                <option value="finalizados">Viajes finalizados</option>
                <option value="todos">Todos los viajes</option>
              </select>
            </Field>
          </div>
        </Card>
        <Card
          title="Viajes en seguimiento"
          subtitle={`${filtered.length} viajes`}
        >
          {!filtered.length ? (
            <EmptyState
              title="No hay viajes en esta vista"
              description="Cambia los filtros para consultar otros viajes."
              action={
                <Link className="button secondary" to="/seguimiento">
                  Ver viajes
                </Link>
              }
            />
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">Viaje</th>
                    <th scope="col">Vehículo / conductor</th>
                    <th scope="col">Ruta</th>
                    <th scope="col">Etapa</th>
                    <th scope="col">Liberación estimada</th>
                    <th scope="col">
                      <span className="ops-sr-only">Acciones</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((t) => (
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
                        <strong className="mono">
                          {
                            data.vehicles.find((v) => v.id === t.vehicleId)
                              ?.plate
                          }
                        </strong>
                        <span className="ops-cell-note">
                          {data.drivers.find((d) => d.id === t.driverId)?.name}
                        </span>
                      </td>
                      <td>
                        {t.declaredRoute ||
                          data.routes.find((r) => r.id === t.routeId)?.name}
                      </td>
                      <td>
                        <StageBadge stage={t.stage} />
                        {t.blocked && (
                          <span className="ops-cell-note ops-danger-text">
                            Incidente activo
                          </span>
                        )}
                      </td>
                      <td className="small">
                        {t.stage === "DISPONIBLE"
                          ? "Liberación confirmada"
                          : dateTime(t.estimatedAvailableAt)}
                      </td>
                      <td>
                        <Link
                          className="icon-button"
                          aria-label={`Abrir seguimiento de ${t.code}`}
                          to={`/seguimiento/${t.id}`}
                        >
                          <ArrowRight size={18} />
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    );
  }
  if (!trip)
    return (
      <div className="stack">
        <PageHeader title="Viaje no encontrado" />
        <EmptyState
          title="El viaje no está disponible"
          description="Vuelve al listado para seleccionar un viaje existente."
          action={
            <Link className="button primary" to="/seguimiento">
              Ver viajes
            </Link>
          }
        />
      </div>
    );

  if (trip.stage === "HISTORICO" || trip.stage === "CANCELADO")
    return (
      <div className="stack">
        <Link className="button ghost" to="/seguimiento">
          <ArrowLeft size={17} />
          Lista de viajes
        </Link>
        <PageHeader
          title={trip.code}
          description={trip.client}
          actions={<StageBadge stage={trip.stage} />}
        />
        <Card
          title={
            trip.stage === "HISTORICO"
              ? "Registro histórico"
              : "Viaje cancelado"
          }
        >
          <p className="muted">
            {trip.stage === "HISTORICO"
              ? "Este registro conserva información histórica. No representa una operación activa ni confirma la posición o disponibilidad actual del vehículo."
              : "La operación fue cancelada y no admite nuevos eventos de avance."}
          </p>
          <dl className="ops-definition">
            {trip.stage === "CANCELADO" && (
              <>
                <div>
                  <dt>Motivo de cancelación</dt>
                  <dd>
                    {trip.cancellationReason ||
                      trip.events.find((e) => e.stage === "CANCELADO")?.note ||
                      "Consulta la bitácora de la operación."}
                  </dd>
                </div>
                <div>
                  <dt>Cancelado el</dt>
                  <dd>
                    {trip.cancelledAt
                      ? dateTime(trip.cancelledAt)
                      : "Sin fecha registrada"}
                  </dd>
                </div>
              </>
            )}
            <div>
              <dt>Carga</dt>
              <dd>{trip.cargo}</dd>
            </div>
            <div>
              <dt>Salida registrada</dt>
              <dd>{dateTime(trip.departureAt)}</dd>
            </div>
          </dl>
        </Card>
      </div>
    );

  return (
    <div className="stack ops-page">
      <div className="ops-detail-toolbar">
        <Link className="button ghost" to="/seguimiento">
          <ArrowLeft size={17} />
          Lista de viajes
        </Link>
        <div className="ops-inline">
          <label className="ops-sr-only" htmlFor="choose-trip">
            Cambiar de viaje
          </label>
          <select
            id="choose-trip"
            value={trip.id}
            disabled={busy || Boolean(action)}
            onChange={(e) => navigate(`/seguimiento/${e.target.value}`)}
          >
            {data.trips.map((t) => (
              <option key={t.id} value={t.id}>
                {t.code} ·{" "}
                {data.vehicles.find((v) => v.id === t.vehicleId)?.plate}
              </option>
            ))}
          </select>
          <button
            className="icon-button"
            aria-label="Actualizar información del viaje"
            disabled={refreshing}
            onClick={update}
          >
            <RefreshCw size={18} className={refreshing ? "ops-spinning" : ""} />
          </button>
        </div>
      </div>
      <ErrorMessage error={pageError} />
      <Card className="ops-trip-summary">
        <PageHeader
          eyebrow={
            route?.country
              ? `OPERACIÓN · ${route.country.toLocaleUpperCase()}`
              : "OPERACIÓN"
          }
          title={trip.code}
          description={
            trip.declaredRoute || route?.name || "Ruta no encontrada"
          }
          actions={
            <>
              {can("viajes:eventos") && nextStage && (
                <button
                  className="button primary"
                  disabled={blocked}
                  onClick={() =>
                    openAction({ type: "event", stage: nextStage })
                  }
                >
                  <Plus size={17} />
                  {nextStage === "DISPONIBLE"
                    ? "Confirmar disponibilidad"
                    : "Registrar etapa"}
                </button>
              )}
              {can("viajes:incidentes") && isActiveTrip(trip.stage) && (
                <button
                  className={`button ${blocked ? "secondary" : "danger"}`}
                  onClick={() =>
                    openAction({ type: "incident", blocked: !blocked })
                  }
                >
                  {blocked ? (
                    <ShieldCheck size={17} />
                  ) : (
                    <AlertTriangle size={17} />
                  )}
                  {blocked ? "Resolver bloqueo" : "Reportar incidente"}
                </button>
              )}
            </>
          }
        />
        <div className="ops-inline ops-summary-badges">
          <StageBadge stage={trip.stage} />
          {trip.stage === "DISPONIBLE" ? (
            <span className="muted small">Operación finalizada</span>
          ) : (
            <span className="muted small">
              Salida · {dateTime(trip.departureAt)}
            </span>
          )}
        </div>
        <div className="ops-summary-grid">
          <div className="ops-soft-box">
            <div className="ops-inline muted small">
              <UserRound size={17} />
              CONDUCTOR
            </div>
            <strong>{driver?.name || "Sin conductor"}</strong>
            <span className="small muted">
              {driver?.phone || "Sin teléfono registrado"}
            </span>
          </div>
          <div className="ops-soft-box">
            <div className="ops-inline muted small">
              <Truck size={17} />
              VEHÍCULO
            </div>
            <strong className="mono">{vehicle?.plate || "Sin vehículo"}</strong>
            <span className="small muted">{vehicle?.company}</span>
            {trip.trailerId && (
              <span className="small muted">
                Arrastre:{" "}
                {data.trailers?.find((t) => t.id === trip.trailerId)?.plate ||
                  "Asignado"}
              </span>
            )}
          </div>
          <div className="ops-soft-box">
            <div className="ops-inline muted small">
              <Package size={17} />
              CARGA
            </div>
            <strong>{trip.cargo}</strong>
            <span className="small muted">Cliente: {trip.client}</span>
          </div>
          <div className="ops-soft-box">
            <div className="ops-inline muted small">
              <CalendarClock size={17} />
              {trip.stage === "DISPONIBLE"
                ? "LIBERACIÓN CONFIRMADA"
                : "LIBERACIÓN ESTIMADA"}
            </div>
            <strong>{dateTime(trip.estimatedAvailableAt)}</strong>
            <span className="small muted">Hora de Ecuador (UTC−5)</span>
          </div>
        </div>
      </Card>
      <TripManagement key={trip.id} trip={trip} />
      {blocked && trip.stage !== "DISPONIBLE" && (
        <div className="ops-incident-banner" role="status">
          <AlertTriangle size={24} />
          <div>
            <strong>Incidente activo · vehículo bloqueado</strong>
            <p>
              Resuelve el bloqueo antes de avanzar a la siguiente etapa. La
              unidad no puede asignarse a otro viaje.
            </p>
          </div>
        </div>
      )}
      {!canOperate && (
        <p className="ops-soft-box small">
          Acceso de consulta: el supervisor o el administrador registran las
          etapas y novedades del viaje.
        </p>
      )}
      <div className="ops-monitor-grid">
        <Card
          title="Bitácora de etapas del viaje"
          subtitle="Cada actualización conserva la fecha, la observación y el responsable."
          action={<ClipboardList size={20} />}
        >
          <ol className="ops-timeline">
            {stageList.map((stage, index) => {
              const events = trip.events
                .filter((event) => event.stage === stage)
                .sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
              const currentIndex = stageList.indexOf(trip.stage);
              const isComplete =
                index < currentIndex || trip.stage === "DISPONIBLE";
              const isCurrent =
                index === currentIndex && trip.stage !== "DISPONIBLE";
              return (
                <li
                  key={stage}
                  className={`${isComplete ? "ops-complete" : isCurrent ? "ops-current" : "ops-pending"}`}
                >
                  <span className="ops-timeline-marker" aria-hidden="true">
                    {isComplete ? (
                      <Check size={16} />
                    ) : isCurrent ? (
                      <Truck size={16} />
                    ) : (
                      <Circle size={13} />
                    )}
                  </span>
                  <div className="ops-timeline-content">
                    <div className="ops-inline ops-stage-title">
                      <h3>
                        {index + 1}.{" "}
                        {stage === "DISPONIBLE"
                          ? "Liberación confirmada"
                          : stageLabels[stage]}
                      </h3>
                      <span
                        className={`badge ${isComplete ? "verde" : isCurrent ? "azul" : "gris"}`}
                      >
                        {isComplete
                          ? "Completada"
                          : isCurrent
                            ? "Etapa actual"
                            : "Pendiente"}
                      </span>
                    </div>
                    {events.length ? (
                      events.map((event) => (
                        <div className="ops-event" key={event.id}>
                          <div className="ops-event-meta">
                            <span>{event.userName}</span>
                            <time dateTime={event.at}>
                              {dateTime(event.at)}
                            </time>
                          </div>
                          <p>{event.note}</p>
                        </div>
                      ))
                    ) : (
                      <p className="muted small">
                        Pendiente de confirmación operativa.
                      </p>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        </Card>
        <aside className="stack ops-trip-aside">
          <Card
            title="Disponibilidad del vehículo"
            subtitle={vehicle?.plate}
            className="ops-side-panel"
          >
            {status ? (
              <div className={`ops-status-box ${status.color}`}>
                <StatusBadge value={status} />
                <p>{status.reason}</p>
                {status.color !== "verde" && (
                  <div className="ops-estimate">
                    <span className="small">Próxima liberación estimada</span>
                    <strong>{dateTime(status.estimatedAvailableAt)}</strong>
                  </div>
                )}
              </div>
            ) : (
              <p className="muted">
                Sin información de disponibilidad para esta unidad.
              </p>
            )}
            {status?.tripId && status.tripId !== trip.id && (
              <p className="small">
                Este estado corresponde a otro viaje de la unidad.{" "}
                <Link to={`/seguimiento/${status.tripId}`}>
                  Ver viaje actual
                </Link>
              </p>
            )}
          </Card>
          <Card title="Planificación del regreso" className="ops-side-panel">
            <dl className="ops-definition">
              <div>
                <dt>Ciclo configurado</dt>
                <dd>
                  {route ? `${route.cycleDays} días` : "Sin configuración"}
                </dd>
              </div>
              <div>
                <dt>Anticipación del semáforo amarillo</dt>
                <dd>
                  {route
                    ? `${route.yellowHours} horas antes`
                    : "Sin configuración"}
                </dd>
              </div>
              <div>
                <dt>Último evento operativo</dt>
                <dd>{dateTime(trip.events.at(-1)?.at)}</dd>
              </div>
            </dl>
            {can("viajes:estimacion") && isActiveTrip(trip.stage) && (
              <button
                className="button secondary ops-full-width"
                onClick={() => openAction({ type: "estimate" })}
              >
                <Clock3 size={17} />
                Ajustar estimación
              </button>
            )}
            <p className="small muted ops-footnote">
              La estimación ayuda a programar. El vehículo se libera cuando se
              confirma el regreso y el fin del descanso.
            </p>
          </Card>
          {trip.stage === "DISPONIBLE" && (
            <div className="ops-soft-box stack">
              <CheckCircle2 size={24} />
              <strong>Viaje finalizado</strong>
              <p className="small muted">
                La confirmación de disponibilidad quedó registrada en la
                bitácora.
              </p>{" "}
            </div>
          )}
        </aside>
      </div>
      {action && isActiveTrip(trip.stage) && actionAllowed(action.type) && (
        <Modal
          title={
            action.type === "event"
              ? action.stage === "DISPONIBLE"
                ? "Confirmar disponibilidad"
                : `Registrar etapa: ${stageLabels[action.stage]}`
              : action.type === "incident"
                ? action.blocked
                  ? "Reportar incidente y bloquear"
                  : "Resolver bloqueo"
                : "Ajustar fecha estimada"
          }
          onClose={closeAction}
        >
          <form className="stack" onSubmit={submit}>
            <ErrorMessage error={error} />
            <p className="muted small">
              <span className="mono">{trip.code}</span> · {vehicle?.plate}
            </p>
            {action.type === "event" && (
              <div className="ops-soft-box">
                <strong>
                  {stageLabels[trip.stage]} →{" "}
                  {action.stage === "DISPONIBLE"
                    ? "Vehículo disponible"
                    : stageLabels[action.stage]}
                </strong>
                <p className="small muted">
                  Confirma el cambio sólo cuando esta etapa haya ocurrido. Se
                  registrará tu nombre y la hora actual.
                </p>
              </div>
            )}
            {action.type === "incident" && (
              <p
                className={action.blocked ? "ops-warning-box" : "ops-soft-box"}
              >
                {action.blocked
                  ? "El incidente bloqueará el avance del viaje y la asignación del vehículo."
                  : "Confirma que se resolvió la causa del bloqueo. El vehículo continuará en su etapa actual."}
              </p>
            )}
            {action.type === "estimate" && (
              <Field
                label="Nueva liberación estimada *"
                hint="Hora de Ecuador (UTC−5). La fecha debe ser futura."
              >
                <input
                  required
                  type="datetime-local"
                  min={toLocalInput(new Date(Date.now() + 60000).toISOString())}
                  max={toLocalInput(
                    new Date(Date.now() + 364 * 86400000).toISOString(),
                  )}
                  disabled={busy}
                  value={estimate}
                  onChange={(e) => setEstimate(e.target.value)}
                />
              </Field>
            )}
            <Field
              label={
                action.type === "estimate"
                  ? "Motivo del ajuste *"
                  : "Observación *"
              }
            >
              <textarea
                required
                rows={4}
                maxLength={1000}
                value={note}
                disabled={busy}
                onChange={(e) => setNote(e.target.value)}
                placeholder={
                  action.type === "estimate"
                    ? "Describe qué cambió en la programación…"
                    : "Registra los detalles de la confirmación o novedad…"
                }
              />
            </Field>
            {action.type === "event" && action.stage === "DISPONIBLE" && (
              <label className="ops-confirm">
                <input
                  type="checkbox"
                  checked={confirmed}
                  onChange={(e) => setConfirmed(e.target.checked)}
                  required
                  disabled={busy}
                />
                <span>
                  Confirmo que el vehículo regresó y el conductor completó el
                  descanso.
                </span>
              </label>
            )}
            <div className="form-actions">
              <button
                className="button secondary"
                type="button"
                disabled={busy}
                onClick={closeAction}
              >
                Cancelar
              </button>
              <button
                className={`button ${action.type === "incident" && action.blocked ? "danger" : "primary"}`}
                type="submit"
                disabled={
                  busy ||
                  (action.type === "event" && action.stage !== nextStage)
                }
              >
                {busy
                  ? "Guardando…"
                  : action.type === "incident" && action.blocked
                    ? "Registrar y bloquear"
                    : "Confirmar y guardar"}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
