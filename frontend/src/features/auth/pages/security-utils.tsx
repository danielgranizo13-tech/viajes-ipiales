import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Field } from "../../../components/ui";
import { tokenKey } from "../../../lib/api/client";

export interface SecuritySession {
  id: string;
  createdAt: string;
  expiresAt: string;
  ip: string;
  current: boolean;
}
export interface SecurityStatus {
  totpEnabled: boolean;
  pendingSetupExpiresAt: string | null;
  sessions: SecuritySession[];
}
export const stepUpOptions = { keepSessionOnUnauthorized: true };
export function finishSecuritySession(
  expectedToken: string | null,
  message: string,
) {
  if (expectedToken !== sessionStorage.getItem(tokenKey)) return;
  sessionStorage.removeItem(tokenKey);
  window.dispatchEvent(
    new CustomEvent("session-expired", { detail: { message } }),
  );
}
export function PasswordField({
  label,
  name,
  fresh = false,
  hint,
}: {
  label: string;
  name: string;
  fresh?: boolean;
  hint?: string;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <Field label={label} hint={hint}>
      <span className="password-input">
        <input
          aria-label={label}
          name={name}
          type={visible ? "text" : "password"}
          required
          minLength={fresh ? 12 : 1}
          maxLength={200}
          autoComplete={fresh ? "new-password" : "current-password"}
        />
        <button
          className="icon-button"
          type="button"
          aria-label={`${visible ? "Ocultar" : "Mostrar"} ${label.toLowerCase()}`}
          aria-pressed={visible}
          onClick={() => setVisible(!visible)}
        >
          {visible ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      </span>
    </Field>
  );
}
export function TotpField({
  label = "Código del autenticador",
  required = true,
}: {
  label?: string;
  required?: boolean;
}) {
  return (
    <Field
      label={label}
      hint="Seis dígitos. Usa un código que todavía no hayas utilizado."
    >
      <input
        aria-label={label}
        className="security-code"
        name="code"
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9]{6}"
        minLength={6}
        maxLength={6}
        required={required}
        placeholder="000000"
      />
    </Field>
  );
}
