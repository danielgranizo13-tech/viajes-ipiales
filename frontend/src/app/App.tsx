import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { CheckCircle2, RefreshCw, X } from "lucide-react";
import { api, tokenKey } from "../lib/api/client";
import { AppContext, type AppContextValue } from "./context";
import type {
  User,
  Permiso,
  Dashboard,
  AppData,
  AvailabilityRow,
  AccountingTrip,
  ReportSummary,
  ReportOptions,
  RolePermissions,
  LoginChallenge,
  Company,
  Trailer,
} from "../types";
import LoginPage from "../features/auth/pages/LoginPage";
import SeguridadPage from "../features/auth/pages/SeguridadPage";
import RecuperarPage from "../features/auth/pages/RecuperarPage";
import AppLayout from "./layouts/AppLayout";
import RegistroRutaPage from "../features/reportes/pages/RegistroRutaPage";
import InicioPage from "../features/inicio/pages/InicioPage";
import DisponibilidadPage from "../features/disponibilidad/pages/DisponibilidadPage";
import PublicTripPage from "../features/viajes/pages/PublicTripPage";
import PublicAvailabilityPage from "../features/viajes/pages/PublicAvailabilityPage";
import ViajesPage from "../features/viajes/pages/ViajesPage";
import DatosIngresadosPage from "../features/viajes/pages/DatosIngresadosPage";
import SeguimientoPage from "../features/seguimiento/pages/SeguimientoPage";
import ContabilidadPage from "../features/contabilidad/pages/ContabilidadPage";
import MaestrosPage from "../features/maestros/pages/MaestrosPage";
import ReportesPage from "../features/reportes/pages/ReportesPage";
import TransportistasPage from "../features/reportes/pages/TransportistasPage";
import InformeRutasPage from "../features/reportes/pages/InformeRutasPage";
import AdministracionPage from "../features/administracion/pages/AdministracionPage";
import ImportacionPage from "../features/importacion/pages/ImportacionPage";
import ImportacionDetallePage from "../features/importacion/pages/ImportacionDetallePage";
import DocumentosPage from "../features/documentos/pages/DocumentosPage";
import AlertasPage from "../features/alertas/pages/AlertasPage";
import ImportAliasesPage from "../features/importacion/pages/ImportAliasesPage";
import LiquidacionPage from "../features/liquidacion/pages/LiquidacionPage";
import TarifasPage from "../features/tarifas/pages/TarifasPage";
import IndicadoresPage from "../features/indicadores/pages/IndicadoresPage";
import { ErrorMessage } from "../components/ui";
import { can as hasPermission } from "../lib/auth/permissions";
import AccessDenied from "../components/ui/AccessDenied";

