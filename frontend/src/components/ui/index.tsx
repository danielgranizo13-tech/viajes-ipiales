import { useEffect, useRef, type ReactNode } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  HelpCircle,
  X,
  Inbox,
} from "lucide-react";
import type { AvailabilityRow, Stage } from "../../types";
import { stageLabels } from "../../lib/utils/format";
import { ApiError } from "../../lib/api/client";
export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <header className="page-heading">
      <div>
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h1>{title}</h1>
        {description && <p className="muted">{description}</p>}
      </div>
      {actions && <div className="heading-actions">{actions}</div>}
    </header>
  );
}
export function Card({
  title,
  subtitle,
  action,
  children,
  className = "",
}: {
  title?: string;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`panel ${className}`}>
      {(title || action) && (
        <div className="panel-heading">
          <div>
            <h2>{title}</h2>
            {subtitle && <p className="muted small">{subtitle}</p>}
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}
export function StatusBadge({
  value,
}: {
  value: Pick<AvailabilityRow, "color" | "label">;
}) {
  const Icon = {
    verde: CheckCircle2,
    amarillo: Clock,
    rojo: AlertTriangle,
    gris: HelpCircle,
  }[value.color];
  return (
    <span className={`badge ${value.color}`}>
      <Icon size={14} />
      {value.label}
    </span>
  );
}
export function StageBadge({ stage }: { stage: Stage }) {
  return (
    <span className={`badge ${stage === "DISPONIBLE" ? "verde" : "azul"}`}>
      {stageLabels[stage]}
    </span>
  );
}
export function Field({
  label,
  children,
  hint,
}: {
  label: string;
  children: ReactNode;
  hint?: string;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
      {hint && <small>{hint}</small>}
    </label>
  );
}
export function ErrorMessage({ error }: { error: unknown }) {
  if (!error) return null;
  return (
    <div role="alert" className="error-box">
      <AlertTriangle size={18} />
      <div>
        {error instanceof Error ? error.message : String(error)}
        {error instanceof ApiError && error.fields.length > 0 && (
          <ul>
            {error.fields.map((f, i) => (
              <li key={i}>
                {f.field}: {f.message}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="empty-state">
      <Inbox size={32} />
      <h3>{title}</h3>
      {description && <p>{description}</p>}
      {action}
    </div>
  );
}
export function Stat({
  label,
  value,
  detail,
  color,
  icon,
}: {
  label: string;
  value: ReactNode;
  detail?: string;
  color?: string;
  icon?: ReactNode;
}) {
  return (
    <article className={`stat ${color || ""}`}>
      <div className="stat-label">
        {label}
        {icon}
      </div>
      <div className="stat-value">{value}</div>
      {detail && <p>{detail}</p>}
    </article>
  );
}
export function Modal({
  title,
  onClose,
  children,
  className,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    const rootOverflow = document.documentElement.style.overflow;
    const bodyOverflow = document.body.style.overflow;
    document.documentElement.style.overflow = "hidden";
    document.body.style.overflow = "hidden";
    d?.showModal();
    return () => {
      d?.close();
      document.documentElement.style.overflow = rootOverflow;
      document.body.style.overflow = bodyOverflow;
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className={`modal ${className ?? ""}`}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <div className="modal-heading">
        <h2>{title}</h2>
        <button
          className="icon-button"
          type="button"
          aria-label="Cerrar diálogo"
          onClick={onClose}
        >
          <X size={20} />
        </button>
      </div>
      <div className="modal-body">{children}</div>
    </dialog>
  );
}
