import { useEffect, useRef, useState, type FormEvent } from "react";
import { Copy, KeyRound, ShieldOff } from "lucide-react";
import { useApp } from "../../../app/context";
import { ErrorMessage, Field, Modal } from "../../../components/ui";
import { api, tokenKey } from "../../../lib/api/client";
import { dateTime } from "../../../lib/utils/format";
import type { User } from "../../../types";
import {
  finishSecuritySession,
  PasswordField,
  stepUpOptions,
  TotpField,
  type SecurityStatus,
} from "../../auth/pages/security-utils";
import "../../auth/styles/security.css";

type Mode = "recovery" | "totp";
export default function AccountSecurityActions({ target }: { target: User }) {
  const { user, can, notify } = useApp();
  const [mode, setMode] = useState<Mode | null>(null);
  const [security, setSecurity] = useState<SecurityStatus | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [issued, setIssued] = useState<{
    url: string;
    expiresAt: string;
  } | null>(null);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  if (!can("usuarios:editar") || target.active === false) return null;
  async function loadSecurity() {
    setLoading(true);
    setError(null);
    try {
      const result = await api<SecurityStatus>("/auth/security");
      if (alive.current) setSecurity(result);
    } catch (err) {
      if (alive.current) setError(err);
    } finally {
      if (alive.current) setLoading(false);
    }
  }
  function open(next: Mode) {
    setError(null);
    setIssued(null);
    setSecurity(null);
    setMode(next);
    if (next === "totp") void loadSecurity();
  }
  function close() {
    if (!busy) {
      setMode(null);
      setIssued(null);
      setError(null);
    }
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !mode || !can("usuarios:editar")) return;
    const form = event.currentTarget,
      fields = new FormData(form),
      capturedToken = sessionStorage.getItem(tokenKey);
    if (fields.get("identityChecked") !== "on") {
      setError(new Error("Debes confirmar la verificación de identidad."));
      return;
    }
    if (mode === "totp" && !security) return;
    setBusy(true);
    setError(null);
    try {
      if (mode === "recovery") {
        const response = await api<{ recoveryPath: string; expiresAt: string }>(
          `/users/${encodeURIComponent(target.id)}/recovery`,
          "POST",
          { motivo: String(fields.get("motivo") || "").trim() },
        );
        const url = new URL(response.recoveryPath, window.location.origin);
        if (
          url.origin !== window.location.origin ||
          url.pathname !== "/recuperar" ||
          !new URLSearchParams(url.hash.slice(1)).get("token")
        )
          throw new Error(
            "El enlace fue generado, pero su formato no es válido. Consulta al administrador del sistema antes de repetir la operación.",
          );
        if (alive.current)
          setIssued({ url: url.href, expiresAt: response.expiresAt });
      } else {
        await api(
          `/users/${encodeURIComponent(target.id)}/totp/reset`,
          "POST",
          {
            motivo: String(fields.get("motivo") || "").trim(),
            currentPassword: String(fields.get("currentPassword") || ""),
            ...(security?.totpEnabled
              ? { code: String(fields.get("code") || "") }
              : {}),
          },
          stepUpOptions,
        );
        form.reset();
        if (alive.current) {
          setMode(null);
          setIssued(null);
        }
        if (target.id === user.id)
          finishSecuritySession(
            capturedToken,
            "Tu autenticador fue restablecido. Inicia sesión nuevamente.",
          );
        else
          notify(
            "Autenticador restablecido. Las sesiones de esa cuenta fueron revocadas.",
          );
      }
    } catch (err) {
      if (alive.current) setError(err);
    } finally {
      form.reset();
      if (alive.current) setBusy(false);
    }
  }
  async function copyLink() {
    if (!issued) return;
    try {
      await navigator.clipboard.writeText(issued.url);
      notify("Enlace copiado para su entrega manual.");
    } catch {
      setError(
        new Error(
          "No se pudo copiar automáticamente. Selecciona y copia el enlace del campo.",
        ),
      );
    }
  }
  return (
    <div className="security-admin-actions">
      <button
        type="button"
        className="button secondary"
        onClick={() => open("recovery")}
      >
        <KeyRound size={16} />
        Generar enlace de recuperación
      </button>
      <button
        type="button"
        className="button ghost"
        onClick={() => open("totp")}
      >
        <ShieldOff size={16} />
        Restablecer autenticador
      </button>
      {mode && (
        <Modal
          title={
            mode === "recovery"
              ? "Recuperación de contraseña"
              : "Restablecer autenticador de la cuenta"
          }
          onClose={close}
        >
          <div className="stack">
            <p>
              <strong>{target.name}</strong>
              <br />
              <span className="muted security-wrap">{target.email}</span>
            </p>
            <ErrorMessage error={error} />
            {issued ? (
              <>
                <p className="security-notice">
                  Entrega este enlace por un canal seguro a la persona cuya
                  identidad verificaste. No se ha enviado ningún correo.
                </p>
                <Field
                  label="Enlace de recuperación"
                  hint={`Un solo uso. Vence: ${dateTime(issued.expiresAt)}.`}
                >
                  <textarea
                    aria-label="Enlace de recuperación"
                    className="security-recovery-link"
                    readOnly
                    value={issued.url}
                    onFocus={(event) => event.currentTarget.select()}
                  />
                </Field>
                <div className="form-actions">
                  <button
                    type="button"
                    className="button secondary"
                    onClick={close}
                  >
                    Cerrar y ocultar enlace
                  </button>
                  <button
                    type="button"
                    className="button primary"
                    onClick={copyLink}
                  >
                    <Copy size={16} />
                    Copiar enlace
                  </button>
                </div>
              </>
            ) : loading ? (
              <p role="status">Comprobando la seguridad de tu cuenta…</p>
            ) : mode === "totp" && !security ? (
              <button
                className="button secondary"
                onClick={() => void loadSecurity()}
              >
                Reintentar comprobación
              </button>
            ) : (
              <form className="stack" onSubmit={submit}>
                <fieldset disabled={busy} className="security-fieldset stack">
                  <p className="small muted">
                    {mode === "recovery"
                      ? "Verifica la identidad antes de generar el enlace. El enlace vence en 30 minutos y reemplaza cualquier enlace anterior sin utilizar."
                      : "Esta acción elimina el autenticador y cierra las sesiones de la cuenta seleccionada. La persona deberá configurar nuevamente sus dos pasos."}
                  </p>
                  <Field
                    label="Motivo de la intervención"
                    hint="Entre 10 y 500 caracteres. No incluyas contraseñas ni códigos."
                  >
                    <textarea
                      aria-label="Motivo de la intervención"
                      name="motivo"
                      required
                      minLength={10}
                      maxLength={500}
                      rows={3}
                    />
                  </Field>
                  <label className="security-identity-check">
                    <input type="checkbox" name="identityChecked" required />
                    <span>
                      Verifiqué la identidad de esta persona por un canal
                      independiente.
                    </span>
                  </label>
                  {mode === "totp" && (
                    <>
                      <PasswordField
                        label="Tu contraseña de administrador"
                        name="currentPassword"
                      />
                      {security?.totpEnabled && (
                        <TotpField label="Código de tu autenticador de administrador" />
                      )}
                    </>
                  )}
                  <div className="form-actions">
                    <button
                      type="button"
                      className="button secondary"
                      disabled={busy}
                      onClick={close}
                    >
                      Cancelar
                    </button>
                    <button
                      className={`button ${mode === "totp" ? "danger" : "primary"}`}
                      disabled={busy}
                    >
                      {busy
                        ? "Procesando…"
                        : mode === "recovery"
                          ? "Generar enlace"
                          : "Confirmar restablecimiento"}
                    </button>
                  </div>
                </fieldset>
              </form>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}
