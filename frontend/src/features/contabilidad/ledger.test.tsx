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
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { permisosPorRol, type Role } from "@transporte/shared";
import { AppContext, type AppContextValue } from "../../app/context";
import { api, tokenKey } from "../../lib/api/client";
import type { AccountingTrip, Permiso } from "../../types";
import LedgerPage from "./pages/LedgerPage";
import ContabilidadPage from "./pages/ContabilidadPage";
import type { Ledger } from "./types";

const fullPermissions: Permiso[] = [
  "contabilidad:leer",
  "contabilidad:editar",
  "contabilidad:cerrar",
  "contabilidad:reabrir",
  "contabilidad:facturas",
  "contabilidad:pagos",
  "contabilidad:gastos",
  "contabilidad:conciliar",
];
const invoice1 = "11111111-1111-4111-8111-111111111111";
const invoice2 = "22222222-2222-4222-8222-222222222222";
function ledgerFixture(): Ledger {
  return {
    tripId: "trip-test",
    code: "VJ-TEST-LEDGER",
    currency: "PEN",
    accounting: {
      currency: "PEN",
      freight: 1300,
      cost: 200,
      fuel: 50,
      advance: 100,
      invoice: "2 facturas registradas",
      paid: false,
      closed: false,
    },
    detailed: true,
    invoices: [
      {
        id: invoice1,
        number: "FAC-001",
        currency: "PEN",
        total: 1000,
        paid: 200,
        issuedAt: "2026-11-01T15:00:00Z",
        status: "OPEN",
        note: "",
      },
      {
        id: invoice2,
        number: "FAC-002",
        currency: "PEN",
        total: 300,
        paid: 0,
        issuedAt: "2026-11-02T15:00:00Z",
        status: "OPEN",
        note: "",
      },
    ],
    payments: [
      {
        id: "payment-test",
        invoiceId: invoice1,
        currency: "PEN",
        amount: 200,
        paidAt: "2026-11-03T15:00:00Z",
        reference: "COBRO-001",
        reconciled: false,
        note: "",
      },
    ],
    expenses: [
      {
        id: "expense-test",
        category: "TRANSPORTE",
        currency: "PEN",
        amount: 200,
        incurredAt: "2026-11-02T15:00:00Z",
        reference: "GASTO-001",
        note: "",
      },
    ],
    totals: {
      invoiced: 1300,
      collected: 200,
      pending: 1100,
      expenses: 250,
      unreconciled: 1,
    },
  };
}
function summaryFixture(): Ledger {
  const ledger = ledgerFixture();
  ledger.detailed = false;
  ledger.invoices = [];
  ledger.payments = [];
  ledger.expenses = [];
  ledger.accounting.invoice = "FAC-RESUMEN";
  ledger.totals = {
    invoiced: 0,
    collected: 0,
    pending: 0,
    expenses: 0,
    unreconciled: 0,
  };
  return ledger;
}
type Request = {
  path: string;
  method: string;
  body: Record<string, unknown> | undefined;
};
function mockServer(
  ledger: Ledger,
  onWrite?: (request: Request) => unknown | Response,
) {
  const requests: Request[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string | URL | RequestInfo, init?: RequestInit) => {
      const request = {
        path: String(input).replace(/^\/api/, ""),
        method: init?.method || "GET",
        body: init?.body
          ? (JSON.parse(String(init.body)) as Record<string, unknown>)
          : undefined,
      };
      requests.push(request);
      if (request.method === "GET") return Response.json(ledger);
      const result = onWrite ? onWrite(request) : ledger;
      return result instanceof Response ? result : Response.json(result);
    }),
  );
  return requests;
}
function renderFinance(
  ledger: Ledger,
  options: {
    summary?: boolean;
    permissions?: Permiso[];
    role?: Role;
    stage?: AccountingTrip["stage"];
  } = {},
) {
  const permisos = options.permissions || fullPermissions;
  const trip: AccountingTrip = {
    id: ledger.tripId,
    code: ledger.code,
    client: "Cliente de prueba",
    cargo: "Carga de prueba",
    departureAt: "2026-11-01T15:00:00Z",
    stage: options.stage || "HISTORICO",
    historical: true,
    routeName: "Ruta de prueba",
    country: "Perú",
    accounting: ledger.accounting,
  };
  const meta = { demo: true, currency: "USD", timeZone: "America/Guayaquil" };
  const context: AppContextValue = {
    user: {
      id: "test-user",
      name: "Contador de prueba",
      email: "test@example.test",
      role: options.role || "CONTADOR",
      permisos,
    },
    data: { vehicles: [], drivers: [], routes: [], trips: [], audit: [], meta },
    dashboard: { views: {}, meta },
    accountingTrips: [trip],
    reportSummary: null,
    reportRecords: [],
    reportOptions: { routes: [], companies: [] },
    roles: [],
    permisos,
    can: (permission) => permisos.includes(permission),
    availability: [],
    refresh: vi.fn(async () => {}),
    mutate: api,
    notify: vi.fn(),
  };
  render(
    <AppContext.Provider value={context}>
      <MemoryRouter
        initialEntries={[
          options.summary ? `/contabilidad?pais=${encodeURIComponent(trip.country)}` : `/contabilidad/${ledger.tripId}`,
        ]}
      >
        <Routes>
          <Route path="/contabilidad" element={<ContabilidadPage />} />
          <Route path="/contabilidad/:id" element={<LedgerPage />} />
        </Routes>
      </MemoryRouter>
    </AppContext.Provider>,
  );
  return context;
}
beforeEach(() => {
  sessionStorage.setItem(tokenKey, "token-for-ledger-ui-test-only");
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", {
    configurable: true,
    value(this: HTMLDialogElement) {
      this.setAttribute("open", "");
    },
  });
  Object.defineProperty(HTMLDialogElement.prototype, "close", {
    configurable: true,
    value(this: HTMLDialogElement) {
      this.removeAttribute("open");
    },
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  sessionStorage.clear();
});
const writes = (requests: Request[]) =>
  requests.filter((r) => r.method !== "GET");
