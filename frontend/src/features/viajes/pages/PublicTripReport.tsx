import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronLeft, ChevronRight, ExternalLink, Image as ImageIcon } from "lucide-react";
import { useApp } from "../../../app/context";
import { Card, EmptyState, ErrorMessage, Modal, PageHeader } from "../../../components/ui";
import { api, authorizedBlob } from "../../../lib/api/client";
import { dateTime } from "../../../lib/utils/format";
import type { Trip } from "../../../types";
import "../../disponibilidad/pages/operaciones.css";
import "./PublicTripReport.css";

type Evidence = { id: string; entityId: string; category: string; originalName: string; active: boolean };
type TurnRequest = { id: string; code: string; status: "WAITING" | "CALLED"; position: number | null; plate: string; driverName: string; tripCode: string; tripStage: string; arrivalAt: string; requestedAt: string };
const pageSize = 6;
const publicStageNames: Record<string, string> = {
  PROGRAMADO: "Pendiente de revisión",
  CARGANDO: "Salida registrada",
  EN_RUTA: "En ruta",
  DESCARGANDO: "Llegada registrada",
  RETORNANDO: "Desembarque registrado",
  DISPONIBLE: "Retorno completado",
  CANCELADO: "Cancelado",
};

function loadLabel(trip: Trip) {
  const initial = trip.events.find((event) => event.stage === "PROGRAMADO")?.note ?? "";
  const value = initial.match(/Estado de carga:\s*(LLENO|VACIO)/i)?.[1];
  return value === "LLENO" ? "LLENO" : value === "VACIO" ? "VACÍO" : "No indicado";
}

function statusTone(stage: string) {
  if (stage === "PROGRAMADO") return "amarillo";
  if (stage === "DISPONIBLE") return "verde";
  if (stage === "CANCELADO") return "rojo";
  return "azul";
}

