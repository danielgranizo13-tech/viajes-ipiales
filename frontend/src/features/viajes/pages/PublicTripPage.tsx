import { useEffect, useRef, useState, type FormEvent } from "react";
import { CheckCircle2, MapPin } from "lucide-react";
import { api } from "../../../lib/api/client";
import { ErrorMessage, Field } from "../../../components/ui";

type Step =
  | "location"
  | "load"
  | "available"
  | "loadingWhen"
  | "plate"
  | "lookupPlate"
  | "driver"
  | "instruction"
  | "camera"
  | "done"
  | "closed";
type LoadStatus = "LLENO" | "VACIO";
type LoadingWhen = "TODAY" | "TOMORROW";
type AvailabilityReceipt = {
  id: string;
  turnNumber: number;
  plate: string;
  loadingWhenDisplay: string;
  loadingDate?: string;
  driverName: string;
  enPlanta?: boolean | null;
};
type DriverTurn = {
  id: string;
  sequence: number;
  plate: string;
  driverName: string;
  loadingWhen: LoadingWhen;
  loadingDate?: string | null;
  enPlanta?: boolean | null;
  status: "WAITING" | "CALLED" | "IN_ROUTE" | "COMPLETED";
  invoiceNumber: string | null;
};
type ActiveTurnLookup = { active: false } | ({ active: true } & DriverTurn);

function formatPlateInput(value: string) {
  const cleaned = value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 7);
  return cleaned.length > 3
    ? `${cleaned.slice(0, 3)}-${cleaned.slice(3)}`
    : cleaned;
}

function normalizePlate(value: string) {
  const match = value.toUpperCase().replace(/[^A-Z0-9]/g, "").match(/^([A-Z]{3})(\d{3,4})$/);
  return match ? `${match[1]}-${match[2].padStart(4, "0")}` : "";
}

function businessDateAfter(days: number) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Guayaquil", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  const part = (type: string) => Number(parts.find(item => item.type === type)!.value);
  const date = new Date(Date.UTC(part("year"), part("month") - 1, part("day") + days));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
}

function formatBusinessDate(value?: string | null, fallback = "") {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return fallback;
  const [year, month, day] = value.split("-").map(Number);
  return new Intl.DateTimeFormat("es-EC", { timeZone: "America/Guayaquil", weekday: "long", day: "numeric", month: "long" })
    .format(new Date(Date.UTC(year, month - 1, day, 12)));
}

const prompts: Record<Step, string> = {
  location: "¿Cuál es tu ubicación actual?",
  load: "¿Vas cargado o vacío?",
  available: "¿Estás disponible para reportarte?",
  loadingWhen: "¿Cuándo vas a cargar?",
  plate: "¿Cuál es la placa del vehículo?",
  lookupPlate: "Consulta tu turno con la placa",
  driver: "¿Cuál es tu nombre completo?",
  instruction: "¿El vehículo está en planta?",
  camera: "Toma una foto actual con la cámara para confirmar el reporte.",
  done: "Reporte confirmado",
  closed: "Gracias por informar. Buen viaje.",
};

