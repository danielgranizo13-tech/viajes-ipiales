import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  ArrowUpRight,
  ChartNoAxesCombined,
  ClipboardList,
  Coins,
  LayoutDashboard,
  LogOut,
  Menu,
  RefreshCw,
  Search,
  ShieldCheck,
  Truck,
  X,
} from "lucide-react";
import { useApp } from "../context";
import { roleLabels } from "../../lib/utils/format";

export default function AppLayout({
  children,
  onLogout,
  refreshing,
}: {
  children: ReactNode;
  onLogout: () => Promise<void>;
  refreshing: boolean;
}) {
  const { user, data, dashboard, can, availability, refresh } = useApp();
  const [menu, setMenu] = useState(false);
  const [compact, setCompact] = useState(
    () => window.matchMedia?.("(max-width: 760px)").matches ?? false,
  );
  const [search, setSearch] = useState("");
  const [signingOut, setSigningOut] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  useEffect(() => {
    if (!window.matchMedia) return;
    const query = window.matchMedia("(max-width: 760px)");
    const update = () => setCompact(query.matches);
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  useEffect(() => {
    setMenu(false);
    window.scrollTo({ top: 0 });
  }, [location.pathname]);
  useEffect(() => {
    const close = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenu(false);
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, []);
  const finance = can("contabilidad:leer");
  const reports = can("reportes:leer") || can("reportes:resumen");
  const hasExcel =
    can("reportes:exportar") ||
    can("informes_ruta:leer") ||
    can("importacion:ejecutar");
  const administration =
    can("usuarios:leer") || can("roles:leer") || can("auditoria:leer");
  const areas = [
    {
      label: "Inicio",
      Icon: LayoutDashboard,
      pages: [{ to: "/", label: "Inicio", allowed: true }],
    },
    {
      label: "Viajes",
      Icon: ClipboardList,
      pages: [
        {
          to: "/viajes/registrados",
          label: "Datos ingresados",
          allowed:
            (user.role === "ADMIN" || user.role === "SUPERVISOR") &&
            can("viajes:leer"),
        },
        { to: "/viajes", label: "Viajes", allowed: can("viajes:leer") },
      ],
    },
    {
      label: "Flota",
      Icon: Truck,
      pages: [
        {
          to: "/maestros",
          label: "Vehículos y conductores",
          allowed: can("vehiculos:leer") || can("conductores:leer"),
        },
      ],
    },
    {
      label: "Contabilidad",
      Icon: Coins,
      pages: [
        {
          to: "/contabilidad",
          label: "Liquidación por viaje",
          allowed: finance,
        },
        { to: "/tarifas", label: "Tarifas y requisitos", allowed: finance },
      ],
    },
    {
      label: hasExcel
        ? "Reportes y Excel"
        : reports
          ? "Reportes e indicadores"
          : "Indicadores",
      Icon: ChartNoAxesCombined,
      pages: [
        { to: "/reportes", label: "Reportes", allowed: reports },
        {
          to: "/transportistas",
          label: "Detalle por transportista",
          allowed: can("informes_ruta:leer"),
        },
        {
          to: "/reportes/rutas",
          label: "Fichas por país",
          allowed: can("informes_ruta:leer"),
        },
        {
          to: "/indicadores",
          label: "Indicadores operativos",
          allowed: can("dashboard:operativo") || can("dashboard:ejecutivo"),
        },
        {
          to: "/importacion",
          label: "Importar Excel",
          allowed: can("importacion:ejecutar"),
        },
      ],
    },
    {
      label: administration ? "Administración" : "Mi cuenta",
      Icon: ShieldCheck,
      pages: [
        {
          to: "/administracion",
          label: "Usuarios y auditoría",
          allowed: administration,
        },
        { to: "/seguridad", label: "Seguridad de cuenta", allowed: true },
      ],
    },
  ];

  const nav = areas
    .map((area) => ({
      ...area,
      pages: area.pages.filter((page) => page.allowed),
    }))
    .filter((area) => area.pages.length > 0);
  const currentPath = areas
    .flatMap((area) => area.pages)
    .map((page) => page.to)
    .filter(
      (to) =>
        location.pathname === to ||
        (to !== "/" && location.pathname.startsWith(to + "/")),
    )
    .sort((a, b) => b.length - a.length)[0];
  const activeArea = nav.find((area) =>
    area.pages.some((page) => page.to === currentPath),
  );
  const activePage = activeArea?.pages.find((page) => page.to === currentPath);
  const matches =
    search.trim().length > 1
      ? data.trips
          .filter((t) =>
            `${t.code} ${t.client} ${data.vehicles.find((v) => v.id === t.vehicleId)?.plate} ${data.drivers.find((d) => d.id === t.driverId)?.name}`
              .toLowerCase()
              .includes(search.toLowerCase().trim()),
          )
          .slice(0, 6)
      : [];
  function goSearch(e: FormEvent) {
    e.preventDefault();
    if (matches[0]) {
      navigate(`/seguimiento/${matches[0].id}`);
      setSearch("");
    }
  }
  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">
        Saltar al contenido
      </a>
      {menu && (
        <button
          className="sidebar-backdrop"
          aria-label="Cerrar menú"
          onClick={() => setMenu(false)}
        />
      )}
      <aside
        className={`sidebar ${menu ? "is-open" : ""}`}
        id="main-navigation"
        inert={compact && !menu}
      >
        <Link to="/" className="brand">
          <img className="brand-mark" src="/bearcargo.png" alt="" />
          <span>
            BearCargo<small>Ipiales</small>
          </span>
        </Link>
        <button
          className="icon-button mobile-close"
          onClick={() => setMenu(false)}
          aria-label="Cerrar menú"
        >
          <X size={20} />
        </button>
        <p className="nav-group-title">ESPACIO DE TRABAJO</p>
        <nav aria-label="Navegación principal">
          {nav.map((area) => (
            <Link
              key={area.label}
              to={area.pages[0].to}
              className={`nav-item ${area === activeArea ? "active" : ""}`}
              aria-current={area === activeArea ? "location" : undefined}
              onClick={() => setMenu(false)}
            >
              <area.Icon size={19} />
              <span>{area.label}</span>
            </Link>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="operation-card">
            <span className="eyebrow">TU OPERACIÓN</span>
            <strong>
              Ipiales <ArrowUpRight size={15} />
            </strong>
            <span>
              {can("viajes:leer")
                ? "Planificación y seguimiento"
                : can("contabilidad:leer")
                  ? "Control contable y financiero"
                  : "Indicadores de gestión"}
            </span>
            <div className="operation-dots">
              <span />
              Acceso según permisos asignados
            </div>
          </div>
          <div className="sidebar-profile">
            <span className="avatar">
              {user.name.slice(0, 1).toUpperCase()}
            </span>
            <span>
              <strong>{user.name}</strong>
              <small>{roleLabels[user.role]}</small>
            </span>
            <button
              className="icon-button"
              title="Cerrar sesión"
              aria-label="Cerrar sesión"
              disabled={signingOut}
              onClick={async () => {
                setSigningOut(true);
                try {
                  await onLogout();
                } finally {
                  setSigningOut(false);
                }
              }}
            >
              <LogOut size={19} />
            </button>
          </div>
        </div>
      </aside>
      <div className="workspace">
        <header className="topbar">
          <div className="breadcrumb">
            <button
              className="icon-button menu-toggle"
              aria-label="Abrir menú"
              aria-expanded={menu}
              aria-controls="main-navigation"
              onClick={() => setMenu(!menu)}
            >
              <Menu size={22} />
            </button>
            {activeArea && activeArea.pages.length > 1 && (
              <>
                <span>{activeArea.label}</span>
                <span className="muted">/</span>
              </>
            )}
            <strong>{activePage?.label || "Acceso restringido"}</strong>
          </div>
          <div className="topbar-actions">
            {can("viajes:leer") && (
              <form className="global-search" onSubmit={goSearch}>
                <Search size={17} />
                <input
                  aria-label="Buscar viaje, placa o conductor"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Buscar viaje, placa…"
                />
                {search && (
                  <button
                    className="icon-button"
                    type="button"
                    aria-label="Limpiar búsqueda"
                    onClick={() => setSearch("")}
                  >
                    <X size={14} />
                  </button>
                )}
                {search.trim().length > 1 && (
                  <div className="search-results">
                    {matches.length ? (
                      matches.map((trip) => (
                        <Link
                          key={trip.id}
                          to={`/seguimiento/${trip.id}`}
                          onClick={() => setSearch("")}
                        >
                          <strong className="mono">{trip.code}</strong>
                          <span>
                            {
                              data.vehicles.find((v) => v.id === trip.vehicleId)
                                ?.plate
                            }{" "}
                            · {trip.client}
                          </span>
                        </Link>
                      ))
                    ) : (
                      <p>No se encontraron viajes.</p>
                    )}
                  </div>
                )}
              </form>
            )}
            <button
              className="button ghost refresh-button"
              disabled={refreshing}
              onClick={() => void refresh().catch(() => {})}
            >
              <RefreshCw size={16} className={refreshing ? "spin" : ""} />
              <span>Actualizar</span>
            </button>
            <span className="topbar-role">
              <ShieldCheck size={15} />
              {roleLabels[user.role]}
            </span>
          </div>
        </header>
        <main id="main-content" className="main-content">
          <div className="environment-line">
            <span
              className={`environment-dot ${dashboard.meta.demo ? "demo" : ""}`}
            />
            {dashboard.meta.demo
              ? "Demostración · Datos de ejemplo"
              : "Operación local"}
            <span>Hora de Ecuador (UTC−5)</span>
          </div>
          {activeArea && activeArea.pages.length > 1 && (
            <nav
              className="area-navigation"
              aria-label={`Secciones de ${activeArea.label}`}
            >
              {activeArea.pages.map((page) => (
                <Link
                  key={page.to}
                  to={page.to}
                  aria-current={page.to === currentPath ? "page" : undefined}
                >
                  {page.label}
                  {page.to === "/disponibilidad" && (
                    <span className="nav-count" title="Vehículos disponibles">
                      {
                        availability.filter((row) => row.color === "verde")
                          .length
                      }
                    </span>
                  )}
                </Link>
              ))}
            </nav>
          )}
          {children}
          <footer className="workspace-footer">
            <span>BearCargo · Gestión de transporte</span>
            <span>Actualización automática cada 30 s</span>
          </footer>
        </main>
      </div>
    </div>
  );
}
