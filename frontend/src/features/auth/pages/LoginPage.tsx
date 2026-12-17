import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  LockKeyhole,
  Route,
  Truck,
} from "lucide-react";
import { ErrorMessage, Field } from "../../../components/ui";
import type { LoginChallenge } from "../../../types";

export default function LoginPage({
  onLogin,
  onTotp,
  notice,
}: {
  onLogin: (
    email: string,
    password: string,
  ) => Promise<LoginChallenge | undefined>;
  onTotp: (challengeToken: string, code: string) => Promise<void>;
  notice?: string;
}) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [challenge, setChallenge] = useState<LoginChallenge | null>(null);
  const [code, setCode] = useState("");
  async function submit(e: FormEvent) {
    e.preventDefault();
    setPending(true);
    setError(null);
    try {
      if (challenge) await onTotp(challenge.challengeToken, code.trim());
      else {
        const result = await onLogin(email.trim(), password);
        if (result) {
          setChallenge(result);
          setPassword("");
        }
      }
    } catch (err) {
      setError(err);
    } finally {
      setPending(false);
    }
  }
  return (
    <div className="login-page">
      <header className="login-header">
        <a href="/" className="brand">
          <img className="brand-mark" src="/bearcargo.png" alt="" />
          <span>
            BearCargo<small>Gestión de transporte</small>
          </span>
        </a>
        <span className="badge gris">Entorno local</span>
      </header>
      <main className="login-main">
        <div className="login-card">
          <section className="login-form-panel">
            <div>
              <p className="eyebrow blue">CONTROL DE ACCESO</p>
              <h1>Acceso a operaciones</h1>
              <p className="muted">
                Tu flota, tus viajes y tu equipo.
                <br />
                Todo en un mismo lugar.
              </p>
            </div>
            {notice && (
              <p className="info-note" role="status">
                {notice}
              </p>
            )}
            <Link to="/recuperar" className="security-link">
              ¿Olvidaste tu contraseña?
            </Link>
            <form onSubmit={submit} className="stack">
              {!challenge ? (
                <>
                  <Field label="Correo electrónico">
                    <input
                      type="email"
                      autoComplete="username"
                      placeholder="usuario@empresa.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                      disabled={pending}
                    />
                  </Field>
                  <Field label="Contraseña">
                    <span className="password-input">
                      <input
                        type={visible ? "text" : "password"}
                        autoComplete="current-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        required
                        disabled={pending}
                      />
                      <button
                        className="icon-button"
                        type="button"
                        aria-label={
                          visible ? "Ocultar contraseña" : "Mostrar contraseña"
                        }
                        aria-pressed={visible}
                        onClick={() => setVisible(!visible)}
                      >
                        {visible ? <EyeOff size={18} /> : <Eye size={18} />}
                      </button>
                    </span>
                  </Field>
                </>
              ) : (
                <>
                  <p className="info-note">
                    Introduce el código de seis dígitos de tu aplicación de
                    autenticación para completar el acceso.
                  </p>
                  <Field label="Código de autenticación">
                    <input
                      value={code}
                      onChange={(event) =>
                        setCode(event.target.value.replace(/\D/g, ""))
                      }
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      pattern="[0-9]{6}"
                      required
                      minLength={6}
                      maxLength={6}
                      disabled={pending}
                      autoFocus
                    />
                  </Field>
                </>
              )}
              <ErrorMessage error={error} />
              <button className="button primary wide" disabled={pending}>
                {pending
                  ? "Iniciando sesión…"
                  : challenge
                    ? "Verificar y acceder"
                    : "Ingresar a la plataforma"}
                <ArrowRight size={18} />
              </button>
              {challenge && (
                <button
                  type="button"
                  className="button secondary"
                  disabled={pending}
                  onClick={() => {
                    setChallenge(null);
                    setCode("");
                    setError(null);
                  }}
                >
                  Volver al correo y contraseña
                </button>
              )}
            </form>
            <p className="login-security">
              <LockKeyhole size={16} /> El acceso se adapta al rol asignado a tu
              cuenta.
            </p>
          </section>
          <aside className="login-story">
            <span className="story-tag">
              <Route size={16} /> Ipiales
            </span>
            <h2>
              Una vista clara.
              <br />
              Cada viaje bajo control.
            </h2>
            <p>
              Planifica la salida, registra cada etapa y conoce cuándo podrás
              volver a asignar tu flota.
            </p>
            <div className="journey-illustration" aria-hidden="true">
              <div className="journey-point">
                <span />
                <small>Salida</small>
              </div>
              <div className="journey-line" />
              <Truck size={38} />
              <div className="journey-line" />
              <div className="journey-point">
                <span />
                <small>Regreso</small>
              </div>
            </div>
            <div className="story-features">
              <p>
                <CheckCircle2 size={20} />
                <span>
                  <strong>Disponibilidad confirmada</strong>
                  <small>Verde cuando el vehículo está libre.</small>
                </span>
              </p>
              <p>
                <Clock size={20} />
                <span>
                  <strong>Planificación con semáforo</strong>
                  <small>Anticipa retornos según el ciclo de cada ruta.</small>
                </span>
              </p>
              <p>
                <LockKeyhole size={20} />
                <span>
                  <strong>Responsabilidades claras</strong>
                  <small>Administrador, supervisor, contador y gerencia.</small>
                </span>
              </p>
            </div>
          </aside>
        </div>
      </main>
      <footer className="login-footer">
        BearCargo · Operaciones de transporte · Ipiales
      </footer>
    </div>
  );
}