function setDate(label: string, value = "2026-11-05T10:30") {
  fireEvent.change(screen.getByLabelText(label, { exact: false }), {
    target: { value },
  });
}

describe("Detalle contable conectado", () => {
  it.each(["ADMIN", "CONTADOR"] as const)(
    "%s encuentra el acceso destacado y las acciones del resumen previo sin alterar saldos",
    async (role) => {
      const ledger = summaryFixture();
      const requests = mockServer(ledger);
      renderFinance(ledger, {
        summary: true,
        role,
        permissions: [...permisosPorRol[role]],
      });
      const user = userEvent.setup();
      const entry = screen.getByRole("link", {
        name: "Ver facturas, cobros y gastos",
      });
      expect(entry.closest(".finance-detail-entry")).not.toBeNull();
      await user.click(entry);
      await screen.findByRole("heading", { name: "Facturas registradas" });
      for (const name of [
        "Agregar factura",
        "Registrar cobro",
        "Registrar gasto",
      ]) {
        const button = screen.getByRole("button", {
          name,
        }) as HTMLButtonElement;
        expect(button.disabled).toBe(true);
        expect(button.getAttribute("aria-describedby")).toBe(
          "ledger-movement-requirement",
        );
        await user.click(button);
      }
      expect(document.getElementById("ledger-movement-requirement")?.textContent).toMatch(/Primero conserva los saldos del resumen/);
      expect(screen.getAllByRole("link", { name: "Ver el paso previo" })).toHaveLength(3);
      expect(
        screen.getByRole("button", {
          name: "Conservar saldos e iniciar detalle",
        }),
      ).toBeTruthy();
      expect(screen.queryByRole("dialog")).toBeNull();
      expect(writes(requests)).toHaveLength(0);
    },
  );

  it("un viaje vacío permite factura y gasto, y explica que un cobro necesita una factura con saldo", async () => {
    const ledger = summaryFixture();
    ledger.accounting = {
      ...ledger.accounting,
      freight: 0,
      cost: 0,
      fuel: 0,
      advance: 0,
      invoice: "",
    };
    const requests = mockServer(ledger);
    renderFinance(ledger);
    expect(
      (
        (await screen.findByRole("button", {
          name: "Agregar factura",
        })) as HTMLButtonElement
      ).disabled,
    ).toBe(false);
    expect(
      (
        screen.getByRole("button", {
          name: "Registrar gasto",
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(false);
    expect(
      (
        screen.getByRole("button", {
          name: "Registrar cobro",
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
    expect(
      screen.getByText(
        /primero agrega una factura vigente con saldo pendiente/,
      ),
    ).toBeTruthy();
    expect(
      screen.queryByRole("button", {
        name: "Conservar saldos e iniciar detalle",
      }),
    ).toBeNull();
    expect(writes(requests)).toHaveLength(0);
  });

  it("registra una factura en la moneda del viaje y actualiza el detalle devuelto", async () => {
    const ledger = ledgerFixture();
    const requests = mockServer(ledger, (request) => ({
      ...ledger,
      invoices: [
        ...ledger.invoices,
        { id: "invoice-new", ...request.body, paid: 0, status: "OPEN" },
      ],
    }));
    renderFinance(ledger);
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole("button", { name: "Agregar factura" }),
    );
    await user.type(screen.getByLabelText("Número de factura"), "FAC-NUEVA");
    await user.type(screen.getByLabelText("Importe (PEN)"), "75.25");
    setDate("Fecha de emisión");
    await user.click(screen.getByRole("button", { name: "Registrar factura" }));
    await screen.findByText("FAC-NUEVA");
    expect(writes(requests)).toEqual([
      {
        path: "/accounting/trips/trip-test/invoices",
        method: "POST",
        body: {
          number: "FAC-NUEVA",
          currency: "PEN",
          total: 75.25,
          issuedAt: "2026-11-05T15:30:00.000Z",
          note: "",
        },
      },
    ]);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("usa el saldo de la factura seleccionada, evita exceso y envía solo el cobro parcial", async () => {
    const ledger = ledgerFixture();
    const requests = mockServer(ledger);
    renderFinance(ledger);
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole("button", {
        name: "Registrar cobro",
      }),
    );
    await user.selectOptions(
      screen.getByLabelText("Factura a cobrar"),
      invoice2,
    );
    expect(screen.getByRole("status").textContent).toContain("300");
    await user.type(screen.getByLabelText("Importe (PEN)"), "301");
    await user.type(
      screen.getByLabelText("Referencia del comprobante"),
      "COBRO-PARCIAL",
    );
    setDate("Fecha del cobro");
    await user.click(
      screen.getByRole("button", {
        name: "Registrar cobro parcial",
      }),
    );
    expect(screen.getByRole("alert").textContent).toContain("supera el saldo");
    expect(writes(requests)).toHaveLength(0);
    await user.clear(screen.getByLabelText("Importe (PEN)"));
    await user.type(screen.getByLabelText("Importe (PEN)"), "100.50");
    await user.click(
      screen.getByRole("button", {
        name: "Registrar cobro parcial",
      }),
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(writes(requests)[0]).toEqual({
      path: "/accounting/trips/trip-test/payments",
      method: "POST",
      body: {
        invoiceId: invoice2,
        currency: "PEN",
        amount: 100.5,
        paidAt: "2026-11-05T15:30:00.000Z",
        reference: "COBRO-PARCIAL",
        note: "",
      },
    });
  });

  it("muestra conflicto 409 del gasto y conserva los datos para corregirlos", async () => {
    const ledger = ledgerFixture();
    const requests = mockServer(ledger, () =>
      Response.json(
        { message: "Ya existe un gasto con esta referencia." },
        { status: 409 },
      ),
    );
    renderFinance(ledger);
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole("button", {
        name: "Registrar gasto",
      }),
    );
    await user.selectOptions(
      screen.getByLabelText("Categoría del gasto"),
      "COMBUSTIBLE",
    );
    await user.type(screen.getByLabelText("Importe (PEN)"), "45.60");
    await user.type(
      screen.getByLabelText("Referencia del comprobante"),
      "REPETIDA",
    );
    setDate("Fecha del gasto");
    await user.click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: "Registrar gasto",
      }),
    );
    expect((await screen.findByRole("alert")).textContent).toContain(
      "Ya existe un gasto",
    );
    expect(
      (screen.getByLabelText("Referencia del comprobante") as HTMLInputElement)
        .value,
    ).toBe("REPETIDA");
    expect(writes(requests)[0].body).toEqual({
      category: "COMBUSTIBLE",
      currency: "PEN",
      amount: 45.6,
      incurredAt: "2026-11-05T15:30:00.000Z",
      reference: "REPETIDA",
      note: "",
    });
    expect(
      (
        within(screen.getByRole("dialog")).getByRole("button", {
          name: "Registrar gasto",
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(false);
  });

  it("conserva saldos anteriores únicamente tras motivo y confirmación explícita", async () => {
    const ledger = summaryFixture();
    const requests = mockServer(ledger, () => ledgerFixture());
    renderFinance(ledger);
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole("button", {
        name: "Conservar saldos e iniciar detalle",
      }),
    );
    expect(writes(requests)).toHaveLength(0);
    expect(
      (
        screen.getByRole("button", {
          name: "Agregar factura",
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
    const submit = within(screen.getByRole("dialog")).getByRole("button", {
      name: "Conservar saldos e iniciar detalle",
    }) as HTMLButtonElement;
    expect(submit.disabled).toBe(true);
    await user.type(
      screen.getByLabelText("Motivo"),
      "Verificación del resumen histórico",
    );
    setDate("Fecha de consolidación");
    await user.click(
      screen.getByRole("checkbox", { name: /Revisé el resumen/ }),
    );
    await user.click(submit);
    await waitFor(() =>
      expect(
        (
          screen.getByRole("button", {
            name: "Agregar factura",
          }) as HTMLButtonElement
        ).disabled,
      ).toBe(false),
    );
    expect(
      (
        screen.getByRole("button", {
          name: "Registrar cobro",
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(false);
    expect(
      (
        screen.getByRole("button", {
          name: "Registrar gasto",
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(false);
    expect(writes(requests)[0]).toEqual({
      path: "/accounting/trips/trip-test/ledger/initialize",
      method: "POST",
      body: {
        acknowledgeSummary: true,
        recordedAt: "2026-11-05T15:30:00.000Z",
        motivo: "Verificación del resumen histórico",
      },
    });
  });

  it("aplica permiso individual de conciliación y registra su motivo sin permitir otras mutaciones", async () => {
    const ledger = ledgerFixture();
    const requests = mockServer(ledger);
    renderFinance(ledger, {
      permissions: ["contabilidad:leer", "contabilidad:conciliar"],
    });
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole("button", { name: "Conciliar COBRO-001" }),
    );
    expect(
      screen.queryByRole("button", { name: "Agregar factura" }),
    ).toBeNull();
    expect(
      screen.queryByRole("button", { name: "Registrar gasto" }),
    ).toBeNull();
    expect(
      screen.queryByRole("button", { name: "Cerrar contabilidad" }),
    ).toBeNull();
    await user.type(screen.getByLabelText("Motivo"), "Comprobante revisado");
    await user.click(
      screen.getByRole("button", { name: "Confirmar conciliación" }),
    );
    await waitFor(() => expect(writes(requests)).toHaveLength(1));
    expect(writes(requests)[0]).toEqual({
      path: "/accounting/trips/trip-test/payments/payment-test/reconcile",
      method: "PATCH",
      body: { reconciled: true, motivo: "Comprobante revisado" },
    });
  });

  it("protege facturas cobradas y permite eliminar otra sin motivo", async () => {
    const ledger = ledgerFixture();
    const requests = mockServer(ledger);
    renderFinance(ledger);
    const user = userEvent.setup();
    expect(
      (
        (await screen.findByRole("button", {
          name: "Eliminar factura FAC-001",
        })) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
    await user.click(
      screen.getByRole("button", { name: "Eliminar factura FAC-002" }),
    );
    expect(screen.queryByLabelText("Motivo")).toBeNull();
    await user.click(screen.getByRole("checkbox"));
    await user.click(screen.getByRole("button", { name: "Eliminar factura" }));
    await waitFor(() => expect(writes(requests)).toHaveLength(1));
    expect(writes(requests)[0]).toEqual({
      path: `/accounting/trips/trip-test/invoices/${invoice2}`,
      method: "DELETE",
      body: undefined,
    });
  });

  it("corrige un gasto y elimina un cobro sin motivo desde el detalle", async () => {
    const ledger = ledgerFixture();
    const requests = mockServer(ledger, (request) => request.method === "DELETE" ? {
      ...ledger,
      payments: [],
      totals: { ...ledger.totals, collected: 0, pending: ledger.totals.invoiced, unreconciled: 0 },
    } : ledger);
    renderFinance(ledger);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Editar gasto GASTO-001" }));
    const amount = screen.getByLabelText("Importe (PEN)");
    await user.clear(amount);
    await user.type(amount, "180.25");
    expect(screen.queryByLabelText("Motivo de la corrección", { exact: false })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Editar gasto" }));
    await waitFor(() => expect(writes(requests)).toHaveLength(1));
    expect(writes(requests)[0]).toMatchObject({
      path: "/accounting/trips/trip-test/expenses/expense-test",
      method: "PATCH",
      body: { amount: 180.25, reference: "GASTO-001" },
    });
    await user.click(screen.getByRole("button", { name: "Eliminar cobro COBRO-001" }));
    expect(screen.queryByLabelText("Motivo")).toBeNull();
    await user.click(screen.getByRole("checkbox"));
    await user.click(screen.getByRole("button", { name: "Eliminar cobro" }));
    await waitFor(() => expect(writes(requests)).toHaveLength(2));
    expect(writes(requests)[1]).toEqual({
      path: "/accounting/trips/trip-test/payments/payment-test",
      method: "DELETE",
      body: undefined,
    });
    await waitFor(() => expect(screen.queryByText("COBRO-001")).toBeNull());
  });

  it("cierra con revisión explícita y envía solo closed sin sobrescribir importes detallados", async () => {
    const ledger = ledgerFixture();
    const requests = mockServer(ledger, () => ({
      accounting: { ...ledger.accounting, closed: true },
    }));
    renderFinance(ledger);
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole("button", {
        name: "Cerrar contabilidad",
      }),
    );
    expect(screen.getByRole("dialog").textContent).toContain(
      "Cobros sin conciliar: 1",
    );
    await user.click(
      screen.getByRole("checkbox", { name: /Revisé los saldos/ }),
    );
    await user.click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: "Cerrar contabilidad",
      }),
    );
    await screen.findByText("Contabilidad protegida por cierre");
    expect(writes(requests)[0]).toEqual({
      path: "/trips/trip-test/accounting",
      method: "PATCH",
      body: { closed: true },
    });
    for (const name of [
      "Agregar factura",
      "Registrar cobro",
      "Registrar gasto",
    ]) {
      expect(
        (screen.getByRole("button", { name }) as HTMLButtonElement).disabled,
      ).toBe(true);
    }
    expect(document.getElementById("ledger-movement-requirement")?.textContent).toMatch(/La contabilidad está cerrada. Se requiere reabrirla/);
  });

  it("un fallo al cargar nunca presenta saldos ficticios y permite reintentar", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    renderFinance(ledgerFixture());
    expect((await screen.findByRole("alert")).textContent).toContain(
      "No se pudo conectar",
    );
    expect(screen.queryByText("Flete registrado")).toBeNull();
    expect(screen.getByRole("button", { name: "Reintentar" })).toBeTruthy();
  });
});

describe("Cambio manual de moneda del resumen", () => {
  it("explica por qué el costo calculado no se edita en la liquidación y enlaza a gastos", async () => {
    const ledger = ledgerFixture();
    mockServer(ledger);
    renderFinance(ledger, { summary: true });
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Editar y liquidar" }));
    await screen.findByRole("dialog");
    expect((screen.getByLabelText("Costo de transporte (PEN)") as HTMLInputElement).disabled).toBe(true);
    expect(screen.getByText(/El costo de transporte y el combustible se calculan/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Ir a gastos del viaje" }).getAttribute("href")).toBe("/contabilidad/trip-test#ledger-expenses");
  });

  it("exige reconocer que no convierte importes y envía exclusivamente la nueva moneda", async () => {
    const ledger = summaryFixture();
    const requests = mockServer(ledger);
    renderFinance(ledger, { summary: true });
    const user = userEvent.setup();
    expect(
      screen
        .getByRole("link", { name: /Ver facturas, cobros y gastos/ })
        .getAttribute("href"),
    ).toBe("/contabilidad/trip-test?pais=Per%C3%BA");
    await user.click(screen.getByRole("button", { name: "Cambiar moneda" }));
    await screen.findByRole("dialog");
    await user.selectOptions(screen.getByLabelText("Nueva moneda"), "COP");
    const submit = screen.getByRole("button", {
      name: "Cambiar moneda sin convertir",
    }) as HTMLButtonElement;
    expect(submit.disabled).toBe(true);
    expect(writes(requests)).toHaveLength(0);
    await user.click(
      screen.getByRole("checkbox", { name: /importes no se convertirán/ }),
    );
    await user.click(submit);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(writes(requests)[0]).toEqual({
      path: "/trips/trip-test/accounting",
      method: "PATCH",
      body: { currency: "COP" },
    });
  });

  it("rechaza cambio cuando la comprobación actual encuentra movimientos detallados", async () => {
    const ledger = ledgerFixture();
    const requests = mockServer(ledger);
    renderFinance(ledger, { summary: true });
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Cambiar moneda" }));
    expect((await screen.findByRole("alert")).textContent).toContain(
      "no puede cambiarse con movimientos detallados",
    );
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(writes(requests)).toHaveLength(0);
  });

  it("no ofrece cambios de moneda cuando el viaje está cerrado", () => {
    const ledger = summaryFixture();
    ledger.accounting.closed = true;
    mockServer(ledger);
    renderFinance(ledger, { summary: true });
    expect(screen.queryByRole("button", { name: "Cambiar moneda" })).toBeNull();
  });
});
