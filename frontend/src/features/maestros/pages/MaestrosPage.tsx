import { useRef, useState, type ReactNode } from "react";
import {
  Building2,
  CheckCircle2,
  Container,
  Info,
  LockKeyhole,
  Pencil,
  Plus,
  Power,
  Route as RouteIcon,
  Search,
  Truck,
  Users,
} from "lucide-react";
import { useApp } from "../../../app/context";
import {
  Card,
  EmptyState,
  ErrorMessage,
  Modal,
  PageHeader,
  StatusBadge,
} from "../../../components/ui";
import type {
  Company,
  Driver,
  Route,
  Trailer,
  Trip,
  Vehicle,
} from "../../../types";
import { isActiveTrip } from "../../../lib/utils/format";
import CatalogForm from "../components/CatalogForm";
import VehiclePairingForm from "../components/VehiclePairingForm";
import {
  catalogs,
  entityName,
  normalized,
  type Catalog,
  type CatalogEntity,
} from "../catalog";
import "../masters.css";

type CreateKind = Catalog | "flota";
const fleetAction = "Registrar vehículo y conductor";

type Pending = {
  catalog: Catalog;
  item: CatalogEntity;
  body: Record<string, unknown>;
};
const icons = {
  vehiculos: Truck,
  conductores: Users,
  rutas: RouteIcon,
  empresas: Building2,
  arrastres: Container,
};
const active = (item: CatalogEntity) => item.active !== false;
function RecordStatus({ item }: { item: CatalogEntity }) {
  return (
    <span className={`badge ${active(item) ? "verde" : "gris"}`}>
      {active(item) ? <CheckCircle2 size={13} /> : <Power size={13} />}
      {active(item) ? "Activo" : "Inactivo"}
    </span>
  );
}
export default function MaestrosPage() {
  const { can, data, availability, mutate, notify } = useApp();
  const available = (Object.keys(catalogs) as Catalog[]).filter((key) =>
    can(catalogs[key].read),
  );
  const [chosen, setChosen] = useState<Catalog>("vehiculos");
  const section = available.includes(chosen)
    ? chosen
    : (available[0] ?? "vehiculos");
  const fleetCatalogs = available.filter(key => key === "vehiculos" || key === "conductores");
  const combined = fleetCatalogs.length === 2 && (section === "vehiculos" || section === "conductores");
  const sectionCatalogs = combined ? fleetCatalogs : [section];
  const sectionLabel = combined ? "Vehículos y conductores" : catalogs[section].label;
  const tabs = available.filter(key => !(fleetCatalogs.length === 2 && key === "conductores"));
  const companies = data.companies ?? [];
  const trailers = data.trailers ?? [];
  const records: Record<Catalog, CatalogEntity[]> = {
    empresas: companies,
    arrastres: trailers,
    vehiculos: data.vehicles,
    conductores: data.drivers,
    rutas: data.routes,
  };
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [companyFilter, setCompanyFilter] = useState("");
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const jointCreate = combined && can("vehiculos:crear") && can("conductores:crear");
  const fleetSection = section === "vehiculos" || section === "conductores";
  const createKind: CreateKind = fleetSection ? "flota" : section;
  const canCreate = fleetSection ? jointCreate : can(catalogs[section].create);
  const [creating, setCreating] = useState<CreateKind | null>(null);
  const [editing, setEditing] = useState<{
    catalog: Catalog;
    item: CatalogEntity;
    activate?: boolean;
  } | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [pairing, setPairing] = useState(false);
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const [error, setError] = useState<unknown>(null);
  const detailRef = useRef<HTMLDivElement>(null);
  const nameOfCompany = (item: Vehicle | Driver | Trailer) =>
    companies.find((company) => company.id === item.companyId)?.name ||
    ("company" in item ? item.company : "") ||
    "Sin empresa";
  const matches = (item: CatalogEntity) => {
    const values = [
      entityName(item),
      "companyId" in item
        ? nameOfCompany(item as Vehicle | Driver | Trailer)
        : "",
      "ruc" in item ? item.ruc : "",
      "phone" in item ? item.phone : "",
      "origin" in item
        ? `${item.origin} ${item.destination} ${item.country}`
        : "",
    ];
    return (
      normalized(values.join(" ")).includes(normalized(search.trim())) &&
      (status === "all" || active(item) === (status === "active")) &&
      (!companyFilter ||
        ("companyId" in item && item.companyId === companyFilter))
    );
  };
  const entries = sectionCatalogs.flatMap(kind => records[kind].map(item => ({
    kind, item, key: kind + ":" + item.id,
  })));
  const visible = entries.filter(({ item }) => matches(item));
  const selection = visible.find(entry => entry.key === selectedKey) ?? visible[0];
  const selected = selection?.item;
  const catalog = selection?.kind ?? section;
  const config = catalogs[catalog];
  const busyTrips = (kind: Catalog, id: string) =>
    data.trips.filter((trip) => {
      if (trip.historical || !isActiveTrip(trip.stage)) return false;
      if (kind === "empresas")
        return (
          trip.companyId === id ||
          data.vehicles.some(
            (item) => item.id === trip.vehicleId && item.companyId === id,
          ) ||
          data.drivers.some(
            (item) => item.id === trip.driverId && item.companyId === id,
          ) ||
          trailers.some(
            (item) => item.id === trip.trailerId && item.companyId === id,
          )
        );
      const key = {
        vehiculos: "vehicleId",
        conductores: "driverId",
        rutas: "routeId",
        arrastres: "trailerId",
      }[kind] as keyof Trip;
      return trip[key] === id;
    });
  const selectedTrips = selected ? busyTrips(catalog, selected.id) : [];
  const chooseCatalog = (next: Catalog) => {
    if (busy) return;
    setChosen(next);
    setSearch("");
    setStatus("all");
    setCompanyFilter("");
    setSelectedKey(null);
    setEditing(null);
    setPairing(false);
    setError(null);
  };
  const chooseRecord = (kind: Catalog, item: CatalogEntity) => {
    if (busy) return;
    setSelectedKey(kind + ":" + item.id);
    setEditing(null);
    setPairing(false);
    setError(null);
    if (
      typeof window.matchMedia === "function" &&
      window.matchMedia("(max-width: 900px)").matches
    )
      requestAnimationFrame(() =>
        detailRef.current?.scrollIntoView({
          block: "start",
          behavior: "smooth",
        }),
      );
  };
  async function save(
    kind: CreateKind,
    body: Record<string, unknown>,
    item?: CatalogEntity,
  ) {
    if (
      saving.current ||
      (kind === "flota" ? !jointCreate : !can(item ? catalogs[kind].edit : catalogs[kind].create))
    )
      return;
    saving.current = true;
    setBusy(true);
    setError(null);
    try {
      if (kind === "flota") {
        const { vehicle } = await mutate<{ vehicle: Vehicle; driver: Driver }>("/vehicles/with-driver", "POST", body);
        setSelectedKey("vehiculos:" + vehicle.id);
      } else {
        const result = await mutate<CatalogEntity>(catalogs[kind].endpoint + (item ? "/" + item.id : ""),
          item ? "PATCH" : "POST", body);
        setSelectedKey(kind + ":" + result.id);
      }
      setSearch("");
      setStatus("all");
      setCompanyFilter("");
      setEditing(null);
      setCreating(null);
      setPending(null);
      notify(
        item
          ? "Registro actualizado correctamente."
          : kind === "flota" ? "Vehículo y conductor registrados." : "Registro creado correctamente.",
      );
    } catch (failure) {
      setError(failure);
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }
  async function savePairing(body: { driverId: string; reason: string }) {
    if (!selected || catalog !== "vehiculos" || busy || !can("flota:pareja")) return;
    saving.current = true;
    setBusy(true);
    setError(null);
    try {
      await mutate(`/vehicles/${selected.id}/driver`, "PATCH", body);
      setPairing(false);
      notify("Pareja fija de vehículo y conductor actualizada; el historial de viajes permanece intacto.");
    } catch (failure) {
      setError(failure);
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }
  const submitEdit = (body: Record<string, unknown>) => {
    if (!editing) return;
    if (
      typeof body.active === "boolean" &&
      body.active !== active(editing.item)
    ) {
      setError(null);
      setPending({ ...editing, body });
    } else void save(editing.catalog, body, editing.item);
  };
  const editSelected = (activate = false) => {
    if (!selected || busy || !can(config.edit)) return;
    setError(null);
    setEditing({ catalog, item: selected, activate });
  };
  const toggleSelected = () => {
    if (!selected || busy || !can(config.edit)) return;
    if (!active(selected) && catalog !== "empresas") {
      editSelected(true);
      return;
    }
    setError(null);
    setPending({
      catalog,
      item: selected,
      body: { active: !active(selected) },
    });
  };
  const cell = (label: string, children: ReactNode) => (
    <td key={label} data-label={label}>
      {children}
    </td>
  );
  const companyResourceCount = (
    id: string,
    type: "vehicles" | "drivers" | "trailers",
  ) =>
    records[
      type === "vehicles"
        ? "vehiculos"
        : type === "drivers"
          ? "conductores"
          : "arrastres"
    ].filter((item) => "companyId" in item && item.companyId === id).length;
  const columns: Record<Catalog, string[]> = {
    vehiculos: [
      "Vehículo",
      "Empresa",
      "Disponibilidad",
      "Registro",
    ],
    conductores: ["Conductor", "Empresa", "Teléfono", "Registro"],
    rutas: ["Ruta", "Destino", "Ciclo", "Registro"],
    empresas: ["Empresa", "RUC / ID fiscal", "Recursos", "Registro"],
    arrastres: ["Arrastre", "Empresa", "Asignación", "Registro"],
  };
  function rowCells(catalog: Catalog, item: CatalogEntity) {
    const first = cell(
      combined ? "Vehículo o conductor" : columns[catalog][0],
      <button
        type="button"
        className={`masters-record-link ${"plate" in item ? "mono" : ""}`}
        aria-label={`Ver ${catalogs[catalog].singular} ${entityName(item)}`}
        onClick={() => chooseRecord(catalog, item)}
        disabled={busy}
      >
        {entityName(item)}
      </button>,
    );
    if (combined) {
      const resource = item as Vehicle | Driver;
      const vehicle = "plate" in resource;
      const partner = vehicle
        ? data.drivers.find(driver => driver.id === resource.ownerDriverId)?.name
        : data.vehicles.find(unit => unit.ownerDriverId === item.id)?.plate;
      return [
        first,
        cell("Tipo", vehicle ? "Vehículo" : "Conductor"),
        cell("Empresa", nameOfCompany(resource)),
        ...(can("viajes:leer") ? [cell("Pareja fija", partner || "Sin pareja fija")] : []),
        cell("Registro", <RecordStatus item={resource} />),
      ];
    }
    if (catalog === "vehiculos") {
      const unit = item as Vehicle;
      const signal = availability.find((entry) => entry.vehicle.id === unit.id);
      return [
        first,
        cell("Empresa", nameOfCompany(unit)),
        cell(
          "Disponibilidad",
          signal ? (
            <StatusBadge value={signal} />
          ) : (
            <span className="muted">Sin consulta operativa</span>
          ),
        ),
        cell("Registro", <RecordStatus item={item} />),
      ];
    }
    if (catalog === "conductores") {
      const driver = item as Driver;
      return [
        first,
        cell("Empresa", nameOfCompany(driver)),
        cell(
          "Teléfono",
          <span className="mono">{driver.phone || "Por completar"}</span>,
        ),
        cell("Registro", <RecordStatus item={item} />),
      ];
    }
    if (catalog === "rutas") {
      const route = item as Route;
      return [
        first,
        cell(
          "Destino",
          <>
            {route.destination}
            <small>
              {route.origin} · {route.country}
            </small>
          </>,
        ),
        cell(
          "Ciclo",
          <>
            {route.cycleDays} días<small>Amarillo: {route.yellowHours} h</small>
          </>,
        ),
        cell("Registro", <RecordStatus item={item} />),
      ];
    }
    if (catalog === "empresas") {
      const company = item as Company;
      return [
        first,
        cell(
          "RUC / ID fiscal",
          <span className="mono">{company.ruc || "Sin registrar"}</span>,
        ),
        cell(
          "Recursos",
          <div className="masters-counts">
            {can("vehiculos:leer") && (
              <span>
                {companyResourceCount(company.id, "vehicles")} vehículos
              </span>
            )}
            {can("conductores:leer") && (
              <span>
                {companyResourceCount(company.id, "drivers")} conductores
              </span>
            )}
            {can("arrastres:leer") && (
              <span>
                {companyResourceCount(company.id, "trailers")} arrastres
              </span>
            )}
          </div>,
        ),
        cell("Registro", <RecordStatus item={item} />),
      ];
    }
    const trailer = item as Trailer;
    const assignment = busyTrips("arrastres", trailer.id);
    return [
      first,
      cell("Empresa", nameOfCompany(trailer)),
      cell(
        "Asignación",
        can("viajes:leer") ? (
          assignment.length ? (
            <span className="badge azul">{assignment[0].code}</span>
          ) : (
            <span className="muted">Sin viaje activo</span>
          )
        ) : (
          <span className="muted">Sin consulta operativa</span>
        ),
      ),
      cell("Registro", <RecordStatus item={item} />),
    ];
  }
  function detailFields(item: CatalogEntity): [string, ReactNode][] {
    if (catalog === "empresas") {
      const company = item as Company;
      return [
        ["Identificación fiscal", company.ruc || "Sin registrar"],
        ...(["vehiculos", "conductores", "arrastres"] as const)
          .filter((key) => can(catalogs[key].read))
          .map(
            (key) =>
              [
                catalogs[key].label,
                companyResourceCount(
                  company.id,
                  key === "vehiculos"
                    ? "vehicles"
                    : key === "conductores"
                      ? "drivers"
                      : "trailers",
                ),
              ] as [string, ReactNode],
          ),
      ];
    }
    if (catalog === "rutas") {
      const route = item as Route;
      return [
        ["Origen", route.origin],
        ["Destino", route.destination],
        ["País", route.country],
        ["Ciclo previsto", `${route.cycleDays} días`],
        ["Anticipación del semáforo amarillo", `${route.yellowHours} horas`],
      ];
    }
    if (catalog === "conductores") {
      const driver = item as Driver;
      return [
        ["Empresa", nameOfCompany(driver)],
        ["Teléfono", driver.phone || "Por completar"],
        ["Placa vinculada", data.vehicles.find((vehicle) => vehicle.ownerDriverId === driver.id)?.plate || "Sin pareja fija"],
      ];
    }
    const unit = item as Vehicle | Trailer;
    return [
      ["Empresa", nameOfCompany(unit)],
      ...("blocked" in unit
        ? [
            ["Conductor fijo", data.drivers.find((driver) => driver.id === unit.ownerDriverId)?.name || "Sin pareja fija"] as [string, ReactNode],
            [
              "Bloqueo operativo",
              unit.blocked ? "Bloqueado" : "Sin bloqueo",
            ] as [string, ReactNode],
          ]
        : []),
    ];
  }
  if (!available.length)
    return (
      <EmptyState
        title="Sin acceso a catálogos"
        description="Tu cuenta no tiene permisos para consultar los datos maestros."
      />
    );
  const headings = combined
    ? ["Vehículo o conductor", "Tipo", "Empresa", ...(can("viajes:leer") ? ["Pareja fija"] : []), "Registro"]
    : columns[section];
  return (
    <div className="masters-page">
      <PageHeader
        eyebrow="FLOTA"
        title={combined ? "Vehículos y conductores" : sectionLabel}
        description={combined ? "Consulta y administra cada placa junto a su conductor fijo." : "Administra los datos necesarios para operar."}
        actions={canCreate && (
            <button
              className="button primary"
              disabled={busy}
              onClick={() => {
                setError(null);
                setCreating(createKind);
              }}
            >
              <Plus size={17} />
              {createKind === "flota" ? fleetAction : catalogs[createKind].newLabel}
            </button>
        )}
      />
      <div
        className="masters-tabs"
        role="group"
        aria-label="Seleccionar catálogo"
      >
        {tabs.map((key) => {
          const fleet = key === "vehiculos" && fleetCatalogs.length === 2;
          const current = key === section || (fleet && combined);
          const Icon = icons[key];
          return (
            <button
              type="button"
              key={key}
              className={`masters-tab ${current ? "is-selected" : ""}`}
              aria-pressed={current}
              disabled={busy}
              onClick={() => chooseCatalog(key)}
            >
              <Icon size={17} />
              <span>{fleet ? "Vehículos y conductores" : catalogs[key].label}</span>
              <span className="masters-tab-count">{fleet ? data.vehicles.length + data.drivers.length : records[key].length}</span>
            </button>
          );
        })}
      </div>
      <div className="masters-toolbar">
        <label className="search-input">
          <Search size={17} />
          <input
            aria-label={`Buscar en ${sectionLabel.toLowerCase()}`}
            placeholder={
              catalog === "empresas"
                ? "Buscar por nombre o identificación fiscal…"
                : "Buscar por nombre, placa o empresa…"
            }
            value={search}
            disabled={busy || Boolean(editing)}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
        {can("empresas:leer") &&
          ["vehiculos", "conductores", "arrastres"].includes(catalog) && (
            <select
              aria-label="Filtrar por empresa"
              value={companyFilter}
              disabled={busy || Boolean(editing)}
              onChange={(event) => setCompanyFilter(event.target.value)}
            >
              <option value="">Todas las empresas</option>
              {companies.map((company) => (
                <option key={company.id} value={company.id}>
                  {company.name}
                </option>
              ))}
            </select>
          )}
        <select
          aria-label="Filtrar por estado"
          value={status}
          disabled={busy || Boolean(editing)}
          onChange={(event) => setStatus(event.target.value)}
        >
          <option value="all">Activos e inactivos</option>
          <option value="active">Sólo activos</option>
          <option value="inactive">Sólo inactivos</option>
        </select>
      </div>
      <div className="masters-summary" aria-label="Resumen del catálogo">
        <span>
          <strong>{entries.length}</strong> registros
        </span>
        <span className="masters-active-count">
          <i />
          {entries.filter(({ item }) => active(item)).length} activos
        </span>
        <span>
          {entries.filter(({ item }) => !active(item)).length} inactivos
        </span>
      </div>
      <div className="masters-grid">
        <Card
          title={`Registro de ${sectionLabel.toLowerCase()}`}
          subtitle={`${visible.length} de ${entries.length} registros${!sectionCatalogs.some(kind => can(catalogs[kind].edit)) ? " · Sólo consulta" : ""}`}
          className="masters-directory"
        >
          {visible.length ? (
            <div className="table-wrap">
              <table
                className="data-table masters-table"
                aria-label={sectionLabel}
              >
                <thead>
                  <tr>
                    {headings.map((label) => (
                      <th key={label} scope="col">
                        {label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {visible.map(({ key, kind, item }) => (
                    <tr key={key} aria-selected={selection?.key === key}>
                      {rowCells(kind, item)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState
              title="Sin registros para mostrar"
              description={
                entries.length
                  ? "Cambia la búsqueda o los filtros para ver otros registros."
                  : "Este catálogo todavía no tiene registros."
              }
              action={
                entries.length ? (
                  <button
                    className="button secondary"
                    onClick={() => {
                      setSearch("");
                      setStatus("all");
                      setCompanyFilter("");
                    }}
                  >
                    Limpiar filtros
                  </button>
                ) : !fleetSection && canCreate ? (
                  <button
                    className="button primary"
                    onClick={() => {
                      setError(null);
                      setCreating(createKind);
                    }}
                  >
                    {config.newLabel}
                  </button>
                ) : undefined
              }
            />
          )}
          <div className="masters-directory-note">
            <Info size={16} />
            <span>
              Los registros inactivos conservan su historial. Selecciona una
              fila para consultar o editar su ficha.
            </span>
          </div>
        </Card>
        <div className="masters-detail" ref={detailRef}>
          {selected ? (
            <Card
              className="masters-detail-card"
              title={entityName(selected)}
              subtitle={
                editing
                  ? `Edición de ${config.singular}`
                  : `Ficha de ${config.singular}`
              }
              action={<RecordStatus item={selected} />}
            >
              <div className="masters-detail-body">
                {selectedTrips.length > 0 && (
                  <div className="masters-notice is-warning" role="status">
                    <LockKeyhole size={18} />
                    <div>
                      <strong>Registro en uso</strong>
                      <p>
                        {selectedTrips.map((trip) => trip.code).join(", ")}.
                        Completa o reasigna los viajes antes de editar o
                        desactivar este registro.
                      </p>
                    </div>
                  </div>
                )}
                {pairing && catalog === "vehiculos" && "blocked" in selected && can("flota:pareja") ? (
                  <VehiclePairingForm
                    key={`pair-${selected.id}-${selected.ownerDriverId ?? "none"}`}
                    vehicle={selected}
                    drivers={data.drivers}
                    vehicles={data.vehicles}
                    trips={data.trips}
                    busy={busy}
                    error={error}
                    onSave={(body) => void savePairing(body)}
                    onCancel={() => { setPairing(false); setError(null); }}
                  />
                ) : editing &&
                editing.item.id === selected.id &&
                can(config.edit) ? (
                  <CatalogForm
                    key={`${catalog}-${editing.item.id}-${editing.activate}`}
                    catalog={catalog}
                    item={editing.item}
                    initialActive={editing.activate ? true : undefined}
                    companies={companies}
                    canReadCompanies={can("empresas:leer")}
                    busy={busy}
                    error={pending ? null : error}
                    onSave={submitEdit}
                    onCancel={() => {
                      setEditing(null);
                      setError(null);
                    }}
                  />
                ) : (
                  <>
                    <dl className="detail-grid">
                      {detailFields(selected).map(([label, value]) => (
                        <div key={label}>
                          <dt>{label}</dt>
                          <dd>{value}</dd>
                        </div>
                      ))}
                    </dl>
                    {!active(selected) && (
                      <div className="masters-notice">
                        <Info size={18} />
                        <p>
                          Este registro no admite nuevas asignaciones. Revisa
                          sus datos antes de activarlo.
                        </p>
                      </div>
                    )}
                    {catalog === "rutas" && (
                      <p className="small muted">
                        El ciclo estima carga, viaje, descarga, retorno y
                        descanso. La liberación siempre requiere confirmación.
                      </p>
                    )}
                    {can("viajes:leer") && (
                      <div className="masters-usage">
                        <span>Viajes activos o reservados</span>
                        <strong className="mono">{selectedTrips.length}</strong>
                      </div>
                    )}
                    <div className="masters-detail-actions">
                      {catalog === "vehiculos" && can("flota:pareja") && (
                        <button
                          className="button secondary"
                          disabled={busy || selectedTrips.length > 0 || !active(selected)}
                          onClick={() => { setEditing(null); setError(null); setPairing(true); }}
                        >
                          <Users size={15} />
                          {"ownerDriverId" in selected && selected.ownerDriverId ? "Cambiar conductor fijo" : "Asignar conductor fijo"}
                        </button>
                      )}
                      {can(config.edit) && <>
                        <button
                          className="button primary"
                          disabled={busy || selectedTrips.length > 0}
                          onClick={() => editSelected()}
                        >
                          <Pencil size={15} />
                          Editar {config.singular}
                        </button>
                        <button
                          className={`button ${active(selected) ? "danger" : "secondary"}`}
                          disabled={busy || selectedTrips.length > 0}
                          onClick={toggleSelected}
                        >
                          <Power size={15} />
                          {active(selected) ? "Desactivar" : "Activar"}
                        </button>
                      </>}
                    </div>
                  </>
                )}
              </div>
            </Card>
          ) : (
            <Card>
              <EmptyState
                title="Selecciona un registro"
                description="La ficha y sus acciones aparecerán aquí."
              />
            </Card>
          )}
        </div>
      </div>
      {creating && creating === createKind && canCreate && (
        <Modal
          title={creating === "flota" ? fleetAction : catalogs[creating].newLabel}
          onClose={() => {
            if (!busy) {
              setCreating(null);
              setError(null);
            }
          }}
        >
          <CatalogForm
            catalog={creating === "flota" ? "vehiculos" : creating}
            withDriver={creating === "flota"}
            companies={companies}
            canReadCompanies={can("empresas:leer")}
            busy={busy}
            error={error}
            onSave={(body) => void save(creating, body)}
            onCancel={() => {
              if (!busy) {
                setCreating(null);
                setError(null);
              }
            }}
          />
        </Modal>
      )}
      {pending && can(catalogs[pending.catalog].edit) && (
        <Modal
          title={
            pending.body.active ? "Activar registro" : "Desactivar registro"
          }
          onClose={() => {
            if (!busy) {
              setPending(null);
              setError(null);
            }
          }}
        >
          <div className="stack">
            <p>
              Vas a {pending.body.active ? "activar" : "desactivar"}{" "}
              <strong>{entityName(pending.item)}</strong>.
            </p>
            <div
              className={`masters-notice ${pending.body.active ? "" : "is-warning"}`}
            >
              <Info size={18} />
              <p>
                {pending.body.active
                  ? "Se comprobarán sus datos y la empresa asociada antes de habilitar nuevas asignaciones."
                  : "Dejará de estar disponible para nuevas asignaciones. Sus viajes, documentos e historial se conservarán."}
              </p>
            </div>
            <ErrorMessage error={error} />
            <div className="form-actions">
              <button
                type="button"
                className="button secondary"
                disabled={busy}
                onClick={() => {
                  setPending(null);
                  setError(null);
                }}
              >
                Cancelar
              </button>
              <button
                type="button"
                className={`button ${pending.body.active ? "primary" : "danger"}`}
                disabled={busy}
                onClick={() =>
                  void save(pending.catalog, pending.body, pending.item)
                }
              >
                {busy
                  ? "Guardando…"
                  : pending.body.active
                    ? "Confirmar activación"
                    : "Confirmar desactivación"}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
