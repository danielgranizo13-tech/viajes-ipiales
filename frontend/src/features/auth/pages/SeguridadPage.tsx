import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  KeyRound,
  LockKeyhole,
  Monitor,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  LogOut,
} from "lucide-react";
import { Link } from "react-router-dom";
import QRCode from "qrcode";
import { useApp } from "../../../app/context";
import {
  Card,
  EmptyState,
  ErrorMessage,
  Modal,
  PageHeader,
} from "../../../components/ui";
import { api, tokenKey } from "../../../lib/api/client";
import { dateTime, roleLabels } from "../../../lib/utils/format";
import {
  finishSecuritySession,
  PasswordField,
  stepUpOptions,
  TotpField,
  type SecuritySession,
  type SecurityStatus,
} from "./security-utils";
import "../styles/security.css";

type Setup = { secret: string; uri: string; expiresAt: string };
type Section = "all" | "password" | "totp" | "sessions";
type Action =
  | { kind: "setup" }
  | { kind: "disable" }
  | { kind: "revoke"; sessions: SecuritySession[] };
export default function SeguridadPage() {
  const { user, notify } = useApp();
  const [status, setStatus] = useState<SecurityStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [dialogError, setDialogError] = useState<unknown>(null);
  const [section, setSection] = useState<Section>("all");
  const [action, setAction] = useState<Action | null>(null);
  const [setup, setSetup] = useState<Setup | null>(null);
  const [qr, setQr] = useState("");
  const reload = useCallback(async () => {
    const result = await api<SecurityStatus>("/auth/security");
    setStatus(result);
  }, []);
  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError(null);
    setSetup(null);
    setQr("");
    setAction(null);
    void api<SecurityStatus>("/auth/security")
      .then((data) => {
        if (alive) setStatus(data);
      })
      .catch((err) => {
        if (alive) setError(err);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [user.id]);
  useEffect(() => {
    let alive = true;
    setQr("");
    if (!setup) return;
    void QRCode.toDataURL(setup.uri, {
      width: 210,
      margin: 2,
      errorCorrectionLevel: "M",
    })
      .then((value) => {
        if (alive) setQr(value);
      })
      .catch(() => {
        if (alive)
          setError(
            new Error("No se pudo generar el QR. Puedes usar la clave manual."),
          );
      });
    const timer = window.setTimeout(
      () => {
        setSetup(null);
        setQr("");
        setStatus((current) =>
          current ? { ...current, pendingSetupExpiresAt: null } : current,
        );
        setError(
          new Error(
            "La configuración de dos pasos venció. Inicia una nueva configuración.",
          ),
        );
      },
      Math.max(0, Date.parse(setup.expiresAt) - Date.now()),
    );
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [setup]);
  const open = (next: Action) => {
    setDialogError(null);
    setAction(next);
  };
  const syncAfterSave = async () => {
    try {
      await reload();
    } catch {
      setError(
        new Error(
          "El cambio se guardó, pero no se pudo actualizar la lista. Actualiza esta página antes de repetir la operación.",
        ),
      );
    }
  };

  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !status) return;
    const form = event.currentTarget,
      fields = new FormData(form);
    const newPassword = String(fields.get("newPassword") || "");
    if (newPassword !== fields.get("confirmation")) {
      setError(new Error("Las contraseñas nuevas no coinciden."));
      return;
    }
    const token = sessionStorage.getItem(tokenKey);
    setBusy(true);
    setError(null);
    try {
      await api(
        "/auth/password",
        "POST",
        {
          currentPassword: String(fields.get("currentPassword") || ""),
          newPassword,
          ...(status.totpEnabled
            ? { code: String(fields.get("code") || "") }
            : {}),
        },
        stepUpOptions,
      );
      form.reset();
      setSetup(null);
      setQr("");
      finishSecuritySession(
        token,
        "Contraseña actualizada. Inicia sesión con tu nueva contraseña.",
      );
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }
  async function submitAction(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !action) return;
    const form = event.currentTarget,
      fields = new FormData(form),
      token = sessionStorage.getItem(tokenKey),
      current = action;
    setBusy(true);
    setDialogError(null);
    try {
      if (current.kind === "setup") {
        const result = await api<Setup>(
          "/auth/totp/setup",
          "POST",
          { password: String(fields.get("password") || "") },
          stepUpOptions,
        );
        setSetup(result);
        setSection("totp");
        setAction(null);
        form.reset();
        await syncAfterSave();
      } else if (current.kind === "disable") {
        await api(
          "/auth/totp/disable",
          "POST",
          {
            password: String(fields.get("password") || ""),
            code: String(fields.get("code") || ""),
          },
          stepUpOptions,
        );
        form.reset();
        setAction(null);
        setSetup(null);
        setQr("");
        finishSecuritySession(
          token,
          "Verificación en dos pasos desactivada. Inicia sesión nuevamente.",
        );
      } else {
        const results = await Promise.allSettled(
          current.sessions.map((session) =>
            api(`/auth/sessions/${encodeURIComponent(session.id)}`, "DELETE"),
          ),
        );
        const currentIndex = current.sessions.findIndex(
          (session) => session.current,
        );
        if (
          currentIndex >= 0 &&
          results[currentIndex]?.status === "fulfilled"
        ) {
          setAction(null);
          finishSecuritySession(token, "Cerraste la sesión de este equipo.");
          return;
        }
        setAction(null);
        await syncAfterSave();
        const failed = results.filter(
          (result) => result.status === "rejected",
        ).length;
        if (failed)
          setError(
            new Error(
              `${results.length - failed} sesiones cerradas; ${failed} no pudieron revocarse. Actualiza la lista antes de reintentar.`,
            ),
          );
        else
          notify(
            current.sessions.length === 1
              ? "Sesión revocada."
              : "Las otras sesiones fueron revocadas.",
          );
      }
    } catch (err) {
      setDialogError(err);
    } finally {
      form.reset();
      setBusy(false);
    }
  }
  async function confirmTotp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !setup) return;
    const form = event.currentTarget,
      token = sessionStorage.getItem(tokenKey),
      code = String(new FormData(form).get("code") || "");
    setBusy(true);
    setError(null);
    try {
      await api("/auth/totp/confirm", "POST", { code }, stepUpOptions);
      form.reset();
      setSetup(null);
      setQr("");
      finishSecuritySession(
        token,
        "Verificación en dos pasos activada. Inicia sesión con el próximo código de tu autenticador.",
      );
    } catch (err) {
      setError(err);
    } finally {
      form.reset();
      setBusy(false);
    }
  }
  async function cancelSetup() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await api("/auth/totp/setup", "DELETE");
      setSetup(null);
      setQr("");
      await syncAfterSave();
      notify("Configuración pendiente cancelada.");
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }
  const others = status?.sessions.filter((session) => !session.current) || [];
  return (
    <div className="stack security-page">
      <div className="security-heading">
        <PageHeader
          eyebrow="Mi cuenta · Control de acceso"
          title="Seguridad de la cuenta"
          description="Administra tu contraseña, verificación en dos pasos y sesiones activas."
        />
        <div className="security-profile">
          <span className="security-avatar">
            <ShieldCheck size={26} />
          </span>
          <div>
            <strong>{user.name}</strong>
            <p className="small muted">{roleLabels[user.role]}</p>
            <p className="small security-wrap">{user.email}</p>
          </div>
        </div>
      </div>
      <nav className="security-tabs" aria-label="Secciones de seguridad">
        {(
          [
            { id: "all", label: "Vista general", Icon: ShieldCheck },
            { id: "password", label: "Contraseña", Icon: KeyRound },
            { id: "totp", label: "Dos pasos", Icon: Smartphone },
            {
              id: "sessions",
              label: `Sesiones${status ? ` (${status.sessions.length})` : ""}`,
              Icon: Monitor,
            },
          ] as const
        ).map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            aria-pressed={section === id}
            className={section === id ? "active" : ""}
            onClick={() => setSection(id)}
          >
            <Icon size={17} />
            {label}
          </button>
        ))}
      </nav>
      <ErrorMessage error={error} />
      {loading ? (
        <p role="status">Cargando la seguridad de tu cuenta…</p>
      ) : !status ? (
        <button
          className="button secondary"
          onClick={() => {
            setLoading(true);
            setError(null);
            void reload()
              .catch(setError)
              .finally(() => setLoading(false));
          }}
        >
          <RefreshCw size={16} />
          Reintentar
        </button>
      ) : (
        <div
          className={`security-grid ${section !== "all" ? "security-single" : ""}`}
        >
          {(section === "all" || section === "password") && (
            <div className="stack">
              <Card
                title="Cambio de contraseña"
                subtitle="Usa una contraseña única de al menos 12 caracteres."
              >
                <form className="stack" onSubmit={changePassword}>
                  <fieldset disabled={busy} className="security-fieldset stack">
                    <PasswordField
                      label="Contraseña actual"
                      name="currentPassword"
                    />
                    <PasswordField
                      label="Nueva contraseña"
                      name="newPassword"
                      fresh
                      hint="Entre 12 y 200 caracteres. Puede incluir una frase que puedas recordar."
                    />
                    <PasswordField
                      label="Confirmar nueva contraseña"
                      name="confirmation"
                      fresh
                    />
                    {status.totpEnabled && <TotpField />}
                    <p className="security-notice">
                      <LockKeyhole size={18} />
                      Al guardar se cerrarán todas tus sesiones, incluida esta.
                    </p>
                    <button className="button primary" disabled={busy}>
                      <KeyRound size={17} />
                      {busy ? "Procesando…" : "Actualizar contraseña"}
                    </button>
                  </fieldset>
                </form>
                <Link className="security-link" to="/recuperar">
                  Olvidé mi contraseña
                </Link>
              </Card>
              <div className="security-guidance">
                <ShieldCheck size={21} />
                <div>
                  <strong>Control de tus accesos</strong>
                  <p className="small">
                    Los cambios de seguridad quedan registrados. Si pierdes tu
                    contraseña o autenticador, contacta al administrador para
                    verificar tu identidad.
                  </p>
                </div>
              </div>
            </div>
          )}
          <div className="stack">
            {(section === "all" || section === "totp") && (
              <Card
                title="Verificación en dos pasos"
                subtitle="Un código de tu aplicación autenticadora además de tu contraseña."
                action={
                  <span
                    className={`badge ${status.totpEnabled ? "verde" : "gris"}`}
                  >
                    {status.totpEnabled ? "Activada" : "Sin activar"}
                  </span>
                }
              >
                {setup ? (
                  <div className="stack">
                    <div className="security-totp-grid">
                      <section className="security-totp-step">
                        <h3>
                          <span>1</span>Escanea el código QR
                        </h3>
                        {qr ? (
                          <img
                            className="security-qr"
                            src={qr}
                            alt="Código QR para configurar tu autenticador"
                            width={210}
                            height={210}
                          />
                        ) : (
                          <p role="status">Preparando QR local…</p>
                        )}
                        <p className="small muted">
                          También puedes introducir esta clave manualmente:
                        </p>
                        <code className="security-secret">{setup.secret}</code>
                        <p className="small muted">
                          Disponible hasta {dateTime(setup.expiresAt)}.
                        </p>
                      </section>
                      <section className="security-totp-step">
                        <h3>
                          <span>2</span>Confirma la configuración
                        </h3>
                        <p className="small muted">
                          Introduce un código de la cuenta que acabas de añadir.
                          Al confirmar, se cerrarán tus sesiones.
                        </p>
                        <form className="stack" onSubmit={confirmTotp}>
                          <fieldset
                            disabled={busy}
                            className="security-fieldset stack"
                          >
                            <TotpField />
                            <button className="button primary" disabled={busy}>
                              Verificar y activar
                            </button>
                          </fieldset>
                        </form>
                      </section>
                    </div>
                    <button
                      className="button secondary"
                      disabled={busy}
                      onClick={cancelSetup}
                    >
                      Cancelar configuración
                    </button>
                  </div>
                ) : status.totpEnabled ? (
                  <div className="stack">
                    <p className="security-notice">
                      <ShieldCheck size={20} />
                      Tu cuenta requiere un código al iniciar sesión.
                    </p>
                    <p className="small muted">
                      Para desactivar la verificación debes confirmar tu
                      contraseña y un código nuevo del autenticador.
                    </p>
                    <button
                      className="button danger"
                      disabled={busy}
                      onClick={() => open({ kind: "disable" })}
                    >
                      Desactivar verificación en dos pasos
                    </button>
                  </div>
                ) : (
                  <div className="stack">
                    <p>
                      Configura una aplicación compatible con TOTP. El QR se
                      genera en tu equipo y la clave sólo aparece durante la
                      configuración.
                    </p>
                    {status.pendingSetupExpiresAt && (
                      <p className="security-notice">
                        Hay una configuración pendiente. Puedes cancelarla o
                        generar una nueva clave.
                      </p>
                    )}
                    <button
                      className="button primary"
                      disabled={busy}
                      onClick={() => open({ kind: "setup" })}
                    >
                      <Smartphone size={17} />
                      Configurar dos pasos
                    </button>
                    {status.pendingSetupExpiresAt && (
                      <button
                        className="button secondary"
                        disabled={busy}
                        onClick={cancelSetup}
                      >
                        Cancelar configuración pendiente
                      </button>
                    )}
                  </div>
                )}
              </Card>
            )}
            {(section === "all" || section === "sessions") && (
              <Card
                title="Sesiones activas"
                subtitle="Accesos vigentes a tu cuenta. Horarios de Ecuador."
                action={
                  <button
                    className="button ghost"
                    disabled={busy || !others.length}
                    onClick={() => open({ kind: "revoke", sessions: others })}
                  >
                    Cerrar las otras sesiones
                  </button>
                }
              >
                <div className="security-sessions">
                  {status.sessions.length ? (
                    status.sessions.map((session) => (
                      <article
                        className={`security-session ${session.current ? "current" : ""}`}
                        key={session.id}
                      >
                        <Monitor size={22} />
                        <div>
                          <strong>
                            {session.current ? "Esta sesión" : "Otra sesión"}
                          </strong>
                          {session.current && (
                            <span className="badge verde">Equipo actual</span>
                          )}
                          <p className="small">
                            Inicio: {dateTime(session.createdAt)}
                          </p>
                          <p className="small muted">
                            Vence: {dateTime(session.expiresAt)}
                          </p>
                          <p className="small mono security-wrap">
                            IP: {session.ip}
                          </p>
                        </div>
                        <button
                          className="button ghost"
                          disabled={busy}
                          onClick={() =>
                            open({ kind: "revoke", sessions: [session] })
                          }
                        >
                          <LogOut size={16} />
                          Cerrar sesión
                        </button>
                      </article>
                    ))
                  ) : (
                    <EmptyState title="No hay sesiones vigentes para mostrar" />
                  )}
                </div>
              </Card>
            )}
          </div>
        </div>
      )}
      {action && (
        <Modal
          title={
            action.kind === "setup"
              ? "Configurar verificación en dos pasos"
              : action.kind === "disable"
                ? "Desactivar verificación en dos pasos"
                : action.sessions.length > 1
                  ? "Cerrar las otras sesiones"
                  : "Cerrar sesión"
          }
          onClose={() => {
            if (!busy) {
              setAction(null);
              setDialogError(null);
            }
          }}
        >
          <form className="stack" onSubmit={submitAction}>
            <ErrorMessage error={dialogError} />
            <fieldset className="security-fieldset stack" disabled={busy}>
              {action.kind === "revoke" ? (
                <p>
                  {action.sessions.some((session) => session.current)
                    ? "Cerrarás el acceso de este equipo y volverás a la pantalla de inicio de sesión."
                    : `Se cerrarán ${action.sessions.length} sesiones. Deberán iniciar sesión nuevamente para continuar.`}
                </p>
              ) : (
                <>
                  <p className="muted">Confirma tu identidad para continuar.</p>
                  <PasswordField
                    label="Contraseña de confirmación"
                    name="password"
                  />
                  {action.kind === "disable" && <TotpField />}
                </>
              )}
              <div className="form-actions">
                <button
                  className="button secondary"
                  type="button"
                  disabled={busy}
                  onClick={() => setAction(null)}
                >
                  Cancelar
                </button>
                <button
                  className={`button ${action.kind === "setup" ? "primary" : "danger"}`}
                  disabled={busy}
                >
                  {busy
                    ? "Procesando…"
                    : action.kind === "setup"
                      ? "Generar configuración"
                      : "Confirmar"}
                </button>
              </div>
            </fieldset>
          </form>
        </Modal>
      )}
    </div>
  );
}