export default function PublicTripReport() {
  const { can, data, refresh } = useApp();
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [documents, setDocuments] = useState<Evidence[]>([]);
  const [turnRequests, setTurnRequests] = useState<TurnRequest[]>([]);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const canViewPhotos = can("documentos:leer") && can("documentos:descargar");

  useEffect(() => {
    if (!canViewPhotos) return;
    let active = true;
    void api<Evidence[]>("/documents?entityType=TRIP&active=true")
      .then((items) => { if (active) setDocuments(items); })
      .catch((cause) => { if (active) setError(cause); });
    return () => { active = false; };
  }, [canViewPhotos]);

  useEffect(() => {
    let active = true;
    void api<TurnRequest[]>("/turn-requests")
      .then((items) => { if (active) setTurnRequests(Array.isArray(items) ? items : []); })
      .catch((cause) => { if (active) setError(cause); });
    return () => { active = false; };
  }, []);

  const trips = data.trips.filter((trip) => trip.sourceReference === "FORMULARIO_PUBLICO")
    .sort((a, b) => b.departureAt.localeCompare(a.departureAt));
  const visible = trips.filter((trip) => {
    const vehicle = data.vehicles.find((item) => item.id === trip.vehicleId);
    const driver = data.drivers.find((item) => item.id === trip.driverId);
    return `${trip.code} ${trip.declaredRoute || ""} ${vehicle?.plate || ""} ${driver?.name || ""} ${loadLabel(trip)}`
      .toLocaleLowerCase().includes(query.trim().toLocaleLowerCase());
  });
  const totalPages = Math.max(1, Math.ceil(visible.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const pageTrips = visible.slice((safePage - 1) * pageSize, safePage * pageSize);
  const selected: Trip | undefined = visible.find((trip) => trip.id === selectedId);
  const evidence = documents.filter((item) => item.entityId === selected?.id && item.category === "Evidencia de desembarque" && item.active);
  const pageNumbers = totalPages <= 5
    ? Array.from({ length: totalPages }, (_, index) => index + 1)
    : Array.from({ length: 5 }, (_, index) => Math.max(1, Math.min(totalPages - 4, safePage - 2)) + index);

  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;
    const document = evidence[0];
    if (!selected || !canViewPhotos || !document) {
      setPreviewUrl(null);
      setPreviewLoading(false);
      return () => { active = false; };
    }
    setPreviewUrl(null);
    setPreviewLoading(true);
    void authorizedBlob(`/documents/${document.id}/download`)
      .then((blob) => {
        const url = URL.createObjectURL(blob);
        if (!active) { URL.revokeObjectURL(url); return; }
        objectUrl = url;
        setPreviewUrl(url);
      })
      .catch((cause) => { if (active) setError(cause); })
      .finally(() => { if (active) setPreviewLoading(false); });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [selected?.id, canViewPhotos, evidence[0]?.id]);

  async function update() {
    setBusy(true); setError(null);
    try {
      await refresh();
      setTurnRequests(await api<TurnRequest[]>("/turn-requests"));
      if (canViewPhotos) setDocuments(await api<Evidence[]>("/documents?entityType=TRIP&active=true"));
    } catch (cause) { setError(cause); }
    finally { setBusy(false); }
  }

  async function callTurnRequest(requestId: string) {
    setBusy(true); setError(null);
    try {
      await api<TurnRequest>(`/turn-requests/${requestId}/call`, "POST", {});
      setTurnRequests(await api<TurnRequest[]>("/turn-requests"));
      await refresh();
    } catch (cause) { setError(cause); }
    finally { setBusy(false); }
  }

  const firstShown = visible.length ? (safePage - 1) * pageSize + 1 : 0;
  const lastShown = Math.min(safePage * pageSize, visible.length);
  const hasCalledTurn = turnRequests.some((item) => item.status === "CALLED");

  return <div className="stack">
    <PageHeader eyebrow="VIAJES" title="Datos ingresados"
      description="Revisa los viajes reportados por los conductores, su estado y la evidencia."
      actions={<button type="button" className="button secondary" disabled={busy} onClick={() => void update()}>Actualizar</button>} />
    <ErrorMessage error={error} />
    <Card title="Fila para el próximo turno" subtitle="Orden FIFO registrado por hora de solicitud. El siguiente viaje se llena cuando el supervisor llama al conductor.">
      {turnRequests.length ? <div className="table-wrap public-records-table-wrap">
        <table className="data-table public-turn-table" aria-label="Fila de solicitudes de turno">
          <thead><tr><th>Turno</th><th>Posición</th><th>Placa y conductor</th><th>Viaje actual</th><th>Llegada</th><th>Solicitud</th><th>Estado</th><th>Acción</th></tr></thead>
          <tbody>{turnRequests.map((request) => {
            const canCall = request.status === "WAITING" && request.position === 1 && request.tripStage === "DISPONIBLE" && !hasCalledTurn;
            return <tr key={request.id}>
              <td><strong className="mono">{request.code}</strong></td>
              <td>{request.status === "WAITING" ? `#${request.position ?? "—"}` : "—"}</td>
              <td><strong>{request.plate}</strong><small className="public-record-review">{request.driverName}</small></td>
              <td>{request.tripCode}</td>
              <td>{dateTime(request.arrivalAt)}</td>
              <td>{dateTime(request.requestedAt)}</td>
              <td><span className={`badge ${request.status === "CALLED" ? "azul" : "amarillo"}`}>{request.status === "CALLED" ? "Llamado" : "En espera"}</span>{request.status === "WAITING" && request.tripStage !== "DISPONIBLE" && <small className="public-record-review">Termina su viaje antes de llamarlo</small>}</td>
              <td>{request.status === "CALLED" ? <span className="muted small">Esperando registro</span> : <button type="button" className="button secondary" disabled={busy || !canCall} title={!canCall ? "Solo se puede llamar al primero cuando su viaje terminó y no hay otro turno llamado." : undefined} onClick={() => void callTurnRequest(request.id)}>Llamar</button>}</td>
            </tr>;
          })}</tbody>
        </table>
      </div> : <EmptyState title="La fila está vacía" description="Las solicitudes aparecerán cuando un conductor confirme su llegada y pida turno." />}
    </Card>
    <Card title="Reporte de viajes ingresados" subtitle={`${visible.length} registros del formulario público`}>
      <div className="filters">
        <label className="search-input"><input aria-label="Buscar datos ingresados" type="search" placeholder="Código, placa, conductor o trayecto" value={query} onChange={(event) => { setQuery(event.target.value); setCurrentPage(1); setSelectedId(""); }} /></label>
      </div>
      {pageTrips.length ? <>
        <div className="table-wrap public-records-table-wrap">
          <table className="data-table public-records-table" aria-label="Reporte de viajes ingresados">
            <thead><tr>
              <th scope="col">Viaje</th><th scope="col">Placa</th><th scope="col">Conductor</th><th scope="col">Trayecto</th><th scope="col">Carga</th><th scope="col">Fecha de envío</th><th scope="col">Evidencia</th><th scope="col">Estado</th><th scope="col"><span className="ops-sr-only">Informe</span></th>
            </tr></thead>
            <tbody>{pageTrips.map((trip) => {
              const vehicle = data.vehicles.find((item) => item.id === trip.vehicleId);
              const driver = data.drivers.find((item) => item.id === trip.driverId);
              const photoCount = documents.filter((item) => item.entityId === trip.id && item.category === "Evidencia de desembarque" && item.active).length;
              const pending = trip.stage === "PROGRAMADO";
              return <tr key={trip.id} aria-selected={selected?.id === trip.id}>
                <td><strong className="mono">{trip.code}</strong></td>
                <td>{vehicle?.plate || "—"}</td>
                <td>{driver?.name || "—"}</td>
                <td>{trip.declaredRoute || data.routes.find((item) => item.id === trip.routeId)?.name || "Sin trayecto"}</td>
                <td>{loadLabel(trip)}</td>
                <td className="public-record-date">{dateTime(trip.departureAt)}</td>
                <td>{canViewPhotos ? photoCount ? <span className="public-record-evidence"><ImageIcon size={15} aria-hidden="true" />{photoCount} {photoCount === 1 ? "foto" : "fotos"}</span> : <span className="muted small">{loadLabel(trip) === "VACÍO" ? "No requiere foto" : "Sin foto"}</span> : <span className="muted small">Restringida</span>}</td>
                <td><span className={`badge ${statusTone(trip.stage)}`}>{publicStageNames[trip.stage] || trip.stage}</span>{pending && <small className="public-record-review">Revisión pendiente</small>}</td>
                <td><button type="button" className="public-record-open" aria-label={`Ver informe ${trip.code}`} onClick={() => setSelectedId(trip.id)}>Ver informe <ChevronRight size={16} aria-hidden="true" /></button></td>
              </tr>;
            })}</tbody>
          </table>
        </div>
        <div className="ops-pagination public-records-pagination">
          <span className="muted small">Mostrando {firstShown}–{lastShown} de {visible.length}</span>
          <div className="public-record-page-controls" aria-label="Paginación del reporte">
            <button type="button" className="icon-button" aria-label="Página anterior" disabled={safePage === 1} onClick={() => setCurrentPage(safePage - 1)}><ChevronLeft size={17} /></button>
            {pageNumbers.map((page) => <button type="button" key={page} className={`public-record-page ${page === safePage ? "is-current" : ""}`} aria-label={`Página ${page}`} aria-current={page === safePage ? "page" : undefined} onClick={() => setCurrentPage(page)}>{page}</button>)}
            <button type="button" className="icon-button" aria-label="Página siguiente" disabled={safePage === totalPages} onClick={() => setCurrentPage(safePage + 1)}><ChevronRight size={17} /></button>
          </div>
        </div>
      </> : <EmptyState title="No hay datos para mostrar" description={trips.length ? "Prueba otra búsqueda." : "Los viajes del formulario público aparecerán aquí."} />}
    </Card>
    {selected && <Modal className="public-report-dialog" title="Detalle del informe" onClose={() => setSelectedId("")}>
      <div className="public-report-modal">
        <div className="public-report-modal-title">
          <strong className="mono">{selected.code}</strong>
          <span className={`badge ${statusTone(selected.stage)}`}>{publicStageNames[selected.stage] || selected.stage}</span>
        </div>
        <dl className="public-report-meta">
          <div><dt>Placa del vehículo</dt><dd>{data.vehicles.find((item) => item.id === selected.vehicleId)?.plate || "—"}</dd></div>
          <div><dt>Nombres</dt><dd>{data.drivers.find((item) => item.id === selected.driverId)?.name || "—"}</dd></div>
          <div><dt>Enviado por</dt><dd>Conductor (formulario público)</dd></div>
          <div><dt>Fecha de envío</dt><dd>{dateTime(selected.departureAt)}</dd></div>
          <div><dt>Trayecto</dt><dd>{selected.declaredRoute || data.routes.find((item) => item.id === selected.routeId)?.name || "Sin trayecto"}</dd></div>
          <div><dt>Estado de carga</dt><dd>{loadLabel(selected)}</dd></div>
          <div><dt>Fecha de llegada</dt><dd>{dateTime(selected.events.find((event) => event.stage === "DESCARGANDO")?.at)}</dd></div>
        </dl>
        {canViewPhotos && <section className="public-report-evidence">
          <div className="public-report-evidence-heading">
            <h3>Foto de evidencia</h3>
            {previewUrl && <a href={previewUrl} target="_blank" rel="noreferrer">Abrir foto <ExternalLink size={15} aria-hidden="true" /></a>}
          </div>
          <div className="public-report-photo">
            {previewLoading ? <span className="muted small">Cargando foto…</span> : previewUrl ? <img src={previewUrl} alt="Foto de evidencia" /> : evidence.length ? <span className="muted small">No se pudo cargar la foto.</span> : <span className="muted small">{loadLabel(selected) === "VACÍO" ? "Este viaje fue declarado vacío; no requiere foto de desembarque." : "Sin evidencia registrada para este viaje."}</span>}
          </div>
        </section>}
        <section className="public-report-history" aria-labelledby="public-report-history-title">
          <h3 id="public-report-history-title">Historial del viaje</h3>
          {selected.events.length ? (
            <div className="table-wrap public-report-history-wrap">
              <table className="data-table public-report-history-table">
                <thead><tr><th scope="col">Etapa</th><th scope="col">Fecha y hora</th><th scope="col">Observación</th></tr></thead>
                <tbody>{[...selected.events].sort((a, b) => Date.parse(a.at) - Date.parse(b.at)).map((event) => (
                  <tr key={event.id}>
                    <th scope="row">{publicStageNames[event.stage] || event.stage}</th>
                    <td><time dateTime={event.at}>{dateTime(event.at)}</time></td>
                    <td>{event.note || "—"}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          ) : <p className="muted small">Aún no hay actualizaciones del recorrido.</p>}
        </section>
        <Link className="text-link" to={`/seguimiento/${selected.id}`}>Abrir seguimiento completo</Link>
      </div>
    </Modal>}
  </div>;
}
