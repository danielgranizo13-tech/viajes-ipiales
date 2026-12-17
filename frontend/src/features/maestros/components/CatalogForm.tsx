import { useState, type ChangeEvent, type FormEvent } from "react";
import { Save } from "lucide-react";
import { ErrorMessage, Field } from "../../../components/ui";
import type { Company, Driver, Route, Trailer, Vehicle } from "../../../types";
import { catalogs, type Catalog, type CatalogEntity } from "../catalog";

type Values = Record<string, string>;
function initialValues(catalog: Catalog, item?: CatalogEntity): Values {
  const base = { active: item?.active === false ? "false" : "true" };
  if (catalog === "empresas") {
    const company = item as Company | undefined;
    return { ...base, name: company?.name ?? "", ruc: company?.ruc ?? "" };
  }
  if (catalog === "rutas") {
    const route = item as Route | undefined;
    return {
      ...base,
      name: route?.name ?? "",
      origin: route?.origin ?? "",
      destination: route?.destination ?? "",
      country: route?.country ?? "Colombia",
      cycleDays: String(route?.cycleDays ?? 9),
      yellowHours: String(route?.yellowHours ?? 48),
    };
  }
  const resource = item as Vehicle | Driver | Trailer | undefined;
  const company = resource && "company" in resource ? resource.company : "";
  if (catalog === "conductores") {
    const driver = item as Driver | undefined;
    return {
      ...base,
      name: driver?.name ?? "",
      phone: driver?.phone ?? "",
      companyId: resource?.companyId ?? "",
      company,
    };
  }
  const unit = item as Vehicle | Trailer | undefined;
  return {
    ...base,
    plate: unit?.plate ?? "",
    companyId: resource?.companyId ?? "",
    company,
  };
}
function payload(
  catalog: Catalog,
  values: Values,
  editing: boolean,
  selectCompany: boolean,
): Record<string, unknown> {
  const active = values.active === "true";
  if (catalog === "empresas")
    return { name: values.name.trim(), ruc: values.ruc.trim() || null, active };
  if (catalog === "rutas")
    return {
      name: values.name.trim(),
      origin: values.origin.trim(),
      destination: values.destination.trim(),
      country: values.country,
      cycleDays: Number(values.cycleDays),
      yellowHours: Number(values.yellowHours),
      ...(editing ? { active } : {}),
    };
  const company =
    selectCompany || catalog === "arrastres"
      ? { companyId: values.companyId }
      : { company: values.company.trim() };
  if (catalog === "conductores")
    return {
      name: (values.name ?? "").trim(),
      phone: (values.phone ?? "").trim(),
      ...company,
      ...(editing ? { active } : {}),
    };
  return {
    plate: (values.plate ?? "").trim().toUpperCase(),
    ...company,
    ...(editing || catalog === "arrastres" ? { active } : {}),
  };
}
export default function CatalogForm({
  catalog,
  item,
  initialActive,
  withDriver = false,
  companies,
  canReadCompanies,
  busy,
  error,
  onSave,
  onCancel,
}: {
  catalog: Catalog;
  item?: CatalogEntity;
  initialActive?: boolean;
  withDriver?: boolean;
  companies: Company[];
  canReadCompanies: boolean;
  busy: boolean;
  error: unknown;
  onSave: (body: Record<string, unknown>) => void;
  onCancel: () => void;
}) {
  const [values, setValues] = useState<Values>(() => ({
    ...initialValues(catalog, item),
    ...(initialActive === undefined ? {} : { active: String(initialActive) }),
  }));
  const [validation, setValidation] = useState<unknown>(null);
  const active = values.active === "true";
  const selectCompany = canReadCompanies || catalog === "arrastres";
  const initial = payload(
    catalog,
    initialValues(catalog, item),
    Boolean(item),
    selectCompany,
  );
  const current = payload(catalog, values, Boolean(item), selectCompany);
  const dirty =
    !item || Object.keys(current).some((key) => current[key] !== initial[key]);
  const change = (name: string, value: string) => {
    setValues((previous) => ({ ...previous, [name]: value }));
    setValidation(null);
  };
  const input = (name: string) => ({
    name,
    value: values[name] ?? "",
    onChange: (event: ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
      change(name, event.target.value),
    disabled: busy,
  });
  const hasCompany =
    catalog === "vehiculos" ||
    catalog === "conductores" ||
    catalog === "arrastres";
  const currentResource = item as Vehicle | Driver | Trailer | undefined;
  const missingCurrentCompany =
    currentResource?.companyId &&
    !companies.some((company) => company.id === currentResource.companyId);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !dirty) return;
    if (
      catalog === "rutas" &&
      Number(values.yellowHours) > Number(values.cycleDays) * 24
    ) {
      setValidation(
        new Error("La anticipación del semáforo amarillo no puede superar el ciclo de la ruta."),
      );
      return;
    }
    if (
      active &&
      (catalog === "conductores" || withDriver) &&
      (!/^[+\d\s().-]{5,30}$/.test(values.phone) ||
        values.phone.replace(/\D/g, "").length < 5)
    ) {
      setValidation(
        new Error(
          "Completa un teléfono válido con al menos cinco dígitos para activar el conductor.",
        ),
      );
      return;
    }
    if (
      active &&
      hasCompany &&
      selectCompany &&
      companies.find((company) => company.id === values.companyId)?.active ===
        false
    ) {
      setValidation(
        new Error("Selecciona una empresa activa para habilitar el recurso."),
      );
      return;
    }
    const body = item
      ? Object.fromEntries(
          Object.entries(current).filter(
            ([key, value]) => value !== initial[key],
          ),
        )
      : current;
    onSave(withDriver ? { ...body, name: (values.name ?? "").trim(), phone: (values.phone ?? "").trim() } : body);
  }
  return (
    <form
      className="masters-form"
      aria-label={
        item
          ? `Editar ${catalogs[catalog].singular}`
          : withDriver ? "Registrar vehículo y conductor" : catalogs[catalog].newLabel
      }
      onSubmit={submit}
    >
      <ErrorMessage error={validation || error} />
      <div className="form-grid">
        {(catalog === "vehiculos" || catalog === "arrastres") && (
          <Field label="Placa">
            <input
              {...input("plate")}
              required
              maxLength={catalog === "arrastres" ? 30 : 20}
              autoFocus
              autoComplete="off"
            />
          </Field>
        )}
        {(catalog === "conductores" || withDriver) && (
          <>
            <Field label="Nombre completo">
              <input
                {...input("name")}
                required
                maxLength={120}
                autoFocus={!withDriver}
                autoComplete="name"
              />
            </Field>
            <Field
              label="Teléfono"
              hint={
                !active
                  ? "Completa el teléfono antes de activar el conductor."
                  : undefined
              }
            >
              <input
                {...input("phone")}
                type="tel"
                required={active}
                maxLength={30}
                autoComplete="tel"
              />
            </Field>
          </>
        )}
        {catalog === "empresas" && (
          <>
            <Field label="Nombre de la empresa">
              <input
                {...input("name")}
                required
                maxLength={150}
                autoFocus
                autoComplete="organization"
              />
            </Field>
            <Field
              label="RUC / identificación fiscal"
              hint="Opcional. Registra el identificador real de la empresa."
            >
              <input {...input("ruc")} maxLength={40} autoComplete="off" />
            </Field>
          </>
        )}
        {hasCompany && (
          <div className="full">
            {selectCompany ? (
              <Field
                label="Empresa"
                hint="Selecciona la empresa titular del recurso."
              >
                <select {...input("companyId")} required>
                  <option value="">Selecciona una empresa</option>
                  {missingCurrentCompany && (
                    <option value={currentResource.companyId!}>
                      {("company" in currentResource &&
                        currentResource.company) ||
                        "Empresa actual"}
                    </option>
                  )}
                  {companies.map((company) => (
                    <option key={company.id} value={company.id}>
                      {company.name}
                      {!company.active ? " · Inactiva" : ""}
                    </option>
                  ))}
                </select>
              </Field>
            ) : (
              <Field
                label="Empresa"
                hint="Escribe el nombre registrado. Crear una empresa nueva requiere permiso para administrar empresas."
              >
                <input {...input("company")} required maxLength={150} />
              </Field>
            )}
            {selectCompany && !companies.length && !missingCurrentCompany && (
              <p className="masters-hint">
                Primero registra una empresa en el catálogo Empresas o solicita
                acceso a su consulta.
              </p>
            )}
          </div>
        )}
        {catalog === "rutas" && (
          <>
            <Field label="Nombre de la ruta">
              <input {...input("name")} required maxLength={150} autoFocus />
            </Field>
            <Field label="País de destino">
              <select {...input("country")}>
                <option>Colombia</option>
                <option>Perú</option>
              </select>
            </Field>
            <Field label="Lugar de salida">
              <input {...input("origin")} required maxLength={120} />
            </Field>
            <Field label="Lugar de llegada">
              <input {...input("destination")} required maxLength={120} />
            </Field>
            <Field
              label="Ciclo previsto (días)"
              hint="Carga, viaje, descarga, retorno y descanso."
            >
              <input
                {...input("cycleDays")}
                type="number"
                min="0.5"
                max="120"
                step="0.5"
                required
              />
            </Field>
            <Field
              label="Anticipación del semáforo amarillo (horas)"
              hint="Cuántas horas antes de la disponibilidad prevista se muestra el vehículo en amarillo."
            >
              <input
                {...input("yellowHours")}
                type="number"
                min="1"
                max="720"
                step="1"
                required
              />
            </Field>
          </>
        )}
        {(item || catalog === "empresas" || catalog === "arrastres") && (
          <div className="full">
            <Field
              label="Estado del registro"
              hint="Un registro inactivo conserva su historial y no admite nuevas asignaciones."
            >
              <select {...input("active")}>
                <option value="true">Activo</option>
                <option value="false">Inactivo</option>
              </select>
            </Field>
          </div>
        )}
      </div>
      <div className="form-actions">
        <button
          type="button"
          className="button secondary"
          disabled={busy}
          onClick={onCancel}
        >
          Cancelar
        </button>
        <button
          type="submit"
          className="button primary"
          disabled={busy || !dirty}
        >
          <Save size={16} />
          {busy ? "Guardando…" : item ? "Guardar cambios" : "Crear registro"}
        </button>
      </div>
    </form>
  );
}
