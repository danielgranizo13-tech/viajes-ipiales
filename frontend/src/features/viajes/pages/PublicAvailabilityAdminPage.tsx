import { useEffect, useMemo, useState } from "react";
import { Image as ImageIcon, Search, CheckCircle2, ChevronRight, ExternalLink, Info } from "lucide-react";
import { useApp } from "../../../app/context";
import { Card, EmptyState, ErrorMessage, Modal, PageHeader } from "../../../components/ui";
import { api, authorizedBlob } from "../../../lib/api/client";
import { dateTime } from "../../../lib/utils/format";
import "../../disponibilidad/pages/operaciones.css";
import "./PublicAvailabilityAdminPage.css";

type AvailabilityReport = {
  id: string; sequence: number; location: string; loadStatus: "LLENO" | "VACIO";
  loadingWhen: "TODAY" | "TOMORROW"; loadingDate?: string | null; enPlanta: boolean | null; horaEstimadaLlegada: string | null; plate: string; driverName: string;
  reviewed: boolean; documentId: string; status: "WAITING" | "CALLED" | "IN_ROUTE" | "COMPLETED";
  invoiceNumber: string | null; trailerPlate: string | null; destination: string | null;
  dispatchedAt: string | null; completedAt: string | null; createdAt: string;
};

const states = { WAITING: "En cola", CALLED: "Esperando factura", IN_ROUTE: "En ruta", COMPLETED: "Atendido" };

function businessToday() {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Guayaquil", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  const part = (type: string) => parts.find(item => item.type === type)!.value;
  return `${part("year")}-${part("month")}-${part("day")}`;
}

function formatBusinessDate(value?: string | null) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return "Fecha por confirmar";
  const [year, month, day] = value.split("-").map(Number);
  return new Intl.DateTimeFormat("es-EC", { timeZone: "America/Guayaquil", weekday: "long", day: "numeric", month: "long" })
    .format(new Date(Date.UTC(year, month - 1, day, 12)));
}

function reviewBadge(reviewed: boolean) {
  return reviewed ? <span className="review-pill">Revisado</span> : null;
}

function assignmentBlockedTooltip(report: AvailabilityReport) {
  return report.enPlanta === false
    ? `Bloqueado: la unidad ${report.plate} (${report.driverName}) aún está fuera de planta.`
    : `Bloqueado: la unidad ${report.plate} (${report.driverName}) aún no confirma su ingreso a planta.`;
}

function assignmentBlockedMessage(report: AvailabilityReport) {
  return `No se puede asignar turno. El conductor ${report.driverName} (unidad ${report.plate}) figura Fuera de planta. La unidad permanece visible en el mapeo y en cola, pero el turno solo se habilitará cuando registre su ingreso a planta.`;
}

