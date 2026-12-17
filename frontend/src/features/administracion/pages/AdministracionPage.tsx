import { useEffect, useState, type FormEvent } from "react";
import {
  Activity,
  CheckCircle2,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  Users,
} from "lucide-react";
import {
  ROLES,
  permisos,
  permisosPermitidosPorRol,
  type Permiso,
  type Role,
} from "@transporte/shared";
import { useApp } from "../../../app/context";
import {
  Card,
  EmptyState,
  ErrorMessage,
  Field,
  Modal,
  PageHeader,
  Stat,
} from "../../../components/ui";
import { api } from "../../../lib/api/client";
import { dateTime, roleLabels } from "../../../lib/utils/format";
import type { RolePermissions, User } from "../../../types";
import AccountSecurityActions from "../components/AccountSecurityActions";

type Tab = "usuarios" | "permisos" | "auditoria";
const labels: Record<string, string> = {
  dashboard: "Panel de inicio",
  viajes: "Viajes",
  disponibilidad: "Disponibilidad",
  vehiculos: "Vehículos",
  conductores: "Conductores",
  rutas: "Rutas",
  empresas: "Empresas",
  arrastres: "Arrastres",
  documentos: "Documentos",
  alertas: "Alertas",
  importacion: "Importación",
  contabilidad: "Contabilidad",
  reportes: "Reportes",
  usuarios: "Usuarios",
  roles: "Roles",
  auditoria: "Auditoría",
  leer: "Consultar",
  crear: "Crear",
  editar: "Editar",
  eventos: "Registrar etapas",
  incidentes: "Gestionar incidentes",
  estimacion: "Ajustar estimaciones",
  cancelar: "Cancelar",
  reasignar: "Reasignar",
  descargar: "Descargar",
  ejecutar: "Ejecutar",
  cerrar: "Cerrar",
  reabrir: "Reabrir",
  pagos: "Pagos",
  facturas: "Facturas",
  gastos: "Gastos",
  conciliar: "Conciliar",
  exportar: "Exportar",
  resumen: "Resumen agregado",
  operativo: "Resumen operativo",
  financiero: "Resumen financiero",
  ejecutivo: "Resumen ejecutivo",
};
const permissionLabel = (permission: string) =>
  permission
    .split(":")
    .map((part) => labels[part] || part)
    .join(" · ");