export default function PublicTripPage() {
  const [step, setStep] = useState<Step>("location");
  const [lookupOnly, setLookupOnly] = useState(false);
  const [location, setLocation] = useState("");
  const [loadStatus, setLoadStatus] = useState<LoadStatus | null>(null);
  const [loadingWhen, setLoadingWhen] = useState<LoadingWhen | null>(null);
  const [loadingDate, setLoadingDate] = useState<string | null>(null);
  const [plate, setPlate] = useState("");
  const [driverName, setDriverName] = useState("");
  const [enPlanta, setEnPlanta] = useState<boolean | null>(null);
  const [estimatedArrival, setEstimatedArrival] = useState("");
  const [photo, setPhoto] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<AvailabilityReceipt | null>(null);
  const [driverTurn, setDriverTurn] = useState<DriverTurn | null>(null);
  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [dispatchBusy, setDispatchBusy] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<"environment" | "user">("environment");
  const [switchingCamera, setSwitchingCamera] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    if (!cameraOpen || !videoRef.current || !streamRef.current) return;
    videoRef.current.srcObject = streamRef.current;
    void videoRef.current.play().catch(() =>
      setCameraError("No se pudo iniciar la vista de cámara."),
    );
  }, [cameraOpen]);

  useEffect(() => {
    if (!photo) {
      setPhotoPreview(null);
      return;
    }
    const url = URL.createObjectURL(photo);
    setPhotoPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  useEffect(() => {
    const reportId = receipt?.id;
    if (step !== "done" || !reportId || driverTurn?.status === "COMPLETED") return;
    let active = true;
    async function refreshDriverTurn() {
      try {
        const latest = await api<DriverTurn>(`/public/availability/reports/${reportId}/status`);
        if (active) { setDriverTurn(latest); setError(null); }
      } catch (cause) {
        if (active) setError(cause);
      }
    }
    void refreshDriverTurn();
    const timer = window.setInterval(() => void refreshDriverTurn(), 4000);
    return () => { active = false; window.clearInterval(timer); };
  }, [step, receipt?.id, driverTurn?.status]);

  useEffect(
    () => () => {
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    },
    [],
  );

  function stopCamera() {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setCameraOpen(false);
  }

  async function openCamera() {
    setCameraError(null);
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error("Este navegador no permite abrir la cámara.");
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: facingMode } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraOpen(true);
      return true;
    } catch (cause) {
      setCameraError(
        cause instanceof Error && cause.name === "NotAllowedError"
          ? "Permite el acceso a la cámara para tomar la foto."
          : "No se pudo abrir la cámara. Revisa los permisos e inténtalo de nuevo.",
      );
      return false;
    }
  }

  async function beginCameraStep() {
    if (await openCamera()) setStep("camera");
  }

  async function switchCamera() {
    if (
      !streamRef.current ||
      switchingCamera ||
      !navigator.mediaDevices?.getUserMedia
    ) return;
    const previous = facingMode;
    const next = previous === "environment" ? "user" : "environment";
    setSwitchingCamera(true);
    setCameraError(null);
    streamRef.current.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    try {
      const nextStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: next } },
        audio: false,
      });
      streamRef.current = nextStream;
      setFacingMode(next);
      if (videoRef.current) {
        videoRef.current.srcObject = nextStream;
        await videoRef.current.play().catch(() => undefined);
      }
    } catch {
      try {
        const restoredStream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: previous } },
          audio: false,
        });
        streamRef.current = restoredStream;
        if (videoRef.current) {
          videoRef.current.srcObject = restoredStream;
          await videoRef.current.play().catch(() => undefined);
        }
        setCameraError("Esa cámara no está disponible. Se restauró la cámara anterior.");
      } catch {
        setCameraOpen(false);
        setCameraError("No se pudo abrir ninguna cámara. Revisa los permisos del dispositivo.");
      }
    } finally {
      setSwitchingCamera(false);
    }
  }

  function capturePhoto() {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) {
      setCameraError("Espera a que la cámara esté lista y vuelve a tomar la foto.");
      return;
    }
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, 1280 / video.videoWidth, 1280 / video.videoHeight);
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    canvas.getContext("2d")?.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob((blob) => {
      if (!blob) {
        setCameraError("No se pudo procesar la foto. Inténtalo de nuevo.");
        return;
      }
      if (blob.size > 300 * 1024) {
        setCameraError("La foto supera 300 KB. Acércate y vuelve a tomarla.");
        return;
      }
      setPhoto(new File([blob], `disponibilidad-${Date.now()}.jpg`, { type: "image/jpeg" }));
      setCameraError(null);
      stopCamera();
    }, "image/jpeg", 0.78);
  }

  async function submit() {
    if (!loadStatus || !loadingWhen || !loadingDate || !photo || enPlanta === null || (!enPlanta && !estimatedArrival) || busy) return;
    setBusy(true);
    setError(null);
    const form = new FormData();
    form.set("location", location.trim());
    form.set("loadStatus", loadStatus);
    form.set("available", "true");
    form.set("loadingWhen", loadingWhen);
    form.set("loadingDate", loadingDate);
    form.set("plate", normalizePlate(plate));
    form.set("driverName", driverName.trim());
    form.set("en_planta", String(enPlanta));
    if (!enPlanta) form.set("hora_estimada_llegada", estimatedArrival);
    form.set("photo", photo);
    try {
      const result = await api<AvailabilityReceipt>("/public/availability", "POST", form);
      localStorage.setItem("availabilityCheckInId", result.id);
      localStorage.setItem("availabilityCheckInPlate", result.plate);
      setReceipt({ ...result, loadingWhenDisplay: formatBusinessDate(result.loadingDate, result.loadingWhenDisplay) });
      setDriverTurn({ id: result.id, sequence: result.turnNumber, plate: result.plate, driverName: result.driverName, loadingWhen, loadingDate: result.loadingDate ?? loadingDate, enPlanta: result.enPlanta === undefined ? enPlanta : result.enPlanta, status: "WAITING", invoiceNumber: null });
      setStep("done");
    } catch (cause) {
      setError(cause);
    } finally {
      setBusy(false);
    }
  }

  function openTurnLookup() {
    setLookupOnly(true);
    setError(null);
    setStep("lookupPlate");
  }

  function continueLocation(event: FormEvent) {
    event.preventDefault();
    if (location.trim()) setStep("load");
  }

  async function continuePlate(event: FormEvent) {
    event.preventDefault();
    const standardizedPlate = normalizePlate(plate);
    if (!standardizedPlate) return;
    setPlate(standardizedPlate);
    setError(null);
    const savedId = localStorage.getItem("availabilityCheckInId");
    const savedPlate = localStorage.getItem("availabilityCheckInPlate");
    if (savedId && savedPlate === standardizedPlate) {
      setBusy(true);
      try {
        const turn = await api<DriverTurn>(`/public/availability/reports/${savedId}/status`);
        if (turn.status !== "COMPLETED") {
          setDriverTurn(turn);
          setReceipt({ id: turn.id, turnNumber: turn.sequence, plate: turn.plate, driverName: turn.driverName, loadingWhenDisplay: formatBusinessDate(turn.loadingDate, turn.loadingWhen === "TODAY" ? "Hoy" : "Mañana"), loadingDate: turn.loadingDate ?? undefined });
          setInvoiceNumber(turn.invoiceNumber ?? "");
          setStep("done");
          return;
        }
        localStorage.removeItem("availabilityCheckInId");
        localStorage.removeItem("availabilityCheckInPlate");
      } catch (cause) {
        setError(cause);
      } finally {
        setBusy(false);
      }
    }
    setStep("driver");
  }

  async function continueDriver(event: FormEvent) {
    event.preventDefault();
    if (!driverName.trim() || busy) return;
    setBusy(true);
    setError(null);
    try {
      const result = await api<ActiveTurnLookup>("/public/availability/reports/lookup-active", "POST", {
        plate: normalizePlate(plate),
        driverName: driverName.trim(),
      });
      if (result.active) {
        localStorage.setItem("availabilityCheckInId", result.id);
        localStorage.setItem("availabilityCheckInPlate", result.plate);
        setDriverTurn(result);
        setReceipt({ id: result.id, turnNumber: result.sequence, plate: result.plate, driverName: result.driverName, loadingWhenDisplay: formatBusinessDate(result.loadingDate, result.loadingWhen === "TODAY" ? "Hoy" : "Mañana"), loadingDate: result.loadingDate ?? undefined });
        setInvoiceNumber(result.invoiceNumber ?? "");
        setStep("done");
      } else if (lookupOnly) {
        setLookupOnly(false);
        setStep("location");
      } else {
        setEnPlanta(null);
        setEstimatedArrival("");
        setStep("instruction");
      }
    } catch (cause) {
      setError(cause);
    } finally {
      setBusy(false);
    }
  }

  async function saveDispatchDetails(event: FormEvent) {
    event.preventDefault();
    if (!receipt || driverTurn?.status !== "CALLED" || dispatchBusy || !invoiceNumber.trim()) return;
    setDispatchBusy(true);
    setError(null);
    try {
      const updated = await api<DriverTurn>(`/public/availability/reports/${receipt.id}/dispatch-details`, "POST", {
        invoiceNumber: invoiceNumber.trim(),
      });
      setDriverTurn({ ...updated, enPlanta: updated.enPlanta === undefined ? driverTurn?.enPlanta : updated.enPlanta });
    } catch (cause) {
      setError(cause);
    } finally {
      setDispatchBusy(false);
    }
  }

  const locationNotConfirmed = Boolean(receipt && driverTurn?.status !== "COMPLETED" && driverTurn?.enPlanta !== true);
  const visibleTurnNumber = driverTurn && !locationNotConfirmed ? driverTurn.sequence : null;

  return (
    <main className="public-trip-page">
      <section className="public-trip-card public-availability-card">
        <div className="public-trip-brand">
          <img className="brand-mark" src="/bearcargo.png" alt="" />
          <span>BearCargo<small>Disponibilidad y check-in</small></span>
        </div>
        <h1>{prompts[step]}</h1>
        <ErrorMessage error={error} />

        {step === "location" && (
          <form className="stack" onSubmit={continueLocation}>
            <Field label="Ubicación">
              <div className="public-location">
                <MapPin size={17} />
                <input autoFocus required value={location} onChange={(event) => setLocation(event.target.value)} placeholder="Ciudad o sector" />
              </div>
            </Field>
            <button className="button primary" disabled={!location.trim()}>Continuar</button>
            <button type="button" className="button secondary" onClick={openTurnLookup}>Ya tengo un turno</button>
          </form>
        )}

        {step === "load" && (
          <div className="stack" aria-label="Estado de carga">
            <button className="button primary" onClick={() => { setLoadStatus("LLENO"); setStep("available"); }}>Voy cargado</button>
            <button className="button secondary" onClick={() => { setLoadStatus("VACIO"); setStep("available"); }}>Voy vacío</button>
          </div>
        )}

        {step === "available" && (
          <div className="stack">
            <button className="button primary" onClick={() => setStep("loadingWhen")}>Sí, estoy disponible</button>
            <button className="button secondary" onClick={() => setStep("closed")}>No estoy disponible</button>
          </div>
        )}

        {step === "loadingWhen" && (
          <div className="stack public-availability-days">
            <button className="button primary" onClick={() => { setLoadingWhen("TODAY"); setLoadingDate(businessDateAfter(0)); setStep("plate"); }}>Hoy</button>
            <button className="button secondary" onClick={() => { setLoadingWhen("TOMORROW"); setLoadingDate(businessDateAfter(1)); setStep("plate"); }}>Mañana</button>
          </div>
        )}

        {(step === "plate" || step === "lookupPlate") && (
          <form className="stack" onSubmit={continuePlate}>
            <Field label="Placa">
              <input autoFocus required maxLength={8} value={plate} onChange={(event) => setPlate(formatPlateInput(event.target.value))} placeholder="IBA-456 o PBC-1234" />
            </Field>
            {plate && (
              <small aria-live="polite" className={normalizePlate(plate) ? "field-success" : "field-error"}>
                {normalizePlate(plate)
                  ? `Se guardará en sistema como: ${normalizePlate(plate)}`
                  : "Ingresa 3 letras y 3 o 4 números."}
              </small>
            )}
            <button className="button primary" disabled={busy || !normalizePlate(plate)}>{step === "lookupPlate" ? (busy ? "Buscando turno…" : "Buscar turno") : (busy ? "Buscando turno…" : "Continuar")}</button>
            {step === "lookupPlate" && <button type="button" className="button secondary" onClick={() => { setLookupOnly(false); setStep("location"); }}>Volver a solicitar turno</button>}
          </form>
        )}

        {step === "driver" && (
          <form className="stack" onSubmit={continueDriver}>
            <Field label="Placa">
              <input autoFocus required maxLength={8} value={plate} onChange={(event) => setPlate(formatPlateInput(event.target.value))} placeholder="IBA-456 o PBC-1234" />
            </Field>
            {plate && (
              <small aria-live="polite" className={normalizePlate(plate) ? "field-success" : "field-error"}>
                {normalizePlate(plate)
                  ? `Se guardará en sistema como: ${normalizePlate(plate)}`
                  : "Ingresa 3 letras y 3 o 4 números."}
              </small>
            )}
            <button className="button primary" disabled={busy || !normalizePlate(plate)}>{busy ? "Buscando turno…" : "Buscar turno"}</button>
            {step === "lookupPlate" && <button type="button" className="button secondary" onClick={() => { setLookupOnly(false); setStep("location"); }}>Volver a solicitar turno</button>}
          </form>
        )}

        {step === "instruction" && (
          <div className="stack">
            <p>{loadingWhen === "TOMORROW"
              ? "Tu turno está programado para mañana. Si aún no estás en planta, indica tu hora estimada de llegada; no necesitas reportarte hoy."
              : "Indica si ya estás en planta. Si aún no has llegado, escribe tu hora estimada de llegada."}</p>
            <div className="stack" role="group" aria-label="Ubicación en planta">
              <button type="button" className={enPlanta === true ? "button primary" : "button secondary"} onClick={() => { setEnPlanta(true); setEstimatedArrival(""); }}>En planta</button>
              <button type="button" className={enPlanta === false ? "button primary" : "button secondary"} onClick={() => setEnPlanta(false)}>No está en planta</button>
            </div>
            {enPlanta === false && <Field label="Hora estimada de llegada a planta"><input aria-label="Hora estimada de llegada a planta" type="time" required value={estimatedArrival} onChange={event => setEstimatedArrival(event.target.value)} /></Field>}
            {enPlanta === true && <button className="button primary" onClick={() => void beginCameraStep()}>Abrir cámara</button>}
            {enPlanta === false && estimatedArrival && <button className="button primary" onClick={() => void beginCameraStep()}>Abrir cámara</button>}
            {cameraError && <span role="alert" className="field-error">{cameraError}</span>}
          </div>
        )}

        {step === "camera" && (
          <div className="stack">
            {cameraOpen ? (
              <div className="public-camera">
                <video ref={videoRef} autoPlay playsInline aria-label="Vista previa de cámara" />
                <div className="public-camera-actions">
                  <button type="button" className="button primary" disabled={switchingCamera} onClick={capturePhoto}>Tomar foto</button>
                  <button type="button" className="button secondary" disabled={switchingCamera} onClick={() => void switchCamera()}>{switchingCamera ? "Cambiando cámara…" : "Cambiar cámara"}</button>
                  <button type="button" className="button secondary" disabled={switchingCamera} onClick={() => { stopCamera(); setStep("instruction"); }}>Cancelar</button>
                </div>
              </div>
            ) : photoPreview ? (
              <>
                <img className="public-camera-preview" src={photoPreview} alt="Foto actual capturada" />
                {error && <button type="button" className="button secondary" disabled={busy} onClick={() => { setError(null); setStep("plate"); }}>Corregir placa</button>}
                <button type="button" className="button secondary" disabled={busy} onClick={() => void openCamera()}>Volver a tomar foto</button>
                <button type="button" className="button primary" disabled={busy} onClick={() => void submit()}>{busy ? "Enviando…" : "Enviar reporte"}</button>
              </>
            ) : null}
            {cameraError && <span role="alert" className="field-error">{cameraError}</span>}
          </div>
        )}

        {step === "closed" && <p role="status">Gracias por informar. Buen viaje.</p>}

        {step === "done" && receipt && (
          <div className="stack public-trip-done-state">
            <div role="status" className={`public-trip-done public-availability-receipt ${locationNotConfirmed ? "is-location-pending" : visibleTurnNumber === null ? "is-assignment-pending" : ""}`}>
              {locationNotConfirmed ? <MapPin size={30} /> : <CheckCircle2 size={30} />}
              <strong>{visibleTurnNumber === null ? "Pendiente de asignación" : `Turno ${visibleTurnNumber}`}</strong>
              <span>Placa: {receipt.plate}</span>
              <span>Conductor: {receipt.driverName}</span>
              <span>Carga: {receipt.loadingWhenDisplay}</span>
            </div>
            {locationNotConfirmed && (
              <section className="public-location-warning" aria-labelledby="public-location-warning-title">
                <h2 id="public-location-warning-title">Estado: En seguimiento (Fuera de planta)</h2>
                <p>Tu unidad ({driverTurn?.plate ?? receipt.plate}) ya está registrada en cola. Aún no tienes turno asignado porque figuras fuera de planta. Siguiente paso: registra tu llegada (check-in) al ingresar a la planta para habilitar tu turno.</p>
                <p role="alert">Aún no puedes recibir turno porque te encuentras Fuera de planta. Acércate a la planta y confirma tu ingreso para entrar a asignación.</p>
              </section>
            )}
            {!locationNotConfirmed && driverTurn?.status === "WAITING" && <p role="status">Tu turno está en cola. Mantén esta página abierta; te avisaremos cuando te lo asignen.</p>}
            {!locationNotConfirmed && driverTurn?.status === "CALLED" && (
              <form className="stack" onSubmit={saveDispatchDetails}>
                <p>Te asignaron el turno. Registra la factura para continuar.</p>
                <Field label="Número de factura"><input autoFocus required maxLength={80} value={invoiceNumber} onChange={event => setInvoiceNumber(event.target.value)} placeholder="FAC-2026-00458" /></Field>
                <button type="submit" className="button primary" disabled={dispatchBusy || !invoiceNumber.trim()}>{dispatchBusy ? "Guardando…" : "Guardar factura"}</button>
              </form>
            )}
            {!locationNotConfirmed && driverTurn?.status === "IN_ROUTE" && (
              <div className="stack">
                <p role="status">Factura guardada. Continúa para registrar la entrega.</p>
                <a className="button primary public-delivery-button" href={`https://bearcargo-production.up.railway.app/?turno_id=${encodeURIComponent(receipt.id)}&placa=${encodeURIComponent(receipt.plate)}&conductor=${encodeURIComponent(driverTurn?.driverName ?? receipt.driverName)}&factura=${encodeURIComponent(driverTurn?.invoiceNumber ?? invoiceNumber)}#nuevo`}>Reportar Entrega</a>
              </div>
            )}
            {driverTurn?.status === "COMPLETED" && <p role="status">Este turno ya fue atendido.</p>}
          </div>
        )}
      </section>
    </main>
  );
}
