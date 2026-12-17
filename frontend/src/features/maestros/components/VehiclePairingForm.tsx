import { useState, type FormEvent } from "react";
import { ErrorMessage, Field } from "../../../components/ui";
import type { Driver, Vehicle } from "../../../types";

export default function VehiclePairingForm({
  vehicle,
  drivers,
  vehicles,
  trips,
  busy,
  error,
  onSave,
  onCancel,
}: {
  vehicle: Vehicle;
  drivers: Driver[];
  vehicles: Vehicle[];
  trips: { driverId: string; stage: string; historical?: boolean }[];
  busy: boolean;
  error: unknown;
  onSave: (body: { driverId: string; reason: string }) => void;
  onCancel: () => void;
}) {
  const [driverId, setDriverId] = useState(vehicle.ownerDriverId ?? "");
  const [reason, setReason] = useState("");
  const candidates = drivers.filter((driver) => {
    const validPhone = /^[+\d\s().-]{5,30}$/.test(driver.phone) && driver.phone.replace(/\D/g, "").length >= 5;
    const usedByOtherVehicle = vehicles.some((item) => item.id !== vehicle.id && item.ownerDriverId === driver.id);
    const assignedToActiveTrip = trips.some((trip) => !trip.historical && trip.stage !== "DISPONIBLE" && trip.stage !== "CANCELADO" && trip.stage !== "HISTORICO" && trip.driverId === driver.id);
    return driver.active !== false && validPhone && !usedByOtherVehicle && !assignedToActiveTrip;
  });
  function submit(event: FormEvent) {
    event.preventDefault();
    if (busy || !driverId || reason.trim().length < 5) return;
    onSave({ driverId, reason: reason.trim() });
  }
  return (
    <form className="masters-form stack" aria-label={`Pareja fija de ${vehicle.plate}`} onSubmit={submit}>
      <p className="muted small">Cada placa conserva un conductor fijo. El cambio requiere que no existan viajes activos y queda auditado con su motivo.</p>
      <ErrorMessage error={error} />
      <Field label="Conductor fijo">
        <select required value={driverId} disabled={busy} onChange={(event) => setDriverId(event.target.value)}>
          <option value="">Selecciona un conductor disponible</option>
          {candidates.map((driver) => <option key={driver.id} value={driver.id}>{driver.name}</option>)}
        </select>
      </Field>
      <Field label="Motivo del vínculo o reemplazo">
        <textarea required minLength={5} maxLength={1000} rows={3} disabled={busy} value={reason} onChange={(event) => setReason(event.target.value)} />
      </Field>
      <div className="form-actions">
        <button type="button" className="button secondary" disabled={busy} onClick={onCancel}>Cancelar</button>
        <button type="submit" className="button primary" disabled={busy || !driverId || reason.trim().length < 5}>{busy ? "Guardando…" : "Guardar pareja fija"}</button>
      </div>
    </form>
  );
}