export default function PublicAvailabilityAdminPage() {
  const [reviewing, setReviewing] = useState(false);
  const [reviewError, setReviewError] = useState<unknown>(null);
  const [status, setStatus] = useState("");
  const [photoFailed, setPhotoFailed] = useState(false);
  const { can, user } = useApp();
  const [reports, setReports] = useState<AvailabilityReport[]>([]);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<AvailabilityReport | null>(null);
  const [blockedReport, setBlockedReport] = useState<AvailabilityReport | null>(null);

  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [completingId, setCompletingId] = useState<string | null>(null);
  const [assigningId, setAssigningId] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const canViewPhoto = can("documentos:leer") && can("documentos:descargar");
  const canManageTurns = can("viajes:leer") && (user.role === "ADMIN" || user.role === "SUPERVISOR");

  async function refresh() {
    setBusy(true); setError(null);
    try { setReports(await api<AvailabilityReport[]>("/public/availability/reports")); }
    catch (cause) { setError(cause); }
    finally { setLoading(false); setBusy(false); }
  }
  useEffect(() => { void refresh(); }, []);

  async function assignTurn(report: AvailabilityReport) {
    if (report.enPlanta !== true) { setBlockedReport(report); return; }
    setAssigningId(report.id); setError(null);
    try {
      await api<AvailabilityReport>(`/public/availability/reports/${report.id}/assign`, "POST");
      await refresh();
    } catch (cause) { setError(cause); }
    finally { setAssigningId(null); }
  }

  async function completeTurn(report: AvailabilityReport) {
    setCompletingId(report.id); setError(null);
    try {
      const result = await api<{ status: "COMPLETED"; completedAt: string }>(`/public/availability/reports/${report.id}/complete`, "POST");
      setReports(current => current.map(item => item.id === report.id ? { ...item, status: result.status, completedAt: result.completedAt } : item));
    } catch (cause) { setError(cause); }
    finally { setCompletingId(null); }
  }
  useEffect(() => {
    let active = true; let objectUrl: string | null = null;
    setPhotoFailed(false);
    if (!selected || !canViewPhoto || selected.documentId === "pending" || !selected.documentId) { setPhotoUrl(null); return () => { active = false; }; }
    setPhotoUrl(null);
    void authorizedBlob(`/documents/${selected.documentId}/download`)
      .then(blob => { const url = URL.createObjectURL(blob); if (!active) { URL.revokeObjectURL(url); return; } objectUrl = url; setPhotoUrl(url); })
      .catch(() => { if (active) setPhotoFailed(true); });
    return () => { active = false; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [selected?.id, canViewPhoto]);

  const visible = useMemo(() => {
    const term = query.trim().toLocaleLowerCase();
    return reports.filter(item => {
      if (status && item.status !== status) return false;
      return item.plate.toLocaleLowerCase().includes(term);
    });
  }, [reports, query, status]);

  async function review(item: AvailabilityReport) {
    setReviewing(true);
    setReviewError(null);
    try {
      const result = await api<{ reviewed: boolean }>(`/public/availability/reports/${item.id}/review`, "POST");
      setReports(rows => rows.map(row => row.id === item.id ? { ...row, reviewed: result.reviewed } : row));
      setSelected(current => current?.id === item.id ? null : current);
    } catch (cause) { setReviewError(cause); }
    finally { setReviewing(false); }
  }

  return <div className="stack">
    <PageHeader eyebrow="VIAJES" title="Datos ingresados"
      description="Reportes de disponibilidad enviados por los conductores."
      actions={<button type="button" className="button secondary" disabled={busy} onClick={() => void refresh()}>Actualizar</button>} />
    <ErrorMessage error={error} />
    <Card title="Reportes de disponibilidad" subtitle={`${visible.length} reportes`}>
      <div className="filters"><label className="search-input"><Search size={16} aria-hidden="true" /><input aria-label="Buscar reportes" type="search" placeholder="Turno, placa, conductor o factura" value={query} onChange={e => setQuery(e.target.value)} /></label>
        <select aria-label="Estado del turno" value={status} onChange={e => setStatus(e.target.value)}>
          <option value="">Todos los estados</option>
          {Object.entries(states).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
      </div>
      {loading ? <p className="muted small">Cargando reportes…</p> : visible.length ? <div className="table-wrap public-records-table-wrap">
        <table className="data-table public-records-table" aria-label="Reportes de disponibilidad">
          <thead><tr><th>Turno del día</th><th>Placa</th><th>Conductor</th><th>Ubicación</th><th>Estado de carga</th><th>Fecha de carga</th><th>Presencia en planta</th><th>Hora estimada de llegada</th><th>Estado del turno</th><th>ACCIONES</th><th>Fecha de envío</th><th>Evidencia</th><th>Estado</th><th aria-label="Informe" /></tr></thead>
          <tbody>{visible.map(item => <tr key={item.id}>
            <td><strong className="mono">{item.sequence}</strong></td><td>{item.plate}</td><td>{item.driverName}</td><td>{item.location}</td>
            <td>{item.loadStatus === "LLENO" ? "Lleno" : "Vacío"}</td><td>{item.loadingDate ? formatBusinessDate(item.loadingDate) : item.loadingWhen === "TODAY" ? "Fecha por confirmar · antes figuraba Hoy" : "Fecha por confirmar · antes figuraba Mañana"}</td>
            <td>{item.enPlanta == null ? <span className="plant-status plant-status--unknown">No registrado</span> : item.enPlanta ? <span className="plant-status plant-status--in">En planta</span> : <span className="plant-status plant-status--out">Fuera de planta</span>}</td><td>{item.horaEstimadaLlegada ?? "—"}</td>
            <td>{item.status === "WAITING" ? "En cola" : item.status === "CALLED" ? "Esperando datos del conductor" : item.status === "IN_ROUTE" ? "En ruta" : "Atendido"}</td>
            <td>{canManageTurns && item.status === "WAITING" ? item.enPlanta !== true ? <div className="public-turn-blocked">
              <span className="public-turn-blocked__tooltip" title={assignmentBlockedTooltip(item)}>
                <button type="button" className="button secondary public-turn-blocked__button" disabled title={assignmentBlockedTooltip(item)} aria-label="Esperando ingreso">Esperando ingreso</button>
              </span>
              <button type="button" className="report-link assignment-blocked-details" aria-label="Ver motivo del bloqueo" onClick={() => setBlockedReport(item)}><Info size={15} />Motivo</button>
              {item.loadingDate && item.loadingDate > businessToday() && <span className="muted small">Programado para {formatBusinessDate(item.loadingDate)}; no asignar antes</span>}
            </div> : item.loadingDate && item.loadingDate <= businessToday() ? <button type="button" className="button primary" disabled={Boolean(completingId) || Boolean(assigningId) || busy} onClick={() => void assignTurn(item)}>{assigningId === item.id ? "Asignando…" : `Asignar turno ${item.sequence}`}</button> : <span className="muted small">{item.loadingDate ? `Programado para ${formatBusinessDate(item.loadingDate)}; no asignar antes` : "Fecha de carga por confirmar; no asignable"}</span> : item.status === "IN_ROUTE" && canManageTurns ? <button type="button" className="button secondary" disabled={Boolean(completingId) || busy} onClick={() => void completeTurn(item)}>{completingId === item.id ? "Guardando…" : `Marcar atendido · Turno ${item.sequence}`}</button> : item.status === "COMPLETED" ? <span className="muted small">{item.completedAt ? dateTime(item.completedAt) : "Cerrado"}</span> : <span className="muted small">—</span>}</td>
            <td>{dateTime(item.createdAt)}</td>
            <td>{!canViewPhoto ? "Restringida" : item.documentId && item.documentId !== "pending" ? <span className="report-count"><ImageIcon size={15} />1 foto</span> : "Sin foto"}</td>
            <td>{reviewBadge(item.reviewed)}</td>
            <td>{canViewPhoto && <button type="button" className="report-link" disabled={busy || reviewing} onClick={() => { setReviewError(null); setSelected(item); }}>Ver informe <ChevronRight size={16} /></button>}</td>
          </tr>)}</tbody>
        </table>
      </div> : <EmptyState title="No hay reportes para mostrar" description={reports.length ? "Prueba con otra búsqueda." : "Los nuevos reportes enviados aparecerán aquí."} />}
    </Card>
    {selected && canViewPhoto && <Modal className="availability-detail" title="Detalle del informe" onClose={() => setSelected(null)}>
      <div className="report-line">
        <h3>{selected.invoiceNumber ? `Factura ${selected.invoiceNumber}` : "Factura sin registrar"}</h3>
        {reviewBadge(selected.reviewed)}
      </div>
      <dl className="report-data">
        <div><dt>Turno</dt><dd>{selected.sequence}</dd></div>
        <div><dt>Fecha de carga</dt><dd>{formatBusinessDate(selected.loadingDate)}</dd></div>
        <div><dt>Placa</dt><dd>{selected.plate}</dd></div>
        <div><dt>Conductor</dt><dd>{selected.driverName}</dd></div>
        <div><dt>Estado del turno</dt><dd>{states[selected.status]}</dd></div>
        <div><dt>Fecha de envío</dt><dd>{dateTime(selected.createdAt)}</dd></div>
      </dl>
      <div className="report-line">
        <strong>Foto de evidencia</strong>
        {photoUrl && !photoFailed && <a className="report-link" href={photoUrl} target="_blank" rel="noopener noreferrer">Abrir foto <ExternalLink size={14} /></a>}
      </div>
      <div className="report-image">
        {!selected.documentId || selected.documentId === "pending" ? <p>Foto no disponible.</p> : photoFailed ? <p role="alert">No se pudo cargar la foto de registro.</p> : photoUrl ?
          <img src={photoUrl} alt={`Evidencia del reporte ${selected.plate}`} onError={() => setPhotoFailed(true)} /> : <p role="status">Cargando evidencia…</p>}
      </div>
      <ErrorMessage error={reviewError} />
      {canManageTurns && !selected.reviewed && <footer>
        <button type="button" className="button primary" disabled={reviewing || !photoUrl || photoFailed} onClick={() => void review(selected)}>
          <CheckCircle2 size={17} /> {reviewing ? "Guardando…" : "Marcar como revisado"}
        </button>
      </footer>}
    </Modal>}
    {blockedReport && <Modal className="availability-detail assignment-blocked-modal" title="Asignación de turno bloqueada" onClose={() => setBlockedReport(null)}>
      <p role="alert" className="assignment-blocked-message">{assignmentBlockedMessage(blockedReport)}</p>
      <footer><button type="button" className="button secondary" onClick={() => setBlockedReport(null)}>Entendido</button></footer>
    </Modal>}
  </div>;
}
