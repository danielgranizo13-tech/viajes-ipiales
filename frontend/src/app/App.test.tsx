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
import { MemoryRouter, useLocation } from "react-router-dom";
import { ROLES, permisosPorRol } from "@transporte/shared";
import App from "./App";
import { tokenKey } from "../lib/api/client";
import type { ImportPreview, ImportRow } from "../features/importacion/types";
import type {
  AccountingTrip,
  AppData,
  AvailabilityRow,
  Dashboard,
  ReportSummary,
  Role,
  RolePermissions,
  User,
} from "../types";

const testToken = "session-only-for-ui-tests";
function fixture(role: Role) {
  const user: User = {
    id: "user-test",
    name: "Ana Pruebas",
    email: "ana@example.test",
    role,
    active: true,
    permisos: [...permisosPorRol[role]],
  };
  const data: AppData = {
    vehicles: [
      {
        id: "vehicle-busy",
        plate: "TEST-101",
        company: "Transporte de prueba",
        capacity: 30,
        blocked: false,
      },
      {
        id: "vehicle-free",
        plate: "TEST-202",
        company: "Transporte de prueba",
        capacity: 28,
        blocked: false,
      },
    ],
    drivers: [
      {
        id: "driver-busy",
        name: "Conductor Asignado",
        phone: "000000001",
        company: "Transporte de prueba",
      },
      {
        id: "driver-free",
        name: "Conductor Libre",
        phone: "000000002",
        company: "Transporte de prueba",
      },
    ],
    routes: [
      {
        id: "route-test",
        name: "Ruta de prueba Ipiales",
        origin: "Quito",
        destination: "Ipiales",
        country: "Colombia",
        cycleDays: 9,
        yellowHours: 48,
      },
    ],
    trips: [
      {
        id: "trip-test",
        code: "VJ-TEST-001",
        vehicleId: "vehicle-busy",
        driverId: "driver-busy",
        routeId: "route-test",
        departureAt: "2026-11-17T15:00:00.000Z",
        estimatedAvailableAt: "2026-11-26T15:00:00.000Z",
        stage: "CARGANDO",
        cargo: "Carga de prueba",
        client: "Cliente de prueba",
        blocked: false,
        events: [
          {
            id: "event-test",
            stage: "CARGANDO",
            at: "2026-11-17T15:00:00.000Z",
            note: "Carga confirmada para prueba",
            userName: user.name,
          },
        ],
      },
    ],
    audit: [],
    users: [user],
    meta: { demo: true, currency: "USD", timeZone: "America/Guayaquil" },
  };
  const accountingTrips: AccountingTrip[] = [
    {
      id: "trip-test",
      code: "VJ-TEST-001",
      client: "Cliente de prueba",
      cargo: "Carga de prueba",
      departureAt: "2026-11-17T15:00:00.000Z",
      stage: "CARGANDO",
      routeName: "Ruta de prueba Ipiales",
      country: "Colombia",
      accounting: {
        currency: "USD",
        freight: 2800,
        cost: 1800,
        fuel: 300,
        advance: 500,
        invoice: "TEST-FACT-001",
        paid: false,
        closed: false,
      },
    },
  ];
  const summary: ReportSummary = {
    totalTrips: 1,
    activeTrips: 1,
    completedTrips: 0,
    cancelledTrips: 0,
    currency: "USD",
    freight: 2800,
    costs: 2100,
    margin: 700,
    totalsByCurrency: [
      {
        currency: "USD",
        freight: 2800,
        costs: 2100,
        margin: 700,
        pending: 2800,
      },
    ],
    byRoute: [
      {
        name: "Ruta de prueba Ipiales",
        country: "Colombia",
        currency: "USD",
        trips: 1,
        freight: 2800,
        costs: 2100,
        margin: 700,
      },
    ],
  };
  const dashboard: Dashboard = {
    views: {
      ...(user.permisos.includes("dashboard:operativo")
        ? {
            operativo: {
              activeTrips: 1,
              availableVehicles: 1,
              soonAvailableVehicles: 0,
              blockedVehicles: 0,
              overdueTrips: 0,
            },
          }
        : {}),
      ...(user.permisos.includes("dashboard:financiero")
        ? {
            financiero: {
              currency: "USD" as const,
              freight: 2800,
              costs: 2100,
              margin: 700,
              pending: 2800,
              closedTrips: 0,
              totalsByCurrency: summary.totalsByCurrency,
            },
          }
        : {}),
      ...(user.permisos.includes("dashboard:ejecutivo")
        ? { ejecutivo: summary }
        : {}),
    },
    meta: data.meta,
  };
  const availability: AvailabilityRow[] = [
    {
      vehicle: data.vehicles[0],
      tripId: "trip-test",
      color: "rojo",
      label: "En operación",
      reason: "Ciclo en curso",
      estimatedAvailableAt: data.trips[0].estimatedAvailableAt ?? null,
      remainingHours: 216,
    },
    {
      vehicle: data.vehicles[1],
      tripId: null,
      color: "verde",
      label: "Disponible",
      reason: "Sin viaje activo",
      estimatedAvailableAt: null,
      remainingHours: null,
    },
  ];
  const roles: RolePermissions[] = ROLES.map((item) => ({
    role: item,
    permisos: [...permisosPorRol[item]],
    updatedAt: null,
    updatedBy: null,
  }));
  return {
    user,
    data,
    accountingTrips,
    summary,
    dashboard,
    availability,
    roles,
  };
}
function json(value: unknown, status = 200) {
  return new Response(JSON.stringify(value), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}
function mockApi(role: Role) {
  const state = fixture(role);
  const fetchMock = vi.fn(
    async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
      const path = String(input);
      if (path === "/api/auth/login" && init?.method === "POST")
        return json({ token: testToken, user: state.user });
      if (path === "/api/auth/me") return json(state.user);
      if (path === "/api/dashboard") return json(state.dashboard);
      if (path === "/api/trips") return json(state.data.trips);
      if (path === "/api/vehicles") return json(state.data.vehicles);
      if (path === "/api/drivers") return json(state.data.drivers);
      if (path === "/api/routes") return json(state.data.routes);
      if (path === "/api/companies")
        return json([
          { id: "company-test", name: "Transporte de prueba", active: true },
        ]);
      if (path === "/api/trailers") return json([]);
      if (path === "/api/availability") return json(state.availability);
      if (path === "/api/accounting/trips") return json(state.accountingTrips);
      if (path === "/api/reports")
        return json({
          summary: state.summary,
          records: state.accountingTrips,
          options: {
            routes: ["Ruta de prueba Ipiales"],
            companies: ["Transporte de prueba"],
          },
        });
      if (path === "/api/reports/summary") return json(state.summary);
      if (path === "/api/users") return json(state.data.users);
      if (path === "/api/audit") return json(state.data.audit);
      if (path === "/api/roles") return json(state.roles);
      if (path.startsWith("/api/roles/") && path.endsWith("/permisos"))
        return json(
          state.roles.find((item) => item.role === path.split("/")[3]),
        );
      throw new Error(`Solicitud inesperada: ${init?.method || "GET"} ${path}`);
    },
  );
  vi.stubGlobal("fetch", fetchMock);
  return { ...state, fetchMock };
}
function CurrentLocation() {
  const location = useLocation();
  return (
    <output data-testid="current-location">
      {location.pathname}
      {location.search}
    </output>
  );
}
function renderApp(path = "/") {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <CurrentLocation />
      <App />
    </MemoryRouter>,
  );
}
function paths(mock: ReturnType<typeof mockApi>["fetchMock"]) {
  return mock.mock.calls.map(([input]) => String(input));
}
beforeEach(() => {
  sessionStorage.clear();
  vi.stubGlobal("scrollTo", vi.fn());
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
  sessionStorage.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("Acceso por permisos y proyecciones autorizadas", () => {
  it("importa únicamente las filas válidas seleccionadas y conserva el modo histórico sin contabilidad por defecto", async () => {
    const state = mockApi("ADMIN");
    const original = state.fetchMock.getMockImplementation()!;
    const values: ImportRow["values"] = {
      date: "2026-01-05T17:00:00Z",
      driver: "Conductor histórico",
      plate: "HIST001",
      trailer: "",
      company: "Empresa histórica",
      route: "Ipiales",
      routeId: "route-test",
      cargo: "Carga histórica",
      client: "Cliente histórico",
      reference: "REF001",
      freight: 0,
      cost: 0,
      fuel: 0,
      advance: 0,
      invoice: "",
    };
    const row: ImportRow = {
      rowNumber: 2,
      fingerprint: "row-two",
      duplicate: false,
      issues: [],
      warnings: ["Los importes se conservan en el origen."],
      values,
      original: {
        "1:FECHA": "05/01/2026",
        "2:CONDUCTOR": "Conductor histórico",
      },
    };
    const preview: ImportPreview = {
      batchId: "batch-test",
      fileName: "historicos.xlsx",
      createdAt: "2026-11-17T18:00:00Z",
      currency: "USD",
      includeFinancials: false,
      sheetName: "IPIALES",
      headerRow: 1,
      headers: [
        { column: 1, label: "FECHA" },
        { column: 2, label: "CONDUCTOR" },
        { column: 3, label: "PLACA" },
        { column: 4, label: "EMPRESA" },
        { column: 5, label: "RUTA" },
      ],
      sheets: [{ name: "IPIALES", rows: 4 }],
      suggestedMapping: { date: 1, driver: 2, plate: 3, company: 4, route: 5 },
      mapping: { date: 1, driver: 2, plate: 3, company: 4, route: 5 },
      routeValues: ["Ipiales"],
      rows: [
        row,
        {
          ...row,
          rowNumber: 3,
          fingerprint: "row-three",
          issues: ["Fecha inválida"],
        },
        { ...row, rowNumber: 4, fingerprint: "row-four", duplicate: true },
      ],
      summary: {
        total: 3,
        valid: 1,
        invalid: 1,
        duplicates: 1,
        warnings: 3,
        currencies: [],
        requiresReview: true,
      },
    };
    state.fetchMock.mockImplementation(async (input, init) => {
      const path = String(input);
      if (path === "/api/import/history") return json([]);
      if (path === "/api/import/preview") return json(preview, 201);
      if (path === "/api/import/confirm")
        return json(
          {
            batchId: "batch-test",
            alreadyConfirmed: false,
            imported: 1,
            notSelected: 2,
            createdResources: {
              companies: 0,
              vehicles: 0,
              drivers: 0,
              trailers: 0,
            },
          },
          201,
        );
      return original(input, init);
    });
    sessionStorage.setItem(tokenKey, testToken);
    const user = userEvent.setup();
    renderApp("/importacion");
    await screen.findByRole("heading", { name: "Importar desde Excel" });
    await user.upload(
      screen.getByLabelText(/^Archivo Excel/),
      new File(["fixture"], "historicos.xlsx", {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      }),
    );
    expect(
      (screen.getByLabelText(/^Archivo Excel/) as HTMLInputElement).files
        ?.length,
    ).toBe(1);
    /* jsdom mantiene la validez nativa del file input separada del FileList de user-event. */ fireEvent.submit(
      screen.getByRole("button", { name: "Validar archivo" }).closest("form")!,
    );
    await screen.findByLabelText("Importar fila 2");
    const upload = state.fetchMock.mock.calls.find(
      ([path]) => String(path) === "/api/import/preview",
    )![1]!;
    expect(upload.body).toBeInstanceOf(FormData);
    expect(
      JSON.parse(String((upload.body as FormData).get("options")))
        .includeFinancials,
    ).toBe(false);
    expect(
      (upload.headers as Record<string, string>)["Content-Type"],
    ).toBeUndefined();
    expect(
      (screen.getByLabelText("Importar fila 3") as HTMLInputElement).disabled,
    ).toBe(true);
    expect(
      (screen.getByLabelText("Importar fila 4") as HTMLInputElement).disabled,
    ).toBe(true);
    await user.click(
      screen.getByRole("button", { name: "Seleccionar todas las válidas" }),
    );
    await user.type(
      screen.getByLabelText("Motivo de la importación"),
      "Carga inicial de registros históricos",
    );
    await user.click(
      screen.getByLabelText(/^Entiendo que estos datos son históricos/),
    );
    await user.click(screen.getByLabelText(/^Entiendo que los vehículos/));
    await user.click(
      screen.getByRole("button", { name: "Importar 1 filas seleccionadas" }),
    );
    await screen.findByRole("heading", {
      name: "1 registros históricos guardados",
    });
    expect(state.fetchMock).toHaveBeenCalledWith(
      "/api/import/confirm",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          batchId: "batch-test",
          selectedRows: [2],
          motivo: "Carga inicial de registros históricos",
          acknowledgeHistorical: true,
          acknowledgeNewResources: true,
        }),
      }),
    );
  });
  it("adjunta un documento con autenticación, asociación y fecha de vencimiento", async () => {
    const state = mockApi("SUPERVISOR");
    const original = state.fetchMock.getMockImplementation()!;
    const saved = {
      id: "doc-test",
      originalName: "licencia.pdf",
      mimeType: "application/pdf",
      size: 24,
      entityType: "VEHICLE",
      entityId: "vehicle-busy",
      category: "Licencia de operación",
      expiresAt: "2027-01-01T04:59:00.000Z",
      createdAt: "2026-11-17T18:00:00Z",
      createdBy: "user-test",
      active: true,
    };
    let created = false;
    state.fetchMock.mockImplementation(async (input, init) => {
      const path = String(input);
      if (path === "/api/documents" && init?.method === "POST") {
        created = true;
        return json(saved, 201);
      }
      if (path === "/api/documents?active=true")
        return json(created ? [saved] : []);
      return original(input, init);
    });
    sessionStorage.setItem(tokenKey, testToken);
    const user = userEvent.setup();
    renderApp("/documentos");
    await screen.findByRole("heading", { name: "Documentos" });
    await user.click(
      screen.getByRole("button", { name: "Adjuntar documento" }),
    );
    const dialog = within(screen.getByRole("dialog"));
    await user.selectOptions(
      dialog.getByLabelText("Recurso asociado"),
      "vehicle-busy",
    );
    await user.upload(
      dialog.getByLabelText(/^Archivo/),
      new File(["%PDF-1.4 test document"], "licencia.pdf", {
        type: "application/pdf",
      }),
    );
    await user.type(
      dialog.getByLabelText("Categoría"),
      "Licencia de operación",
    );
    fireEvent.change(dialog.getByLabelText(/^Fecha de vencimiento/), {
      target: { value: "2026-12-31" },
    });
    expect(
      (dialog.getByLabelText(/^Archivo/) as HTMLInputElement).files?.length,
    ).toBe(1);
    /* La selección de archivo ya se verificó; dispara el envío en jsdom. */ fireEvent.submit(
      dialog
        .getByRole("button", { name: "Guardar documento" })
        .closest("form")!,
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.getByText("licencia.pdf")).toBeTruthy();
    const upload = state.fetchMock.mock.calls.find(
      ([path, init]) =>
        String(path) === "/api/documents" && init?.method === "POST",
    )![1]!;
    const body = upload.body as FormData;
    expect(body.get("entityType")).toBe("VEHICLE");
    expect(body.get("entityId")).toBe("vehicle-busy");
    expect(body.get("expiresAt")).toBe("2027-01-01T04:59:00.000Z");
    expect((upload.headers as Record<string, string>).Authorization).toBe(
      `Bearer ${testToken}`,
    );
  });
  it("consulta filtros en el servidor y descarga CSV y PDF con la misma selección aplicada", async () => {
    const state = mockApi("CONTADOR");
    const original = state.fetchMock.getMockImplementation()!;
    const query =
      "?from=2026-11-01&to=2026-11-30&route=Ruta+de+prueba+Ipiales&company=Transporte+de+prueba&currency=USD&status=por-cobrar";
    state.fetchMock.mockImplementation(async (input, init) => {
      const path = String(input);
      if (path === `/api/reports${query}`)
        return json({
          summary: state.summary,
          records: state.accountingTrips,
          options: {
            routes: ["Ruta de prueba Ipiales"],
            companies: ["Transporte de prueba"],
          },
        });
      if (path === `/api/reports/excel${query}`)
        return new Response("xlsx fixture", {
          headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" },
        });
      if (path === `/api/reports/pdf${query}`)
        return new Response("%PDF-1.4 fixture", {
          headers: { "Content-Type": "application/pdf" },
        });
      return original(input, init);
    });
    Object.defineProperty(URL, "createObjectURL", {
      configurable: true,
      value: vi.fn(() => "blob:test-download"),
    });
    Object.defineProperty(URL, "revokeObjectURL", {
      configurable: true,
      value: vi.fn(),
    });
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    sessionStorage.setItem(tokenKey, testToken);
    const user = userEvent.setup();
    renderApp("/reportes");
    await screen.findByRole("heading", { name: "Reportes e indicadores" });
    fireEvent.change(screen.getByLabelText("Desde"), {
      target: { value: "2026-11-01" },
    });
    fireEvent.change(screen.getByLabelText("Hasta"), {
      target: { value: "2026-11-30" },
    });
    await user.selectOptions(
      screen.getByLabelText("Ruta"),
      "Ruta de prueba Ipiales",
    );
    await user.selectOptions(
      screen.getByLabelText("Empresa"),
      "Transporte de prueba",
    );
    await user.selectOptions(screen.getByLabelText("Moneda"), "USD");
    await user.selectOptions(
      screen.getByLabelText("Estado contable"),
      "por-cobrar",
    );
    expect(
      (
        screen.getByRole("button", {
          name: "Exportar selección · Excel",
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
    await user.click(screen.getByRole("button", { name: "Aplicar filtros" }));
    await waitFor(() =>
      expect(paths(state.fetchMock)).toContain(`/api/reports${query}`),
    );
    await waitFor(() =>
      expect(
        (
          screen.getByRole("button", {
            name: "Exportar selección · Excel",
          }) as HTMLButtonElement
        ).disabled,
      ).toBe(false),
    );
    await user.click(
      screen.getByRole("button", { name: "Exportar selección · Excel" }),
    );
    await screen.findByText("Excel de la selección descargado.");
    await user.click(
      screen.getByRole("button", { name: "Descargar selección · PDF" }),
    );
    await screen.findByText("PDF de la selección descargado.");
    expect(paths(state.fetchMock)).toContain(`/api/reports/excel${query}`);
    expect(paths(state.fetchMock)).toContain(`/api/reports/pdf${query}`);
  });
  it("no envía campos derivados cuando el viaje ya tiene detalle contable", async () => {
    const state = mockApi("CONTADOR");
    const original = state.fetchMock.getMockImplementation()!;
    state.fetchMock.mockImplementation(async (input, init) => {
      const path = String(input);
      if (path === "/api/accounting/trips/trip-test/ledger")
        return json({
          detailed: true,
          accounting: state.accountingTrips[0].accounting,
        });
      if (
        path === "/api/trips/trip-test/accounting" &&
        init?.method === "PATCH"
      ) {
        Object.assign(
          state.accountingTrips[0].accounting,
          JSON.parse(String(init.body)),
        );
        return json(state.accountingTrips[0]);
      }
      return original(input, init);
    });
    sessionStorage.setItem(tokenKey, testToken);
    const user = userEvent.setup();
    renderApp("/contabilidad");
    await screen.findByRole("heading", { name: "Contabilidad y liquidación" });
    await user.click(screen.getByRole("button", { name: "Editar y liquidar" }));
    await screen.findByRole("dialog");
    const dialog = within(screen.getByRole("dialog"));
    expect(
      (dialog.getByLabelText("Flete al cliente (USD)") as HTMLInputElement)
        .disabled,
    ).toBe(true);
    expect(
      (dialog.getByLabelText("Número de factura") as HTMLInputElement).readOnly,
    ).toBe(true);
    await user.clear(dialog.getByLabelText("Anticipo (USD)"));
    await user.type(dialog.getByLabelText("Anticipo (USD)"), "600");
    await user.click(dialog.getByLabelText("Cerrar la contabilidad del viaje"));
    await user.click(
      dialog.getByRole("button", { name: "Guardar y cerrar contabilidad" }),
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(state.fetchMock).toHaveBeenCalledWith(
      "/api/trips/trip-test/accounting",
      expect.objectContaining({
        method: "PATCH",
        body: JSON.stringify({ advance: 600, closed: true }),
      }),
    );
  });
  it("no inicia una sesión con el challenge TOTP y espera el código antes de consultar datos", async () => {
    const state = mockApi("ADMIN");
    const original = state.fetchMock.getMockImplementation()!;
    state.fetchMock.mockImplementation(async (input, init) => {
      if (String(input) === "/api/auth/login")
        return json({
          requiresTotp: true,
          challengeToken: "challenge-only",
          expiresAt: "2026-11-17T23:00:00Z",
        });
      if (String(input) === "/api/auth/login/totp")
        return json({ token: testToken, user: state.user });
      return original(input, init);
    });
    const user = userEvent.setup();
    renderApp();
    await user.type(
      screen.getByLabelText("Correo electrónico"),
      "ana@example.test",
    );
    await user.type(screen.getByLabelText("Contraseña"), "test-password-only");
    await user.click(
      screen.getByRole("button", { name: "Ingresar a la plataforma" }),
    );
    await screen.findByLabelText("Código de autenticación");
    expect(sessionStorage.getItem(tokenKey)).toBeNull();
    expect(paths(state.fetchMock)).not.toContain("/api/auth/me");
    await user.type(screen.getByLabelText("Código de autenticación"), "123456");
    await user.click(
      screen.getByRole("button", { name: "Verificar y acceder" }),
    );
    await screen.findByRole("heading", { name: "Hola, Ana" });
    expect(state.fetchMock).toHaveBeenCalledWith(
      "/api/auth/login/totp",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          challengeToken: "challenge-only",
          code: "123456",
        }),
      }),
    );
    expect(sessionStorage.getItem(tokenKey)).toBe(testToken);
  });
  it("separa los importes de monedas distintas y no muestra una suma combinada", async () => {
    const state = mockApi("CONTADOR");
    state.accountingTrips.push({
      ...state.accountingTrips[0],
      id: "trip-pen",
      code: "VJ-TEST-PEN",
      accounting: {
        ...state.accountingTrips[0].accounting,
        currency: "PEN",
        freight: 4200,
      },
    });
    sessionStorage.setItem(tokenKey, testToken);
    renderApp("/contabilidad");
    await screen.findByRole("heading", { name: "Totales por moneda" });
    expect(screen.getByRole("cell", { name: "USD" })).toBeTruthy();
    expect(screen.getByRole("cell", { name: "PEN" })).toBeTruthy();
    expect(screen.getAllByText("Ver por moneda").length).toBeGreaterThan(0);
    expect(screen.queryByText(/7[.,]000[.,]00/)).toBeNull();
  });
  it("inicia sesión desde el formulario y carga endpoints autorizados sin bootstrap", async () => {
    const { fetchMock } = mockApi("ADMIN");
    const user = userEvent.setup();
    renderApp();
    await user.type(
      screen.getByLabelText("Correo electrónico"),
      "ana@example.test",
    );
    await user.type(screen.getByLabelText("Contraseña"), "test-password-only");
    await user.click(
      screen.getByRole("button", { name: "Ingresar a la plataforma" }),
    );
    await screen.findByRole("heading", { level: 1, name: "Hola, Ana" });
    expect(sessionStorage.getItem(tokenKey)).toBe(testToken);
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/auth/login",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          email: "ana@example.test",
          password: "test-password-only",
        }),
      }),
    );
    for (const path of [
      "/api/auth/me",
      "/api/dashboard",
      "/api/trips",
      "/api/accounting/trips",
    ])
      expect(fetchMock).toHaveBeenCalledWith(
        path,
        expect.objectContaining({
          headers: expect.objectContaining({
            Authorization: `Bearer ${testToken}`,
          }),
        }),
      );
    expect(paths(fetchMock)).not.toContain("/api/bootstrap");
    expect(screen.getByRole("link", { name: "Contabilidad" })).toBeTruthy();
  });
  it.each(["/contabilidad", "/reportes", "/administracion"])(
    "muestra acceso restringido para supervisor en %s sin descargar esos datos",
    async (path) => {
      const { fetchMock } = mockApi("SUPERVISOR");
      sessionStorage.setItem(tokenKey, testToken);
      renderApp(path);
      await screen.findByRole("heading", { name: "Acceso restringido" });
      expect(screen.getByTestId("current-location").textContent).toBe(path);
      expect(
        screen.getByRole("link", { name: "Volver al inicio" }),
      ).toBeTruthy();
      for (const endpoint of [
        "/api/accounting/trips",
        "/api/reports",
        "/api/reports/summary",
        "/api/users",
        "/api/roles",
        "/api/audit",
      ])
        expect(paths(fetchMock)).not.toContain(endpoint);
      const nav = within(
        screen.getByRole("navigation", { name: "Navegación principal" }),
      );
      expect(nav.queryByRole("link", { name: "Contabilidad" })).toBeNull();
      expect(
        nav.queryByRole("link", { name: "Administración" }),
      ).toBeNull();
      expect(nav.getByRole("link", { name: "Viajes" })).toBeTruthy();
    },
  );
  it("redirige el antiguo reporte de turnos a Datos ingresados", async () => {
    mockApi("SUPERVISOR");
    sessionStorage.setItem(tokenKey, testToken);
    renderApp("/administracion/turnos");
    await screen.findByRole("heading", { name: "Datos ingresados" });
    expect(screen.queryByText("Reporte de turnos")).toBeNull();
  });
  it("restringe el reporte de turnos a perfiles operativos", async () => {
    const { fetchMock } = mockApi("CONTADOR");
    sessionStorage.setItem(tokenKey, testToken);
    renderApp("/administracion/turnos");
    await screen.findByRole("heading", { name: "Acceso restringido" });
    expect(paths(fetchMock)).not.toContain("/api/public/availability/reports");
  });
  it("abre Datos ingresados dentro de Viajes para supervisión", async () => {
    mockApi("SUPERVISOR");
    sessionStorage.setItem(tokenKey, testToken);
    renderApp("/viajes/registrados");
    await screen.findByRole("heading", { name: "Datos ingresados" });
    expect(screen.getByRole("navigation", { name: "Secciones de Viajes" })).toBeTruthy();
  });
  it("impide a contabilidad abrir Datos ingresados sin acceso operativo", async () => {
    const { fetchMock } = mockApi("CONTADOR");
    sessionStorage.setItem(tokenKey, testToken);
    renderApp("/viajes/registrados");
    await screen.findByRole("heading", { name: "Acceso restringido" });
    expect(paths(fetchMock)).not.toContain("/api/documents?entityType=TRIP&active=true");
  });
  it("da al contador un inicio financiero sin cargar ni mostrar flota, conductores o viajes operativos", async () => {
    const { fetchMock } = mockApi("CONTADOR");
    sessionStorage.setItem(tokenKey, testToken);
    renderApp();
    await screen.findByRole("heading", { name: "Resumen financiero" });
    for (const endpoint of [
      "/api/trips",
      "/api/vehicles",
      "/api/drivers",
      "/api/routes",
      "/api/availability",
    ])
      expect(paths(fetchMock)).not.toContain(endpoint);
    expect(paths(fetchMock)).toContain("/api/accounting/trips");
    expect(screen.queryByText("Disponibles ahora")).toBeNull();
    expect(
      screen.queryByRole("link", { name: "Viajes" }),
    ).toBeNull();
    expect(
      screen.queryByLabelText("Buscar viaje, placa o conductor"),
    ).toBeNull();
  });
  it.each(["/viajes?nuevo=1", "/seguimiento/trip-test"])(
    "bloquea al contador la URL operativa %s",
    async (path) => {
      mockApi("CONTADOR");
      sessionStorage.setItem(tokenKey, testToken);
      renderApp(path);
      await screen.findByRole("heading", { name: "Acceso restringido" });
      expect(screen.queryByRole("dialog")).toBeNull();
      expect(screen.queryByRole("button", { name: "Reservar viaje" })).toBeNull();
      expect(
        screen.queryByRole("button", { name: "Registrar etapa" }),
      ).toBeNull();
    },
  );
  it("muestra la proyección contable sin placeholders de flota deliberadamente excluida", async () => {
    mockApi("CONTADOR");
    sessionStorage.setItem(tokenKey, testToken);
    renderApp("/contabilidad");
    await screen.findByRole("heading", { name: "Contabilidad y liquidación" });
    expect(screen.getByText("TEST-FACT-001")).toBeTruthy();
    expect(screen.queryByText("Conductor")).toBeNull();
    expect(screen.queryByText("Vehículo")).toBeNull();
    expect(screen.queryByText("Sin identificar")).toBeNull();
    expect(screen.queryByText("000000001")).toBeNull();
  });
  it("limita gerencia a los agregados y no ofrece descargas ni datos personales", async () => {
    const { fetchMock } = mockApi("GERENCIA");
    sessionStorage.setItem(tokenKey, testToken);
    const user = userEvent.setup();
    renderApp();
    await screen.findByRole("heading", { name: "Resumen de gestión" });
    expect([...new Set(paths(fetchMock))].sort()).toEqual(
      ["/api/auth/me", "/api/dashboard", "/api/reports/summary"].sort(),
    );
    await user.click(
      screen.getByRole("link", { name: "Reportes e indicadores" }),
    );
    await screen.findByRole("heading", { name: "Reportes e indicadores" });
    expect(screen.queryByRole("button", { name: /Exportar/ })).toBeNull();
    expect(screen.queryByText("Cliente de prueba")).toBeNull();
    expect(screen.queryByText("TEST-101")).toBeNull();
    expect(screen.queryByText("Conductor Asignado")).toBeNull();
  });
  it("obedece los permisos revocados aunque el nombre del rol siga siendo ADMIN", async () => {
    const state = mockApi("ADMIN");
    state.user.permisos = state.user.permisos.filter(
      (permission) => permission !== "viajes:crear",
    );
    sessionStorage.setItem(tokenKey, testToken);
    renderApp("/viajes?nuevo=1");
    await screen.findByRole("heading", { name: "Planificación de viajes" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.queryByRole("button", { name: "Reservar viaje" })).toBeNull();
  });
  it("permite guardar permisos del rol con motivo y recarga la auditoría desde el servidor", async () => {
    const state = mockApi("ADMIN");
    const original = state.fetchMock.getMockImplementation()!;
    state.fetchMock.mockImplementation(async (input, init) => {
      if (
        String(input) === "/api/roles/SUPERVISOR/permisos" &&
        init?.method === "PUT"
      ) {
        const body = JSON.parse(String(init.body));
        const updated = state.roles.find((item) => item.role === "SUPERVISOR")!;
        updated.permisos = body.permisos;
        state.data.audit.push({
          id: "audit-permission",
          at: "2026-11-17T18:00:00Z",
          userName: "Ana Pruebas",
          action: "ROL_PERMISOS_ACTUALIZADOS",
          detail: body.motivo,
        });
        return json(updated);
      }
      return original(input, init);
    });
    sessionStorage.setItem(tokenKey, testToken);
    const user = userEvent.setup();
    renderApp("/administracion");
    await screen.findByRole("heading", { name: "Usuarios y auditoría" });
    await user.click(screen.getByRole("button", { name: "Roles y permisos" }));
    await screen.findByLabelText("Viajes · Crear");
    await user.click(screen.getByLabelText("Viajes · Crear"));
    await user.type(
      screen.getByLabelText("Motivo del cambio"),
      "Redistribución de responsabilidades",
    );
    await user.click(screen.getByRole("button", { name: "Guardar permisos" }));
    await screen.findByText(
      "Permisos actualizados. El motivo quedó registrado en auditoría.",
    );
    expect(state.fetchMock).toHaveBeenCalledWith(
      "/api/roles/SUPERVISOR/permisos",
      expect.objectContaining({
        method: "PUT",
        body: JSON.stringify({
          permisos: permisosPorRol.SUPERVISOR.filter(
            (permission) => permission !== "viajes:crear",
          ),
          motivo: "Redistribución de responsabilidades",
        }),
      }),
    );
    await user.click(
      screen.getByRole("button", { name: "Registro de auditoría" }),
    );
    expect(
      screen.getByText("Redistribución de responsabilidades"),
    ).toBeTruthy();
  });
  it("muestra el fallo de conexión sin inventar datos y permite reintentar", async () => {
    sessionStorage.setItem(tokenKey, testToken);
    vi.stubGlobal(
      "fetch",
      vi.fn().mockRejectedValue(new TypeError("Failed to fetch")),
    );
    const user = userEvent.setup();
    renderApp();
    await screen.findByRole("heading", {
      name: "No pudimos cargar tus operaciones",
    });
    expect(screen.getByRole("alert").textContent).toContain(
      "No se pudo conectar",
    );
    expect(screen.queryByRole("navigation")).toBeNull();
    mockApi("ADMIN");
    await user.click(screen.getByRole("button", { name: "Reintentar" }));
    await screen.findByRole("heading", { name: "Hola, Ana" });
  });
  it("cierra la sesión local aunque el servidor no responda al logout", async () => {
    mockApi("ADMIN");
    sessionStorage.setItem(tokenKey, testToken);
    const user = userEvent.setup();
    renderApp();
    await screen.findByRole("heading", { name: "Hola, Ana" });
    vi.stubGlobal(
      "fetch",
      vi.fn().mockRejectedValue(new TypeError("Failed to fetch")),
    );
    await user.click(screen.getByRole("button", { name: "Cerrar sesión" }));
    await screen.findByRole("heading", { name: "Acceso a operaciones" });
    expect(sessionStorage.getItem(tokenKey)).toBeNull();
    expect(screen.queryByRole("navigation")).toBeNull();
    expect(screen.getByText(/Se cerró la sesión en esta pestaña/)).toBeTruthy();
  });
  it("registra la siguiente etapa con la observación y refresca la proyección operativa", async () => {
    const state = mockApi("SUPERVISOR");
    const original = state.fetchMock.getMockImplementation()!;
    state.fetchMock.mockImplementation(async (input, init) => {
      if (
        String(input) === "/api/trips/trip-test/events" &&
        init?.method === "POST"
      ) {
        state.data.trips[0].stage = "EN_RUTA";
        state.data.trips[0].events.push({
          id: "event-route",
          stage: "EN_RUTA",
          at: "2026-11-17T18:00:00Z",
          note: "Carga finalizada; salida confirmada.",
          userName: "Ana Pruebas",
        });
        return json(state.data.trips[0], 201);
      }
      return original(input, init);
    });
    sessionStorage.setItem(tokenKey, testToken);
    const user = userEvent.setup();
    renderApp("/seguimiento/trip-test");
    await screen.findByRole("heading", { name: "VJ-TEST-001" });
    await user.click(screen.getByRole("button", { name: "Registrar etapa" }));
    const dialog = within(screen.getByRole("dialog"));
    await user.type(
      dialog.getByLabelText("Observación *"),
      "Carga finalizada; salida confirmada.",
    );
    await user.click(
      dialog.getByRole("button", { name: "Confirmar y guardar" }),
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(state.fetchMock).toHaveBeenCalledWith(
      "/api/trips/trip-test/events",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          stage: "EN_RUTA",
          note: "Carga finalizada; salida confirmada.",
        }),
      }),
    );
    expect(
      paths(state.fetchMock).filter((path) => path === "/api/trips"),
    ).toHaveLength(2);
    expect(
      screen.getByText("Carga finalizada; salida confirmada."),
    ).toBeTruthy();
  });
  it.each(["CANCELADO", "HISTORICO"] as const)(
    "no permite avanzar ni simula seguimiento para un registro %s",
    async (stage) => {
      const state = mockApi("SUPERVISOR");
      state.data.trips[0].stage = stage;
      sessionStorage.setItem(tokenKey, testToken);
      renderApp("/seguimiento/trip-test");
      await screen.findByRole("heading", { name: "VJ-TEST-001" });
      expect(
        screen.queryByRole("button", { name: "Registrar etapa" }),
      ).toBeNull();
      expect(
        screen.queryByRole("button", { name: "Reportar incidente" }),
      ).toBeNull();
      expect(
        screen.queryByRole("button", { name: "Ajustar estimación" }),
      ).toBeNull();
    },
  );
  it("retira datos protegidos y elimina la sesión al recibir 401", async () => {
    mockApi("ADMIN");
    sessionStorage.setItem(tokenKey, testToken);
    const user = userEvent.setup();
    renderApp();
    await screen.findByRole("heading", { name: "Hola, Ana" });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => json({ message: "Sesión vencida" }, 401)),
    );
    await user.click(screen.getByRole("button", { name: "Actualizar" }));
    await screen.findByRole("heading", { name: "Acceso a operaciones" });
    expect(sessionStorage.getItem(tokenKey)).toBeNull();
    expect(screen.queryByRole("navigation")).toBeNull();
  });
});
