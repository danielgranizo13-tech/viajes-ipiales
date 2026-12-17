import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  KeyRound,
  ShieldCheck,

} from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { ErrorMessage, Field } from "../../../components/ui";
import { api, tokenKey } from "../../../lib/api/client";
import {
  finishSecuritySession,
  PasswordField,
  stepUpOptions,
} from "./security-utils";
import "../styles/security.css";

export default function RecuperarPage() {
  const location = useLocation();
  const [recoveryToken, setRecoveryToken] = useState(
    () => new URLSearchParams(window.location.hash.slice(1)).get("token") || "",
  );
  const resetMode = useRef(Boolean(recoveryToken));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [message, setMessage] = useState("");
  const [done, setDone] = useState(false);
  useEffect(() => {
    const incoming = new URLSearchParams(window.location.hash.slice(1)).get(
      "token",
    );
    if (incoming) {
      setRecoveryToken(incoming);
      resetMode.current = true;
      setDone(false);
      setError(null);
      setMessage("");
    }
    if (window.location.hash)
      window.history.replaceState(
        window.history.state,
        "",
        window.location.pathname + window.location.search,
      );
  }, [location.key, location.hash]);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || done) return;
    const form = event.currentTarget,
      fields = new FormData(form),
      capturedSession = sessionStorage.getItem(tokenKey);
    if (
      resetMode.current &&
      fields.get("newPassword") !== fields.get("confirmation")
    ) {
      setError(new Error("Las contraseñas nuevas no coinciden."));
      return;
    }
    setBusy(true);
    setError(null);
    setMessage("");
    try {
      if (resetMode.current) {
        if (!recoveryToken)
          throw new Error(
            "El enlace ya no está disponible. Solicita uno nuevo al administrador.",
          );
        await api(
          "/auth/recovery/reset",
          "POST",
          {
            token: recoveryToken,
            newPassword: String(fields.get("newPassword") || ""),
          },
          stepUpOptions,
        );
        setRecoveryToken("");
        form.reset();
        setDone(true);
        setMessage(
          "Tu contraseña fue actualizada y se cerraron tus sesiones anteriores. Puedes iniciar sesión con la nueva contraseña.",
        );
        finishSecuritySession(
          capturedSession,
          "Contraseña restablecida. Inicia sesión nuevamente.",
        );
      } else {
        const result = await api<{ message: string }>(
          "/auth/recovery/request",
          "POST",
          { email: String(fields.get("email") || "").trim() },
          stepUpOptions,
        );
        form.reset();
        setMessage(result.message);
      }
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="recovery-page">
      <header className="recovery-header">
        <Link to="/" className="brand">
          <img className="brand-mark" src="/bearcargo.png" alt="" />
          <span>
            BearCargo<small>Gestión de transporte</small>
          </span>
        </Link>
        <span className="badge gris">Recuperación de acceso</span>
      </header>
      <main className="recovery-main">
        <section className="recovery-card">
          <span className="recovery-icon">
            <KeyRound size={30} />
          </span>
          <p className="eyebrow">Seguridad de la cuenta</p>
          <h1>
            {resetMode.current
              ? "Restablecer contraseña"
              : "Recuperar tu acceso"}
          </h1>
          <p className="muted">
            {resetMode.current
              ? "Este enlace es de un solo uso y vence a los 30 minutos de su emisión."
              : "Registra tu solicitud y contacta al administrador para verificar tu identidad."}
          </p>
          <ErrorMessage error={error} />
          {message && (
            <div className="security-notice" role="status">
              <CheckCircle2 size={20} />
              <p>{message}</p>
            </div>
          )}
          {!done && (
            <form className="stack" onSubmit={submit}>
              <fieldset className="security-fieldset stack" disabled={busy}>
                {resetMode.current ? (
                  <>
                    <PasswordField
                      label="Nueva contraseña"
                      name="newPassword"
                      fresh
                      hint="Elige una contraseña de al menos 12 caracteres."
                    />
                    <PasswordField
                      label="Confirmar nueva contraseña"
                      name="confirmation"
                      fresh
                    />
                  </>
                ) : (
                  <Field label="Correo electrónico">
                    <input
                      name="email"
                      type="email"
                      autoComplete="email"
                      maxLength={254}
                      required
                      placeholder="usuario@empresa.com"
                    />
                  </Field>
                )}
                <button className="button primary" disabled={busy}>
                  {busy
                    ? "Procesando…"
                    : resetMode.current
                      ? "Guardar nueva contraseña"
                      : "Registrar solicitud"}
                </button>
              </fieldset>
            </form>
          )}
          <div className="security-guidance">
            <ShieldCheck size={22} />
            <p className="small">
              {resetMode.current
                ? "Si tu cuenta tiene verificación en dos pasos, seguirá activa. Si también perdiste el autenticador, el administrador debe verificar tu identidad para restablecerlo."
                : "El sistema no envía correos. Después de verificar tu identidad, el administrador te entregará personalmente un enlace temporal."}
            </p>
          </div>
          <Link className="security-link" to="/">
            <ArrowLeft size={16} />
            Volver al inicio de sesión
          </Link>
          {resetMode.current && !done && (
            <button
              type="button"
              className="button ghost"
              disabled={busy}
              onClick={() => {
                setRecoveryToken("");
                resetMode.current = false;
                setError(null);
                setMessage("");
              }}
            >
              Necesito otro enlace
            </button>
          )}
        </section>
      </main>
    </div>
  );
}
