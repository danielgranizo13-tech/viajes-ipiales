// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { permisos } from "@transporte/shared";
import { AppContext, type AppContextValue } from "../../app/context";
import { ApiError } from "../../lib/api/client";
import type { AppData, Permiso } from "../../types";
import MaestrosPage from "./pages/MaestrosPage";

function fixture() {
  const data: AppData = {
    companies: [
      { id: "company-1", name: "Andina real", ruc: "179001", active: true },
      { id: "company-2", name: "Empresa inactiva", ruc: null, active: false },
    ],
    trailers: [
      {
        id: "trailer-1",
        plate: "REM-001",
        companyId: "company-1",
        capacity: 30,
        active: true,
      },
    ],
    vehicles: [
      {
        id: "vehicle-1",
        plate: "ABC-001",
        company: "Andina real",
        companyId: "company-1",
        capacity: 30,
        blocked: false,
        active: true,
      },
      {
        id: "vehicle-2",
        plate: "IMP-002",
        company: "Andina real",
        companyId: "company-1",
        capacity: 0,
        blocked: false,
        active: false,
      },
    ],
    drivers: [
      {
        id: "driver-1",
        name: "Ana Conductora",
        phone: "0991234567",
        company: "Andina real",
        companyId: "company-1",
        active: true,
      },
      {
        id: "driver-2",
        name: "Conductor importado",
        phone: "",
        company: "Andina real",
        companyId: "company-1",
        active: false,
      },
    ],
    routes: [
      {
        id: "route-1",
        name: "Quito - Ipiales",
        origin: "Quito",
        destination: "Ipiales",
        country: "Colombia",
        cycleDays: 9,
        yellowHours: 48,
        active: true,
      },
    ],
    trips: [],
    audit: [],
    meta: { demo: true, currency: "USD", timeZone: "America/Guayaquil" },
  };
  return data;
}
function setup(allowed: readonly Permiso[] = permisos, data = fixture()) {
  const mutate = vi
    .fn()
    .mockImplementation(
      async (_path: string, _method: string, body: object) => ({
        id: "saved-id",
        ...body,
      }),
    );
  const notify = vi.fn();
  const context: AppContextValue = {
    user: {
      id: "u",
      name: "Admin pruebas",
      email: "qa@example.test",
      role: "ADMIN",
      permisos: [...allowed],
    },
    data,
    dashboard: { views: {}, meta: data.meta },
    accountingTrips: [],
    reportSummary: null,
    reportRecords: [],
    reportOptions: { routes: [], companies: [] },
    roles: [],
    permisos: [...allowed],
    can: (permission) => allowed.includes(permission),
    availability: [],
    refresh: vi.fn().mockResolvedValue(undefined),
    mutate: mutate as AppContextValue["mutate"],
    notify,
  };
  render(
    <AppContext.Provider value={context}>
      <MaestrosPage />
    </AppContext.Provider>,
  );
  return { mutate, notify, user: userEvent.setup(), data };
}
const tab = (name: string) =>
  within(screen.getByRole("group", { name: "Seleccionar catálogo" })).getByRole(
    "button",
    { name: new RegExp(name) },
  );
