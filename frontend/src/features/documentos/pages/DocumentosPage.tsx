import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { useSearchParams } from "react-router-dom";
import {
  Download,
  FileText,
  Pencil,
  Plus,
  RefreshCw,
  Search,
} from "lucide-react";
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
import { api, downloadAuthorized } from "../../../lib/api/client";
import {
  dateOnly,
  dateTime,
  fromLocalInput,
  toLocalInput,
} from "../../../lib/utils/format";

type EntityType = "VEHICLE" | "DRIVER" | "TRIP" | "COMPANY";
interface DocumentRecord {
  id: string;
  originalName: string;
  mimeType: string;
  size: number;
  entityType: EntityType;
  entityId: string;
  category: string;
  expiresAt?: string | null;
  createdAt: string;
  createdBy: string;
  active: boolean;
}
const entityLabels: Record<EntityType, string> = {
  VEHICLE: "Vehículo",
  DRIVER: "Conductor",
  TRIP: "Viaje",
  COMPANY: "Empresa",
};
export default function DocumentosPage() {
  const { data, can, mutate, notify } = useApp();
  const [params] = useSearchParams();
  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [companies, setCompanies] = useState<{ id: string; name: string }[]>(
    [],
  );
  const [entityType, setEntityType] = useState("");
  const [active, setActive] = useState("true");
  const [days, setDays] = useState("");
  const [search, setSearch] = useState("");
  const request = useRef(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [downloading, setDownloading] = useState("");
  const [editing, setEditing] = useState<DocumentRecord | "new" | null>(null);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<unknown>(null);
  const [association, setAssociation] = useState<EntityType>("VEHICLE");
  const [entityId, setEntityId] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [category, setCategory] = useState("");
  const [expires, setExpires] = useState("");
  const [enabled, setEnabled] = useState(true);
  const [motivo, setMotivo] = useState("");
  const load = useCallback(async () => {
    const id = ++request.current;
    setLoading(true);
    setError(null);
    try {
      const query = new URLSearchParams({ active });
      if (entityType) query.set("entityType", entityType);
      if (days) query.set("expiringDays", days);
      const rows = await api<DocumentRecord[]>(`/documents?${query}`);
      if (id === request.current) setDocuments(rows);
    } catch (err) {
      if (id === request.current) setError(err);
    } finally {
      if (id === request.current) setLoading(false);
    }
  }, [active, entityType, days]);
  useEffect(() => {
    void load();
    return () => {
      request.current++;
    };
  }, [load]);
  useEffect(() => {
    let alive = true;
    if (can("empresas:leer"))
      void api<{ id: string; name: string }[]>("/companies")
        .then((rows) => {
          if (alive) setCompanies(rows);
        })
        .catch((err) => {
          if (alive) setError(err);
        });
    return () => {
      alive = false;
    };
  }, [can("empresas:leer")]);
  const associations: {
    type: EntityType;
    label: string;
    allowed: boolean;
    options: { id: string; label: string }[];
  }[] = [
    {
      type: "VEHICLE",
      label: "Vehículo",
      allowed: can("vehiculos:leer"),
      options: data.vehicles.map((row) => ({ id: row.id, label: row.plate })),
    },
    {
      type: "DRIVER",
      label: "Conductor",
      allowed: can("conductores:leer"),
      options: data.drivers.map((row) => ({ id: row.id, label: row.name })),
    },
    {
      type: "TRIP",
      label: "Viaje",
      allowed: can("viajes:leer"),
      options: data.trips.map((row) => ({ id: row.id, label: row.code })),
    },
    {
      type: "COMPANY",
      label: "Empresa",
      allowed: can("empresas:leer"),
      options: companies.map((row) => ({ id: row.id, label: row.name })),
    },
  ];
  const associationOptions =
    associations.find((item) => item.type === association)?.options || [];
  const resourceName = (document: DocumentRecord) =>
    associations
      .find((item) => item.type === document.entityType)
      ?.options.find((item) => item.id === document.entityId)?.label ||
    entityLabels[document.entityType];
  const visible = documents
    .filter((document) =>
      `${document.originalName} ${document.category} ${resourceName(document)}`
        .toLocaleLowerCase()
        .includes(search.toLocaleLowerCase()),
    )
    .sort(
      (a, b) =>
        Number(b.id === params.get("id")) - Number(a.id === params.get("id")),
    );
  function open(target: DocumentRecord | "new") {
    setEditing(target);
    setFormError(null);
    setFile(null);
    setMotivo("");
    setAssociation(
      target === "new"
        ? associations.find((item) => item.allowed)?.type || "VEHICLE"
        : target.entityType,
    );
    setEntityId(target === "new" ? "" : target.entityId);
    setCategory(target === "new" ? "" : target.category);
    setExpires(
      target === "new" || !target.expiresAt
        ? ""
        : toLocalInput(target.expiresAt).slice(0, 10),
    );
    setEnabled(target === "new" || target.active);
  }
  async function save(event: FormEvent) {
    event.preventDefault();
    if (
      !editing ||
      busy ||
      !can(editing === "new" ? "documentos:crear" : "documentos:editar")
    )
      return;
    setFormError(null);
    if (
      editing === "new" &&
      (!file || file.size > 8 * 1024 * 1024 || file.size === 0 || !entityId)
    ) {
      setFormError(
        new Error("Selecciona un recurso y un PDF, PNG o JPG de hasta 8 MB."),
      );
      return;
    }
    setBusy(true);
    try {
      if (editing === "new") {
        const body = new FormData();
        body.append("file", file!);
        body.append("entityType", association);
        body.append("entityId", entityId);
        body.append("category", category.trim());
        if (expires)
          body.append("expiresAt", fromLocalInput(`${expires}T23:59`));
        await mutate("/documents", "POST", body);
      } else {
        await mutate(`/documents/${editing.id}`, "PATCH", {
          category: category.trim(),
          expiresAt: expires ? fromLocalInput(`${expires}T23:59`) : null,
          active: enabled,
          motivo: motivo.trim(),
        });
      }
      setEditing(null);
      await load();
      notify("Documento guardado. La acción quedó registrada.");
    } catch (err) {
      setFormError(err);
    } finally {
      setBusy(false);
    }
  }
  async function download(document: DocumentRecord) {
    setDownloading(document.id);
    setError(null);
    try {
      await downloadAuthorized(
        `/documents/${document.id}/download`,
        document.originalName,
      );
    } catch (err) {
      setError(err);
    } finally {
      setDownloading("");
    }
  }
  const expired = documents.filter(
    (document) =>
      document.active &&
      document.expiresAt &&
      Date.parse(document.expiresAt) < Date.now(),
  ).length;
  const upcoming = documents.filter(
    (document) =>
      document.active &&
      document.expiresAt &&
      Date.parse(document.expiresAt) >= Date.now() &&
      Date.parse(document.expiresAt) <= Date.now() + 30 * 86400000,
  ).length;
  return (
    <div className="stack">
      <PageHeader
        eyebrow="Archivo documental"
        title="Documentos"
        description="Conserva los soportes asociados a vehículos, conductores, viajes y empresas."
        actions={
          <>
            <button
              className="button secondary"
              disabled={loading}
              onClick={() => void load()}
            >
              <RefreshCw size={17} />
              Actualizar
            </button>
            {can("documentos:crear") && (
              <button className="button primary" onClick={() => open("new")}>
                <Plus size={17} />
                Adjuntar documento
              </button>
            )}
          </>
        }
      />
      <ErrorMessage error={error} />
      <div className="stats-grid">
        <Stat
          label="Documentos en la consulta"
          value={documents.length}
          icon={<FileText size={20} />}
        />
        <Stat
          label="Vencidos"
          value={expired}
          detail="Documentos activos de esta consulta"
          color="red"
        />
        <Stat
          label="Vencen en 30 días"
          value={upcoming}
          detail="Documentos activos de esta consulta"
          color="amber"
        />
      </div>
      <Card title="Archivo de soportes">
        <div className="filters">
          <label className="search-input">
            <Search size={18} />
            <input
              aria-label="Buscar documentos"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Nombre, categoría o recurso…"
            />
          </label>
          <select
            aria-label="Tipo de recurso"
            value={entityType}
            onChange={(event) => setEntityType(event.target.value)}
          >
            <option value="">Todos los recursos</option>
            {Object.entries(entityLabels).map(([type, label]) => (
              <option key={type} value={type}>
                {label}
              </option>
            ))}
          </select>
          <select
            aria-label="Estado del documento"
            value={active}
            onChange={(event) => setActive(event.target.value)}
          >
            <option value="true">Activos</option>
            <option value="false">Inactivos</option>
            <option value="all">Todos los estados</option>
          </select>
          <select
            aria-label="Vigencia del documento"
            value={days}
            onChange={(event) => setDays(event.target.value)}
          >
            <option value="">Todas las vigencias</option>
            <option value="0">Vencidos</option>
            <option value="30">Vencidos o por vencer en 30 días</option>
          </select>
        </div>
        {loading ? (
          <p role="status">Cargando documentos…</p>
        ) : visible.length ? (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Documento</th>
                  <th>Recurso</th>
                  <th>Vigencia</th>
                  <th>Registro</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((document) => (
                  <tr
                    key={document.id}
                    className={
                      document.id === params.get("id") ? "is-selected" : ""
                    }
                  >
                    <td>
                      <strong>{document.category}</strong>
                      <small>{document.originalName}</small>
                      <small>
                        {(document.size / 1024).toFixed(1)} KB ·{" "}
                        {document.mimeType}
                      </small>
                    </td>
                    <td>
                      {entityLabels[document.entityType]}
                      <small>{resourceName(document)}</small>
                    </td>
                    <td>
                      <span
                        className={`badge ${!document.active ? "gris" : document.expiresAt && Date.parse(document.expiresAt) < Date.now() ? "rojo" : "verde"}`}
                      >
                        {!document.active
                          ? "Inactivo"
                          : document.expiresAt &&
                              Date.parse(document.expiresAt) < Date.now()
                            ? "Vencido"
                            : "Activo"}
                      </span>
                      <small>
                        {document.expiresAt
                          ? `Vence: ${dateOnly(document.expiresAt)}`
                          : "Sin vencimiento registrado"}
                      </small>
                    </td>
                    <td className="small">{dateTime(document.createdAt)}</td>
                    <td>
                      <div className="form-actions">
                        {can("documentos:descargar") && document.active && (
                          <button
                            className="icon-button"
                            aria-label={`Descargar ${document.originalName}`}
                            disabled={Boolean(downloading)}
                            onClick={() => void download(document)}
                          >
                            <Download size={17} />
                          </button>
                        )}
                        {can("documentos:editar") && (
                          <button
                            className="icon-button"
                            aria-label={`Editar documento ${document.category}`}
                            onClick={() => open(document)}
                          >
                            <Pencil size={17} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          !error && (
            <EmptyState
              title="No hay documentos con estos filtros"
              description="Los archivos adjuntos aparecerán en esta consulta."
            />
          )
        )}
      </Card>
      {editing &&
        can(editing === "new" ? "documentos:crear" : "documentos:editar") && (
          <Modal
            title={
              editing === "new"
                ? "Adjuntar documento"
                : `Editar ${editing.category}`
            }
            onClose={() => {
              if (!busy) setEditing(null);
            }}
          >
            <form className="stack" onSubmit={save}>
              <ErrorMessage error={formError} />
              <fieldset disabled={busy} className="finance-fieldset">
                <div className="form-grid">
                  {editing === "new" && (
                    <>
                      <Field label="Tipo de recurso">
                        <select
                          value={association}
                          onChange={(event) => {
                            setAssociation(event.target.value as EntityType);
                            setEntityId("");
                          }}
                        >
                          {associations
                            .filter((item) => item.allowed)
                            .map((item) => (
                              <option key={item.type} value={item.type}>
                                {item.label}
                              </option>
                            ))}
                        </select>
                      </Field>
                      <Field label="Recurso asociado">
                        <select
                          required
                          value={entityId}
                          onChange={(event) => setEntityId(event.target.value)}
                        >
                          <option value="">Seleccionar recurso</option>
                          {associationOptions.map((item) => (
                            <option key={item.id} value={item.id}>
                              {item.label}
                            </option>
                          ))}
                        </select>
                      </Field>
                      <Field
                        label="Archivo"
                        hint="PDF, PNG o JPG. Máximo 8 MB."
                      >
                        <input
                          type="file"
                          required
                          accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg"
                          onChange={(event) =>
                            setFile(event.target.files?.[0] || null)
                          }
                        />
                      </Field>
                    </>
                  )}
                  <Field label="Categoría">
                    <input
                      required
                      minLength={2}
                      maxLength={80}
                      value={category}
                      onChange={(event) => setCategory(event.target.value)}
                      placeholder="Ej. Matrícula o licencia"
                    />
                  </Field>
                  <Field
                    label="Fecha de vencimiento"
                    hint="Opcional; al final del día en hora de Ecuador."
                  >
                    <input
                      type="date"
                      value={expires}
                      onChange={(event) => setExpires(event.target.value)}
                    />
                  </Field>
                </div>
                {editing !== "new" && (
                  <>
                    <label className="finance-checkbox">
                      <input
                        type="checkbox"
                        checked={enabled}
                        onChange={(event) => setEnabled(event.target.checked)}
                      />
                      <span>Documento activo</span>
                    </label>
                    <Field label="Motivo del cambio">
                      <textarea
                        required
                        minLength={5}
                        maxLength={1000}
                        rows={3}
                        value={motivo}
                        onChange={(event) => setMotivo(event.target.value)}
                      />
                    </Field>
                  </>
                )}
              </fieldset>
              <div className="form-actions">
                <button
                  type="button"
                  className="button secondary"
                  disabled={busy}
                  onClick={() => setEditing(null)}
                >
                  Cancelar
                </button>
                <button
                  className="button primary"
                  disabled={
                    busy || (editing === "new" && !associationOptions.length)
                  }
                >
                  {busy ? "Guardando…" : "Guardar documento"}
                </button>
              </div>
            </form>
          </Modal>
        )}
    </div>
  );
}
