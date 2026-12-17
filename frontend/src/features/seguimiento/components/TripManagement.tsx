import { useState, type FormEvent } from "react";
import {
  ArrowLeftRight,
  Ban,
  ShieldCheck,
  Truck,
  UserRound,
} from "lucide-react";
import { useApp } from "../../../app/context";
import { Card, ErrorMessage, Field, Modal } from "../../../components/ui";
import { isActiveTrip } from "../../../lib/utils/format";
import type { Trip } from "../../../types";
import "./trip-management.css";

export default function TripManagement({ trip }: { trip: Trip }) {
  const { data, availability, can, mutate, notify } = useApp();
  const [action, setAction] = useState<"cancel" | "reassign" | null>(null);
  const [reason, setReason] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [assignment, setAssignment] = useState({
    vehicleId: trip.vehicleId,
    driverId: trip.driverId,
    trailerId: trip.trailerId || "",
  });
  const vehicle = data.vehicles.find((v) => v.id === trip.vehicleId);
  const driver = data.drivers.find((d) => d.id === trip.driverId);
  const trailer = data.trailers?.find((t) => t.id === trip.trailerId);
  const companyActive = (id?: string | null) =>
    !id || data.companies?.find((c) => c.id === id)?.active !== false;
  const others = data.trips.filter(
    (t) => t.id !== trip.id && isActiveTrip(t.stage) && !t.historical,
  );
  const eligible =
    trip.stage === "PROGRAMADO" &&
    !trip.historical &&
    !trip.blocked &&
    !vehicle?.blocked &&
    trip.events.every((e) => e.stage === "PROGRAMADO");
  const freeDrivers = data.drivers.filter(
    (d) =>
      d.id === trip.driverId ||
      (d.active !== false &&
        companyActive(d.companyId) &&
        !others.some((t) => t.driverId === d.id)),
  );
  const freeVehicles = data.vehicles.filter(
    (v) =>
      v.id === trip.vehicleId ||
      (v.active !== false &&
        !v.blocked &&
        Boolean(v.ownerDriverId) &&
        freeDrivers.some((d) => d.id === v.ownerDriverId) &&
        companyActive(v.companyId) &&
        availability.some(
          (a) => a.vehicle.id === v.id && a.color === "verde",
        ) &&
        !others.some((t) => t.vehicleId === v.id)),
  );
  const freeTrailers = (data.trailers || []).filter(
    (r) =>
      r.id === trip.trailerId ||
      (r.active &&

        companyActive(r.companyId) &&
        !others.some((t) => t.trailerId === r.id)),
  );
  const allowed =
    action && can(action === "cancel" ? "viajes:cancelar" : "viajes:reasignar");
  if (!can("viajes:cancelar") && !can("viajes:reasignar")) return null;
  const open = (next: "cancel" | "reassign") => {
    setAssignment({
      vehicleId: trip.vehicleId,
      driverId: trip.driverId,
      trailerId: trip.trailerId || "",
    });
    setReason("");
    setConfirmed(false);
    setError(null);
    setAction(next);
  };
  const close = () => {
    if (!busy) setAction(null);
  };
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy || !eligible || !allowed || !action) return;
    setError(null);
    if (reason.trim().length < 5 || !confirmed) {
      setError(
        new Error(
          "Escribe un motivo de al menos cinco caracteres y confirma el cambio.",
        ),
      );
      return;
    }
    const changes: {
      vehicleId?: string;
      driverId?: string;
      trailerId?: string | null;
    } = {};
    if (action === "reassign") {
      if (assignment.vehicleId !== trip.vehicleId)
        changes.vehicleId = assignment.vehicleId;
      if (assignment.driverId !== trip.driverId)
        changes.driverId = assignment.driverId;
      if (assignment.trailerId !== (trip.trailerId || ""))
        changes.trailerId = assignment.trailerId || null;
      if (!Object.keys(changes).length) {
        setError(new Error("Selecciona al menos un recurso diferente."));
        return;
      }
      if (
        (changes.vehicleId &&
          !freeVehicles.some((v) => v.id === changes.vehicleId)) ||
        (changes.driverId &&
          !freeDrivers.some((d) => d.id === changes.driverId)) ||
        (changes.trailerId &&
          !freeTrailers.some((t) => t.id === changes.trailerId))
      ) {
        setError(
          new Error(
            "La disponibilidad cambió. Revisa los recursos seleccionados.",
          ),
        );
        return;
      }
    }
    setBusy(true);
    try {
      await mutate(`/trips/${trip.id}/${action}`, "POST", {
        ...changes,
        reason: reason.trim(),
      });
      notify(
        action === "cancel"
          ? "Viaje cancelado. Se conservaron el registro y su historial."
          : "Recursos reasignados y cambio registrado en la bitácora.",
      );
      setAction(null);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Card
      title="Gestión del despacho"
      subtitle="Revisa la asignación antes de iniciar la carga."
    >
      <div className="trip-manage-toolbar">
        <p className="muted small">
          {eligible
            ? "Los cambios requieren un motivo y quedan registrados con tu usuario."
            : "La cancelación y reasignación están disponibles para viajes programados, sin iniciar y sin bloqueos."}
        </p>
        <div className="form-actions">
          {can("viajes:reasignar") && (
            <button
              className="button secondary"
              disabled={!eligible}
              onClick={() => open("reassign")}
            >
              <ArrowLeftRight size={17} />
              Reasignar recursos
            </button>
          )}
          {can("viajes:cancelar") && (
            <button
              className="button danger"
              disabled={!eligible}
              onClick={() => open("cancel")}
            >
              <Ban size={17} />
              Cancelar viaje
            </button>
          )}
        </div>
      </div>
      {action && allowed && (
        <Modal
          title={`${action === "cancel" ? "Cancelar" : "Reasignar"} viaje ${trip.code}`}
          onClose={close}
        >
          <form className="stack trip-manage-form" onSubmit={submit}>
            <ErrorMessage error={error} />
            {!eligible && (
              <ErrorMessage error="El viaje cambió y ya no admite esta operación. Cierra el formulario y revisa su estado." />
            )}
            <div className="trip-assignment-grid">
              <aside className="trip-current-assignment">
                <p className="eyebrow">Asignación actual</p>
                <div>
                  <Truck size={17} />
                  <span>
                    Vehículo
                    <strong className="mono">
                      {vehicle?.plate || "Asignado"}
                    </strong>
                  </span>
                </div>
                <div>
                  <UserRound size={17} />
                  <span>
                    Conductor<strong>{driver?.name || "Asignado"}</strong>
                  </span>
                </div>
                <div>
                  <Truck size={17} />
                  <span>
                    Arrastre
                    <strong className="mono">
                      {trailer?.plate ||
                        (trip.trailerId ? "Asignado" : "Sin arrastre")}
                    </strong>
                  </span>
                </div>
              </aside>
              {action === "reassign" ? (
                <div className="stack">
                  <p className="eyebrow">Seleccionar recursos disponibles</p>
                  {can("vehiculos:leer") && (
                    <Field label="Vehículo para el viaje">
                      <select
                        value={assignment.vehicleId}
                        disabled={busy}
                        onChange={(e) =>
                          setAssignment({
                            ...assignment,
                            vehicleId: e.target.value,
                            driverId: freeVehicles.find((v) => v.id === e.target.value)?.ownerDriverId || assignment.driverId,
                          })
                        }
                      >
                        {!freeVehicles.some((v) => v.id === trip.vehicleId) && (
                          <option value={trip.vehicleId}>
                            Conservar vehículo actual
                          </option>
                        )}
                        {freeVehicles.map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.plate} · {v.company}
                            {v.id === trip.vehicleId ? " · Actual" : ""}
                          </option>
                        ))}
                      </select>
                    </Field>
                  )}
                  <p className="muted small">
                    El conductor se asigna automáticamente según la pareja fija de cada placa. Para cambiar conductor, actualiza primero el vínculo del vehículo sin viajes activos.
                  </p>                  {can("arrastres:leer") && (
                    <Field label="Arrastre para el viaje">
                      <select
                        value={assignment.trailerId}
                        disabled={busy}
                        onChange={(e) =>
                          setAssignment({
                            ...assignment,
                            trailerId: e.target.value,
                          })
                        }
                      >
                        <option value="">Sin arrastre</option>
                        {freeTrailers.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.plate}
                            {t.id === trip.trailerId ? " · Actual" : ""}
                          </option>
                        ))}
                      </select>
                    </Field>
                  )}
                  <p className="muted small">
                    El servidor vuelve a comprobar la disponibilidad al
                    confirmar. Los recursos de otros viajes activos no aparecen
                    como opción.
                  </p>
                </div>
              ) : (
                <div className="stack">
                  <h3>Cancelar este despacho</h3>
                  <p>
                    El viaje pasará a Cancelado y sus recursos dejarán de estar
                    reservados por esta operación. Se conservarán los datos y la
                    bitácora.
                  </p>
                  <p className="muted small">
                    Este cambio no se puede deshacer desde la pantalla. Si
                    necesitas otro despacho, deberás crear un viaje nuevo.
                  </p>
                </div>
              )}
            </div>
            <Field
              label={
                action === "cancel"
                  ? "Motivo de cancelación"
                  : "Motivo de reasignación"
              }
            >
              <textarea
                required
                minLength={5}
                maxLength={1500}
                rows={3}
                disabled={busy}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </Field>
            <label className="trip-confirmation">
              <input
                type="checkbox"
                required
                disabled={busy}
                checked={confirmed}
                onChange={(e) => setConfirmed(e.target.checked)}
              />
              <span>
                {action === "cancel"
                  ? "Confirmo la cancelación del viaje y la liberación de sus reservas."
                  : "He revisado los nuevos recursos y confirmo esta reasignación."}
              </span>
            </label>
            <div className="trip-audit-note">
              <ShieldCheck size={18} />
              <span>
                El motivo, la fecha y el responsable se registrarán en la
                auditoría.
              </span>
            </div>
            <div className="form-actions">
              <button
                className="button secondary"
                type="button"
                disabled={busy}
                onClick={close}
              >
                Volver sin cambios
              </button>
              <button
                className={`button ${action === "cancel" ? "danger" : "primary"}`}
                disabled={busy || !eligible || !confirmed}
              >
                {busy
                  ? "Guardando…"
                  : action === "cancel"
                    ? "Confirmar cancelación"
                    : "Confirmar reasignación"}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </Card>
  );
}