beforeEach(() => {
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", {
    configurable: true,
    value: function (this: HTMLDialogElement) {
      this.setAttribute("open", "");
    },
  });
  Object.defineProperty(HTMLDialogElement.prototype, "close", {
    configurable: true,
    value: function (this: HTMLDialogElement) {
      this.removeAttribute("open");
    },
  });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("Maestros conectados a catálogos reales", () => {
  it("reúne vehículos y conductores en un catálogo con una sola búsqueda", async () => {
    const { user } = setup();
    const tabs = within(screen.getByRole("group", { name: "Seleccionar catálogo" }));
    expect(tabs.getAllByRole("button")).toHaveLength(4);
    expect(tab("Vehículos y conductores").getAttribute("aria-pressed")).toBe("true");
    const directory = within(screen.getByRole("table", { name: "Vehículos y conductores" }));
    expect(directory.getByRole("button", { name: "Ver vehículo ABC-001" })).toBeTruthy();
    expect(directory.getByRole("button", { name: "Ver conductor Ana Conductora" })).toBeTruthy();
    await user.type(screen.getByLabelText("Buscar en vehículos y conductores"), "Ana");
    expect(directory.queryByRole("button", { name: "Ver vehículo ABC-001" })).toBeNull();
    expect(screen.getByRole("button", { name: "Editar conductor" })).toBeTruthy();
  });
  it("ofrece un único botón para registrar la placa y el conductor con una misma empresa", async () => {
    const { user, mutate } = setup();
    expect(screen.queryByRole("button", { name: /^Nuevo (vehículo|conductor)$/ })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Registrar vehículo y conductor" }));
    const dialog = within(screen.getByRole("dialog"));
    expect(dialog.queryByRole("option", { name: /^Solo (vehículo|conductor)$/ })).toBeNull();
    await user.type(dialog.getByLabelText("Placa"), "abc-023");
    await user.type(dialog.getByLabelText("Nombre completo"), "Ana Pérez");
    await user.type(dialog.getByLabelText("Teléfono"), "0991234567");
    await user.selectOptions(dialog.getByLabelText(/^Empresa/), "company-1");
    mutate.mockResolvedValueOnce({ vehicle: { id: "v" }, driver: { id: "d" } });
    await user.click(dialog.getByRole("button", { name: "Crear registro" }));
    expect(mutate).toHaveBeenCalledTimes(1);
    expect(mutate).toHaveBeenCalledWith("/vehicles/with-driver", "POST", {
      plate: "ABC-023", name: "Ana Pérez", phone: "0991234567", companyId: "company-1",
    });
    expect(screen.queryByRole("dialog")).toBeNull();
  });
  it("consulta empresas por ID y oculta altas/ediciones sin permiso", () => {
    setup(["empresas:leer"]);
    expect(screen.getByRole("table", { name: "Empresas" })).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Ver empresa Andina real" }),
    ).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Nueva empresa" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Editar empresa" })).toBeNull();
    expect(screen.queryByRole("button", { name: /Vehículos/ })).toBeNull();
  });
  it("crea empresa sin campos fiscales o permisos inventados", async () => {
    const { user, mutate, notify } = setup();
    await user.click(tab("Empresas"));
    await user.click(screen.getByRole("button", { name: "Nueva empresa" }));
    const dialog = within(screen.getByRole("dialog"));
    await user.type(
      dialog.getByLabelText("Nombre de la empresa"),
      "Transportes Norte",
    );
    await user.type(
      dialog.getByLabelText(/RUC \/ identificación fiscal/),
      "179999",
    );
    await user.click(dialog.getByRole("button", { name: "Crear registro" }));
    await waitFor(() =>
      expect(mutate).toHaveBeenCalledWith("/companies", "POST", {
        name: "Transportes Norte",
        ruc: "179999",
        active: true,
      }),
    );
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(notify).toHaveBeenCalled();
  });
  it("crea arrastre asociado al ID de empresa, sin pedir toneladas", async () => {
    const { user, mutate } = setup();
    await user.click(tab("Arrastres"));
    await user.click(screen.getByRole("button", { name: "Nuevo arrastre" }));
    const dialog = within(screen.getByRole("dialog"));
    await user.type(dialog.getByLabelText("Placa"), "rem-002");
    expect(dialog.queryByLabelText(/Capacidad/)).toBeNull();
    await user.selectOptions(dialog.getByLabelText(/^Empresa/), "company-1");
    await user.click(dialog.getByRole("button", { name: "Crear registro" }));
    await waitFor(() =>
      expect(mutate).toHaveBeenCalledWith("/trailers", "POST", {
        plate: "REM-002",
        companyId: "company-1",
        active: true,
      }),
    );
  });
  it("mantiene visibles los inactivos y completa sus datos antes de confirmar activación", async () => {
    const { user, mutate } = setup();
    expect(
      screen.getByRole("button", { name: "Ver vehículo IMP-002" }),
    ).toBeTruthy();
    await user.selectOptions(
      screen.getByLabelText("Filtrar por estado"),
      "inactive",
    );
    expect(
      screen.queryByRole("button", { name: "Ver vehículo ABC-001" }),
    ).toBeNull();
    await user.click(screen.getByRole("button", { name: "Activar" }));
    const form = screen.getByRole("form", { name: "Editar vehículo" });
    expect(within(form).queryByLabelText(/Capacidad/)).toBeNull();
    await user.click(
      within(form).getByRole("button", { name: "Guardar cambios" }),
    );
    expect(mutate).not.toHaveBeenCalled();
    await user.click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: "Confirmar activación",
      }),
    );
    await waitFor(() =>
      expect(mutate).toHaveBeenCalledWith("/vehicles/vehicle-2", "PATCH", {
        active: true,
      }),
    );
  });
  it("valida teléfono al activar un conductor importado", async () => {
    const { user, mutate } = setup();
    await user.click(tab("Vehículos y conductores"));
    await user.click(
      screen.getByRole("button", { name: "Ver conductor Conductor importado" }),
    );
    await user.click(screen.getByRole("button", { name: "Activar" }));
    const form = screen.getByRole("form", { name: "Editar conductor" });
    fireEvent.submit(form);
    expect((await screen.findByRole("alert")).textContent).toContain(
      "teléfono válido",
    );
    await user.type(within(form).getByLabelText("Teléfono"), "0999876543");
    await user.click(
      within(form).getByRole("button", { name: "Guardar cambios" }),
    );
    await user.click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: "Confirmar activación",
      }),
    );
    await waitFor(() =>
      expect(mutate).toHaveBeenCalledWith("/drivers/driver-2", "PATCH", {
        phone: "0999876543",
        active: true,
      }),
    );
  });
  it("desactiva con confirmación y sólo envía active, sin motivo no soportado", async () => {
    const { user, mutate } = setup();
    await user.click(tab("Empresas"));
    await user.click(screen.getByRole("button", { name: "Desactivar" }));
    expect(mutate).not.toHaveBeenCalled();
    const dialog = within(screen.getByRole("dialog"));
    expect(dialog.queryByLabelText(/motivo/i)).toBeNull();
    await user.click(
      dialog.getByRole("button", { name: "Confirmar desactivación" }),
    );
    await waitFor(() =>
      expect(mutate).toHaveBeenCalledWith("/companies/company-1", "PATCH", {
        active: false,
      }),
    );
  });
  it("preserva cambios escritos ante un conflicto 409 y permite corregir/reintentar", async () => {
    const { user, mutate } = setup();
    mutate.mockRejectedValueOnce(
      new ApiError(409, "El vehículo participa en un viaje activo."),
    );
    await user.click(screen.getByRole("button", { name: "Editar vehículo" }));
    const form = screen.getByRole("form", { name: "Editar vehículo" });
    await user.clear(within(form).getByLabelText("Placa"));
    await user.type(within(form).getByLabelText("Placa"), "ABC-035");
    await user.click(
      within(form).getByRole("button", { name: "Guardar cambios" }),
    );
    expect((await screen.findByRole("alert")).textContent).toContain(
      "viaje activo",
    );
    expect(
      (within(form).getByLabelText("Placa") as HTMLInputElement).value,
    ).toBe("ABC-035");
    expect(
      within(form)
        .getByRole("button", { name: "Guardar cambios" })
        .hasAttribute("disabled"),
    ).toBe(false);
  });
  it("rechaza anticipación del semáforo amarillo mayor que el ciclo y envía sólo campos editados", async () => {
    const { user, mutate } = setup();
    await user.click(tab("Rutas"));
    await user.click(screen.getByRole("button", { name: "Editar ruta" }));
    const form = screen.getByRole("form", { name: "Editar ruta" });
    await user.clear(within(form).getByLabelText(/Ciclo previsto/));
    await user.type(within(form).getByLabelText(/Ciclo previsto/), "1");
    await user.click(
      within(form).getByRole("button", { name: "Guardar cambios" }),
    );
    expect((await screen.findByRole("alert")).textContent).toContain(
      "anticipación del semáforo amarillo",
    );
    expect(mutate).not.toHaveBeenCalled();
    await user.clear(within(form).getByLabelText(/Anticipación del semáforo amarillo/));
    await user.type(within(form).getByLabelText(/Anticipación del semáforo amarillo/), "12");
    await user.click(
      within(form).getByRole("button", { name: "Guardar cambios" }),
    );
    await waitFor(() =>
      expect(mutate).toHaveBeenCalledWith("/routes/route-1", "PATCH", {
        cycleDays: 1,
        yellowHours: 12,
      }),
    );
  });
  it("asigna la pareja fija con motivo desde el catálogo", async () => {
    const { user, mutate } = setup();
    await user.click(tab("Vehículos"));
    await user.click(screen.getByRole("button", { name: "Asignar conductor fijo" }));
    const form = screen.getByRole("form", { name: "Pareja fija de ABC-001" });
    await user.selectOptions(within(form).getByLabelText("Conductor fijo"), "driver-1");
    await user.type(within(form).getByLabelText("Motivo del vínculo o reemplazo"), "Asignación revisada");
    await user.click(within(form).getByRole("button", { name: "Guardar pareja fija" }));
    await waitFor(() => expect(mutate).toHaveBeenCalledWith("/vehicles/vehicle-1/driver", "PATCH", {
      driverId: "driver-1",
      reason: "Asignación revisada",
    }));
  });
  it("bloquea edición de un recurso usado por un viaje operativo", () => {
    const data = fixture();
    data.trips.push({
      id: "trip-1",
      code: "VJ-OCUPADO",
      vehicleId: "vehicle-1",
      driverId: "driver-1",
      routeId: "route-1",
      trailerId: "trailer-1",
      companyId: "company-1",
      stage: "PROGRAMADO",
      departureAt: "2026-11-17T12:00:00Z",
      estimatedAvailableAt: "2026-11-26T12:00:00Z",
      blocked: false,
      client: "Cliente prueba",
      cargo: "Carga",
      events: [],
    });
    setup(permisos, data);
    expect(screen.getByRole("status").textContent).toContain("VJ-OCUPADO");
    expect(
      screen
        .getByRole("button", { name: "Editar vehículo" })
        .hasAttribute("disabled"),
    ).toBe(true);
    expect(
      screen
        .getByRole("button", { name: "Desactivar" })
        .hasAttribute("disabled"),
    ).toBe(true);
  });
  it("evita doble envío mientras espera al servidor", async () => {
    const { user, mutate } = setup();
    let resolve!: (value: object) => void;
    mutate.mockImplementationOnce(
      () =>
        new Promise((done) => {
          resolve = done;
        }),
    );
    await user.click(tab("Empresas"));
    await user.click(screen.getByRole("button", { name: "Desactivar" }));
    await user.dblClick(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: "Confirmar desactivación",
      }),
    );
    expect(mutate).toHaveBeenCalledTimes(1);
    resolve({ id: "company-1", name: "Andina real", active: false });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });
});