export default function AdministracionPage() {
  const { user, data, can, roles, mutate, notify } = useApp();
  const tabs: { value: Tab; label: string; allowed: boolean }[] = [
    {
      value: "usuarios",
      label: "Directorio de usuarios",
      allowed: can("usuarios:leer"),
    },
    {
      value: "permisos",
      label: "Roles y permisos",
      allowed: can("roles:leer"),
    },
    {
      value: "auditoria",
      label: "Registro de auditoría",
      allowed: can("auditoria:leer"),
    },
  ];
  const [selectedTab, setTab] = useState<Tab>("usuarios");
  const tab =
    tabs.find((item) => item.value === selectedTab && item.allowed)?.value ||
    tabs.find((item) => item.allowed)?.value;
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [activeFilter, setActiveFilter] = useState("");
  const [editing, setEditing] = useState<User | "new" | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [selectedId, setSelectedId] = useState("");
  const allUsers = data.users || [];
  const users = allUsers.filter(
    (item) =>
      `${item.name} ${item.email}`
        .toLocaleLowerCase()
        .includes(search.toLocaleLowerCase()) &&
      (!roleFilter || item.role === roleFilter) &&
      (!activeFilter ||
        (activeFilter === "active"
          ? item.active !== false
          : item.active === false)),
  );
  const selected = users.find((item) => item.id === selectedId) || users[0];
  const audit = data.audit.filter((item) =>
    `${item.userName} ${item.action} ${item.detail}`
      .toLocaleLowerCase()
      .includes(search.toLocaleLowerCase()),
  );
  const open = (target: User | "new") => {
    setError(null);
    setEditing(target);
  };
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (
      !editing ||
      busy ||
      !can(editing === "new" ? "usuarios:crear" : "usuarios:editar")
    )
      return;
    const form = new FormData(event.currentTarget);
    const creating = editing === "new";
    const payload = {
      name: String(form.get("name") || "").trim(),
      role: String(form.get("role")),
      ...(creating
        ? {
            email: String(form.get("email") || "").trim(),
            password: String(form.get("password") || ""),
          }
        : { active: form.get("active") === "on" }),
    };
    setBusy(true);
    setError(null);
    try {
      await mutate(
        creating ? "/users" : `/users/${editing.id}`,
        creating ? "POST" : "PATCH",
        payload,
      );
      setEditing(null);
      notify(
        creating
          ? "Usuario creado."
          : "Usuario actualizado. El cambio quedó auditado.",
      );
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="stack">
      <PageHeader
        eyebrow="Control de acceso y trazabilidad"
        title="Usuarios y auditoría"
        description="Gestiona las cuentas, los permisos y el historial de cambios."
        actions={
          can("usuarios:crear") && (
            <button className="button primary" onClick={() => open("new")}>
              <Plus size={18} />
              Nuevo usuario
            </button>
          )
        }
      />
      <div className="stats-grid">
        {can("usuarios:leer") && (
          <Stat
            label="Usuarios activos"
            value={allUsers.filter((item) => item.active !== false).length}
            detail={`${allUsers.length} cuentas registradas`}
            icon={<Users size={20} />}
          />
        )}
        {can("roles:leer") && (
          <Stat
            label="Perfiles configurados"
            value={roles.length}
            detail="Permisos vigentes del servidor"
            icon={<ShieldCheck size={20} />}
          />
        )}
        {can("auditoria:leer") && (
          <Stat
            label="Registros de auditoría"
            value={data.audit.length}
            detail="Cambios recientes autorizados"
            icon={<Activity size={20} />}
          />
        )}
      </div>
      <div
        className="filters"
        role="group"
        aria-label="Sección de administración"
      >
        {tabs
          .filter((item) => item.allowed)
          .map((item) => (
            <button
              key={item.value}
              className={`button ${tab === item.value ? "primary" : "secondary"}`}
              aria-pressed={tab === item.value}
              onClick={() => {
                setTab(item.value);
                setSearch("");
              }}
            >
              {item.label}
            </button>
          ))}
      </div>
      {tab === "usuarios" && (
        <div className="split-grid">
          <Card
            title="Directorio de usuarios"
            subtitle={`${users.length} cuentas en la selección`}
          >
            <div className="filters">
              <label className="search-input">
                <Search size={18} />
                <input
                  aria-label="Buscar usuarios"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Buscar nombre o correo…"
                />
              </label>
              <select
                aria-label="Filtrar usuarios por rol"
                value={roleFilter}
                onChange={(event) => setRoleFilter(event.target.value)}
              >
                <option value="">Todos los roles</option>
                {ROLES.map((role) => (
                  <option key={role} value={role}>
                    {roleLabels[role]}
                  </option>
                ))}
              </select>
              <select
                aria-label="Filtrar usuarios por estado"
                value={activeFilter}
                onChange={(event) => setActiveFilter(event.target.value)}
              >
                <option value="">Todos los estados</option>
                <option value="active">Activos</option>
                <option value="inactive">Inactivos</option>
              </select>
            </div>
            {users.length ? (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Usuario</th>
                      <th>Rol</th>
                      <th>Estado</th>
                      <th>Acciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {users.map((item) => (
                      <tr key={item.id}>
                        <td>
                          <button
                            className="button ghost"
                            onClick={() => setSelectedId(item.id)}
                          >
                            {item.name}
                            {item.id === user.id ? " (tú)" : ""}
                          </button>
                          <div className="muted small">{item.email}</div>
                        </td>
                        <td>{roleLabels[item.role]}</td>
                        <td>
                          <span
                            className={`badge ${item.active !== false ? "verde" : "gris"}`}
                          >
                            {item.active !== false ? "Activo" : "Inactivo"}
                          </span>
                        </td>
                        <td>
                          {can("usuarios:editar") && (
                            <button
                              className="icon-button"
                              aria-label={`Editar usuario ${item.name}`}
                              onClick={() => open(item)}
                            >
                              <Pencil size={17} />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <EmptyState title="No hay usuarios con estos filtros" />
            )}
          </Card>
          <Card
            title={selected?.name || "Detalle de usuario"}
            subtitle={selected?.email}
          >
            {selected ? (
              <div className="stack">
                <span className="badge azul">{roleLabels[selected.role]}</span>
                <p className="muted small">
                  Último acceso:{" "}
                  {selected.lastLoginAt
                    ? dateTime(selected.lastLoginAt)
                    : "Sin acceso registrado"}
                </p>
                <AccountSecurityActions key={selected.id} target={selected} />
                {can("roles:leer") && (
                  <>
                    <h3>Permisos vigentes del rol</h3>
                    <div className="stack">
                      {(
                        roles.find((item) => item.role === selected.role)
                          ?.permisos || []
                      ).map((permission) => (
                        <div className="list-row" key={permission}>
                          <CheckCircle2 size={16} />
                          <span>{permissionLabel(permission)}</span>
                        </div>
                      ))}
                    </div>
                  </>
                )}
                {can("usuarios:editar") && (
                  <button
                    className="button secondary"
                    onClick={() => open(selected)}
                  >
                    <Pencil size={17} />
                    Modificar cuenta
                  </button>
                )}
              </div>
            ) : (
              <EmptyState title="Selecciona una cuenta" />
            )}
          </Card>
        </div>
      )}
      {tab === "permisos" && <RolesPanel />}
      {tab === "auditoria" && (
        <Card
          title="Historial de cambios"
          subtitle="Acciones registradas en el servidor. Horario de Ecuador."
        >
          <label className="search-input">
            <Search size={18} />
            <input
              aria-label="Buscar en auditoría"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Usuario, acción o detalle…"
            />
          </label>
          {audit.length ? (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Fecha y hora</th>
                    <th>Responsable</th>
                    <th>Acción</th>
                    <th>Detalle</th>
                  </tr>
                </thead>
                <tbody>
                  {audit.map((item) => (
                    <tr key={item.id}>
                      <td className="small">{dateTime(item.at)}</td>
                      <td>{item.userName}</td>
                      <td>
                        <span className="badge azul">
                          {item.action.replaceAll("_", " ")}
                        </span>
                      </td>
                      <td>{item.detail}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState title="No hay registros para mostrar" />
          )}
        </Card>
      )}
      {editing &&
        can(editing === "new" ? "usuarios:crear" : "usuarios:editar") && (
          <Modal
            title={
              editing === "new"
                ? "Nuevo usuario"
                : `Editar usuario: ${editing.name}`
            }
            onClose={() => {
              if (!busy) setEditing(null);
            }}
          >
            <form className="stack" onSubmit={submit}>
              <ErrorMessage error={error} />
              <fieldset disabled={busy} className="finance-fieldset">
                <div className="form-grid">
                  <Field label="Nombre completo">
                    <input
                      name="name"
                      required
                      maxLength={120}
                      defaultValue={editing === "new" ? "" : editing.name}
                    />
                  </Field>
                  <Field label="Rol">
                    <select
                      name="role"
                      defaultValue={
                        editing === "new" ? "SUPERVISOR" : editing.role
                      }
                    >
                      {ROLES.map((role) => (
                        <option value={role} key={role}>
                          {roleLabels[role]}
                        </option>
                      ))}
                    </select>
                  </Field>
                  {editing === "new" ? (
                    <>
                      <Field label="Correo electrónico">
                        <input
                          name="email"
                          type="email"
                          required
                          maxLength={254}
                          autoComplete="off"
                        />
                      </Field>
                      <Field
                        label="Contraseña inicial"
                        hint="Al menos 12 caracteres."
                      >
                        <input
                          name="password"
                          type="password"
                          required
                          minLength={12}
                          maxLength={200}
                          autoComplete="new-password"
                        />
                      </Field>
                    </>
                  ) : (
                    <>
                      <Field label="Correo de la cuenta">
                        <input value={editing.email} readOnly />
                      </Field>
                      <label className="finance-checkbox">
                        <input
                          name="active"
                          type="checkbox"
                          defaultChecked={editing.active !== false}
                        />
                        <span>Cuenta activa</span>
                      </label>
                    </>
                  )}
                </div>
              </fieldset>
              {editing !== "new" && (
                <p className="muted small">
                  El sistema conserva al menos un administrador activo. Los
                  cambios de perfil y estado quedan auditados.
                </p>
              )}
              <div className="form-actions">
                <button
                  type="button"
                  className="button secondary"
                  disabled={busy}
                  onClick={() => setEditing(null)}
                >
                  Cancelar
                </button>
                <button className="button primary" disabled={busy}>
                  {busy
                    ? "Guardando…"
                    : editing === "new"
                      ? "Crear usuario"
                      : "Guardar cambios"}
                </button>
              </div>
            </form>
          </Modal>
        )}
    </div>
  );
}

function RolesPanel() {
  const { roles, can, mutate, notify } = useApp();
  const [role, setRole] = useState<Role>("SUPERVISOR");
  const [config, setConfig] = useState<RolePermissions | null>(null);
  const [selected, setSelected] = useState<Permiso[]>([]);
  const [motivo, setMotivo] = useState("");
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [reload, setReload] = useState(0);
  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError(null);
    setConfig(null);
    void api<RolePermissions>(`/roles/${role}/permisos`)
      .then((result) => {
        if (alive) {
          setConfig(result);
          setSelected(result.permisos);
          setMotivo("");
        }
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
  }, [role, reload]);
  async function save(event: FormEvent) {
    event.preventDefault();
    if (!config || busy || !can("roles:editar")) return;
    if (!motivo.trim()) {
      setError(new Error("Indica el motivo del cambio de permisos."));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = await mutate<RolePermissions>(
        `/roles/${role}/permisos`,
        "PUT",
        { permisos: selected, motivo: motivo.trim() },
      );
      setConfig(result);
      setSelected(result.permisos);
      setMotivo("");
      notify("Permisos actualizados. El motivo quedó registrado en auditoría.");
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }
  const modules = [
    ...new Set(permisos.map((permission) => permission.split(":")[0])),
  ];
  return (
    <div className="stack">
      <Card
        title="Roles y permisos vigentes"
        subtitle="Los cambios se aplican desde el servidor y respetan los límites de privacidad de cada perfil."
      >
        <div className="stats-grid">
          {roles.map((item) => (
            <button
              type="button"
              className={`button ${role === item.role ? "primary" : "secondary"}`}
              disabled={busy}
              onClick={() => setRole(item.role)}
              key={item.role}
            >
              {roleLabels[item.role]} · {item.permisos.length} permisos
            </button>
          ))}
        </div>
      </Card>
      <Card
        title={`Permisos · ${roleLabels[role]}`}
        subtitle={
          config?.updatedAt
            ? `Última actualización: ${dateTime(config.updatedAt)}${config.updatedBy ? ` · ${config.updatedBy}` : ""}`
            : "Configuración de acceso del perfil"
        }
      >
        <ErrorMessage error={error} />
        {loading ? (
          <p role="status">Cargando permisos…</p>
        ) : config ? (
          <form className="stack" onSubmit={save}>
            <fieldset
              className="finance-fieldset"
              disabled={busy || !can("roles:editar")}
            >
              <div className="form-grid">
                {modules.map((module) => (
                  <section key={module} className="panel">
                    <h3>{labels[module] || module}</h3>
                    {permisos
                      .filter((permission) =>
                        permission.startsWith(`${module}:`),
                      )
                      .map((permission) => {
                        const permitted =
                          permisosPermitidosPorRol[role].includes(permission);
                        return (
                          <label className="finance-checkbox" key={permission}>
                            <input
                              type="checkbox"
                              checked={selected.includes(permission)}
                              disabled={!permitted}
                              onChange={(event) =>
                                setSelected((current) =>
                                  event.target.checked
                                    ? [...current, permission]
                                    : current.filter(
                                        (value) => value !== permission,
                                      ),
                                )
                              }
                            />
                            <span>
                              {permissionLabel(permission)}
                              {!permitted && (
                                <small className="muted">
                                  {" "}
                                  · Fuera del alcance de este perfil
                                </small>
                              )}
                            </span>
                          </label>
                        );
                      })}
                  </section>
                ))}
              </div>
              {can("roles:editar") && (
                <Field label="Motivo del cambio">
                  <textarea
                    value={motivo}
                    onChange={(event) => setMotivo(event.target.value)}
                    required
                    minLength={10}
                    maxLength={500}
                    rows={3}
                    placeholder="Describe por qué cambian estos permisos…"
                  />
                </Field>
              )}
            </fieldset>
            {can("roles:editar") && (
              <div className="form-actions">
                <button
                  className="button secondary"
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setSelected(config.permisos);
                    setMotivo("");
                    setError(null);
                  }}
                >
                  Restablecer selección
                </button>
                <button
                  type="submit"
                  className="button primary"
                  disabled={busy}
                >
                  {busy ? "Guardando…" : "Guardar permisos"}
                </button>
              </div>
            )}
          </form>
        ) : (
          <button
            type="button"
            className="button secondary"
            onClick={() => setReload((value) => value + 1)}
          >
            Reintentar
          </button>
        )}
      </Card>
    </div>
  );
}