export default function App() {
  const location = useLocation();
  const [session, setSession] = useState(() =>
    sessionStorage.getItem(tokenKey),
  );
  const [snapshot, setSnapshot] = useState<Omit<
    AppContextValue,
    "can" | "refresh" | "mutate" | "notify"
  > | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [toast, setToast] = useState("");
  const [loginNotice, setLoginNotice] = useState("");
  const requestId = useRef(0);
  const clearSession = useCallback(() => {
    requestId.current++;
    sessionStorage.removeItem(tokenKey);
    setSession(null);
    setSnapshot(null);
    setError(null);
    setToast("");
  }, []);
  const notify = useCallback((message: string) => setToast(message), []);
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(""), 6000);
    return () => clearTimeout(id);
  }, [toast]);
  useEffect(() => {
    const expire = (event: Event) => {
      clearSession();
      setLoginNotice(
        (event as CustomEvent<{ message?: string }>).detail?.message ||
          "Tu sesión terminó. Inicia sesión nuevamente.",
      );
    };
    window.addEventListener("session-expired", expire);
    return () => window.removeEventListener("session-expired", expire);
  }, [clearSession]);
  const refresh = useCallback(async () => {
    const id = ++requestId.current;
    const savedToken = sessionStorage.getItem(tokenKey);
    if (!savedToken) return;
    setRefreshing(true);
    try {
      const user = await api<User>("/auth/me");
      if (
        id !== requestId.current ||
        savedToken !== sessionStorage.getItem(tokenKey)
      )
        return;
      const granted = user.permisos || [];
      setSnapshot((previous) =>
        previous &&
        (previous.user.id !== user.id ||
          previous.permisos.slice().sort().join("|") !==
            granted.slice().sort().join("|"))
          ? null
          : previous,
      );
      const read = <T,>(
        permission: Permiso,
        path: string,
        empty: T,
      ): Promise<T> =>
        hasPermission(granted, permission)
          ? api<T>(path)
          : Promise.resolve(empty);
      const [
        dashboard,
        vehicles,
        drivers,
        routes,
        trips,
        availability,
        accountingTrips,
        report,
        reportSummary,
        users,
        audit,
        roles,
        companies,
        trailers,
      ] = await Promise.all([
        api<Dashboard>("/dashboard"),
        read<AppData["vehicles"]>("vehiculos:leer", "/vehicles", []),
        read<AppData["drivers"]>("conductores:leer", "/drivers", []),
        read<AppData["routes"]>("rutas:leer", "/routes", []),
        read<AppData["trips"]>("viajes:leer", "/trips", []),
        read<AvailabilityRow[]>("disponibilidad:leer", "/availability", []),
        read<AccountingTrip[]>("contabilidad:leer", "/accounting/trips", []),
        read<{
          summary: ReportSummary;
          records: AccountingTrip[];
          options: ReportOptions;
        } | null>("reportes:leer", "/reports", null),
        read<ReportSummary | null>(
          "reportes:resumen",
          "/reports/summary",
          null,
        ),
        read<User[]>("usuarios:leer", "/users", []),
        read<AppData["audit"]>("auditoria:leer", "/audit", []),
        read<RolePermissions[]>("roles:leer", "/roles", []),
        read<Company[]>("empresas:leer", "/companies", []),
        read<Trailer[]>("arrastres:leer", "/trailers", []),
      ]);
      const data: AppData = {
        companies,
        trailers,
        vehicles,
        drivers,
        routes,
        trips,
        users,
        audit,
        meta: dashboard.meta,
      };
      if (
        id === requestId.current &&
        savedToken === sessionStorage.getItem(tokenKey)
      ) {
        setSnapshot({
          user,
          data,
          availability,
          dashboard,
          accountingTrips,
          reportSummary: reportSummary || report?.summary || null,
          reportRecords: report?.records || [],
          reportOptions: report?.options || { routes: [], companies: [] },
          roles,
          permisos: granted,
        });
        setError(null);
      }
    } catch (err) {
      if (id === requestId.current) setError(err);
      throw err;
    } finally {
      if (id === requestId.current) setRefreshing(false);
    }
  }, []);
  useEffect(() => {
    if (!session) return;
    void refresh().catch(() => {});
    const update = () => {
      if (document.visibilityState === "visible")
        void refresh().catch(() => {});
    };
    const interval = setInterval(update, 30000);
    window.addEventListener("focus", update);
    return () => {
      clearInterval(interval);
      window.removeEventListener("focus", update);
    };
  }, [session, refresh]);
  const mutate = useCallback(
    async <T,>(path: string, method: string, body?: unknown): Promise<T> => {
      const result = await api<T>(path, method, body);
      await refresh().catch(() =>
        setError(
          new Error(
            "El cambio se guardó, pero no se pudieron actualizar los datos de la pantalla. Pulsa Actualizar antes de continuar.",
          ),
        ),
      );
      return result;
    },
    [refresh],
  );
  async function login(email: string, password: string) {
    const result = await api<{ token: string; user: User } | LoginChallenge>(
      "/auth/login",
      "POST",
      { email, password },
    );
    if ("requiresTotp" in result) return result;
    sessionStorage.setItem(tokenKey, result.token);
    setLoginNotice("");
    setSession(result.token);
  }
  async function loginTotp(challengeToken: string, code: string) {
    const result = await api<{ token: string; user: User }>(
      "/auth/login/totp",
      "POST",
      { challengeToken, code },
    );
    sessionStorage.setItem(tokenKey, result.token);
    setLoginNotice("");
    setSession(result.token);
  }
  async function logout() {
    try {
      await api("/auth/logout", "POST");
      setLoginNotice("");
    } catch {
      setLoginNotice(
        "Se cerró la sesión en esta pestaña. No se pudo confirmar el cierre con el servidor.",
      );
    } finally {
      clearSession();
    }
  }
  if (location.pathname === "/recuperar") return <RecuperarPage />;
  if (location.pathname === "/nuevo-viaje") return <PublicAvailabilityPage />;
  if (!session)
    return (
      <LoginPage onLogin={login} onTotp={loginTotp} notice={loginNotice} />
    );
  if (!snapshot)
    return (
      <main className="connection-screen">
        <img className="brand-mark" src="/bearcargo.png" alt="BearCargo" />
        <h1>
          {error
            ? "No pudimos cargar tus operaciones"
            : "Preparando tus operaciones"}
        </h1>
        <p className="muted">
          Conectando con el servidor local de BearCargo.
        </p>
        <ErrorMessage error={error} />
        {error ? (
          <div className="form-actions">
            <button className="button secondary" onClick={clearSession}>
              Volver al acceso
            </button>
            <button
              className="button primary"
              disabled={refreshing}
              onClick={() => void refresh().catch(() => {})}
            >
              <RefreshCw size={16} /> Reintentar
            </button>
          </div>
        ) : (
          <span className="loading-bar" aria-label="Cargando" />
        )}
      </main>
    );
  const can = (permission: Permiso) =>
    hasPermission(snapshot.permisos, permission);
  const allow = (condition: boolean, children: ReactNode) =>
    condition ? children : <AccessDenied />;
  return (
    <AppContext.Provider value={{ ...snapshot, can, refresh, mutate, notify }}>
      <AppLayout onLogout={logout} refreshing={refreshing}>
        {!!error && (
          <div className="global-error">
            <ErrorMessage error={error} />
            <p className="small">
              Los datos visibles corresponden a la última actualización
              correcta.
            </p>
          </div>
        )}
        <Routes>
          <Route
            path="/"
            element={
              can("informes_ruta:leer") && can("informes_ruta:editar") ? (
                <RegistroRutaPage />
              ) : (
                <InicioPage />
              )
            }
          />
          <Route path="/resumen" element={<InicioPage />} />
          <Route path="/seguridad" element={<SeguridadPage />} />
          <Route
            path="/importacion/equivalencias"
            element={allow(can("importacion:ejecutar"), <ImportAliasesPage />)}
          />
          <Route
            path="/importacion/:id"
            element={allow(
              can("importacion:ejecutar"),
              <ImportacionDetallePage />,
            )}
          />
          <Route
            path="/importacion"
            element={allow(can("importacion:ejecutar"), <ImportacionPage />)}
          />
          <Route
            path="/documentos"
            element={allow(can("documentos:leer"), <DocumentosPage />)}
          />
          <Route
            path="/alertas"
            element={allow(can("alertas:leer"), <AlertasPage />)}
          />
          <Route
            path="/agenda"
            element={<Navigate to="/disponibilidad" replace />}
          />
          <Route
            path="/disponibilidad"
            element={allow(can("disponibilidad:leer"), <DisponibilidadPage />)}
          />
          <Route
            path="/administracion/turnos"
            element={<Navigate to="/viajes/registrados" replace />}
          />
          <Route
            path="/viajes/registrados"
            element={allow(
              (snapshot.user.role === "ADMIN" ||
                snapshot.user.role === "SUPERVISOR") &&
                can("viajes:leer"),
              <DatosIngresadosPage />,
            )}
          />
          <Route
            path="/viajes"
            element={allow(can("viajes:leer"), <ViajesPage />)}
          />
          <Route
            path="/seguimiento"
            element={allow(can("viajes:leer"), <SeguimientoPage />)}
          />
          <Route
            path="/seguimiento/:id"
            element={allow(can("viajes:leer"), <SeguimientoPage />)}
          />
          <Route
            path="/liquidacion"
            element={allow(can("contabilidad:leer"), <LiquidacionPage />)}
          />
          <Route
            path="/liquidacion/:id"
            element={allow(can("contabilidad:leer"), <LiquidacionPage />)}
          />
          <Route
            path="/contabilidad"
            element={allow(can("contabilidad:leer"), <ContabilidadPage />)}
          />
          <Route
            path="/contabilidad/:id"
            element={allow(can("contabilidad:leer"), <ContabilidadPage />)}
          />
          <Route
            path="/maestros"
            element={allow(
              can("vehiculos:leer") ||
                can("conductores:leer") ||
                can("rutas:leer") ||
                can("empresas:leer") ||
                can("arrastres:leer"),
              <MaestrosPage />,
            )}
          />
          <Route
            path="/tarifas"
            element={allow(
              can("contabilidad:leer") || can("rutas:leer"),
              <TarifasPage />,
            )}
          />
          <Route
            path="/indicadores"
            element={allow(
              can("dashboard:operativo") || can("dashboard:ejecutivo"),
              <IndicadoresPage />,
            )}
          />
          <Route
            path="/reportes"
            element={allow(
              can("reportes:leer") || can("reportes:resumen"),
              <ReportesPage />,
            )}
          />
          <Route
            path="/transportistas"
            element={allow(can("informes_ruta:leer"), <TransportistasPage />)}
          />
          <Route
            path="/reportes/rutas"
            element={allow(can("informes_ruta:leer"), <InformeRutasPage />)}
          />
          <Route
            path="/administracion"
            element={allow(
              can("usuarios:leer") ||
                can("roles:leer") ||
                can("auditoria:leer"),
              <AdministracionPage />,
            )}
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AppLayout>
      {toast && (
        <div className="toast" role="status">
          <CheckCircle2 size={19} />
          <span>{toast}</span>
          <button
            className="icon-button"
            aria-label="Cerrar aviso"
            onClick={() => setToast("")}
          >
            <X size={16} />
          </button>
        </div>
      )}
    </AppContext.Provider>
  );
}
