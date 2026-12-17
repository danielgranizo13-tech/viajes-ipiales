// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { AppContext, type AppContextValue } from "../../../app/context";
import ImportacionDetallePage from "./ImportacionDetallePage";
import type { ImportBatchDetail, ImportRow } from "../types";
import type { ImportQuality } from "../../../types/next";
const row = (n: number): ImportRow => ({
  rowNumber: n,
  fingerprint: "hash" + n,
  duplicate: false,
  issues: [],
  warnings: [],
  values: {
    date: "2000-01-01T17:00:00Z",
    driver: "Conductor " + n,
    plate: "PLA-00" + n,
    trailer: "",
    company: "Empresa",
    route: "Ipiales",
    routeId: "r",
    cargo: "Carga",
    client: "Cliente",
    reference: "REF-" + n,
    freight: 100,
    cost: 10,
    fuel: 0,
    advance: 0,
    invoice: "",
  },
  original: { "1:FECHA": "2000-01-01", "2:PLACA": "PLA-00" + n },
});
const batch: ImportBatchDetail = {
  id: "batch-1",
  fileName: "Historico.xlsx",
  sheetName: "Viajes",
  createdAt: "2026-11-17T15:00:00Z",
  confirmedAt: "2026-11-17T16:00:00Z",
  status: "CONFIRMED",
  options: {
    currency: "PEN",
    includeFinancials: true,
    headerRow: 1,
    mapping: { date: 1, plate: 2 },
    headers: [
      { column: 1, label: "FECHA" },
      { column: 2, label: "PLACA" },
    ],
  },
  rows: [row(2), row(3)],
  summary: {
    total: 2,
    valid: 2,
    invalid: 0,
    duplicates: 0,
    warnings: 0,
    currencies: ["PEN"],
    requiresReview: true,
  },
  records: [{ rowNumber: 2, tripId: "trip-saved", code: "IMP-ABC-2" }],
};
const quality: ImportQuality = {
  batchId: "batch-1", status: "CONFIRMED", fileName: "Historico.xlsx", sheetName: "Viajes",
  counts: { total: 2, eligible: 2, invalid: 0, duplicate: 0, imported: 1, pending: 1 },
  issues: [], routes: [{ source: "Ipiales", count: 2, matched: 2, routeId: "r" }],
  financials: { currency: "PEN", eligible: { freight: 200, cost: 20, fuel: 0, advance: 0 }, imported: { freight: 100, cost: 10, fuel: 0, advance: 0 } },
  note: "Comparación del lote.",
};
function mount() {
  render(
    <MemoryRouter initialEntries={["/importacion/batch-1"]}>
      <AppContext.Provider
        value={{ can: () => true } as unknown as AppContextValue}
      >
        <Routes>
          <Route path="/importacion/:id" element={<ImportacionDetallePage />} />
        </Routes>
      </AppContext.Provider>
    </MemoryRouter>,
  );
}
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
  vi.unstubAllGlobals();
});
it("distingue filas válidas de filas realmente guardadas y conserva el origen", async () => {
  const fetch = vi
    .fn()
    .mockImplementation((url: string) => Promise.resolve(new Response(JSON.stringify(url.endsWith("/quality") ? quality : batch), { status: 200 })));
  vi.stubGlobal("fetch", fetch);
  const user = userEvent.setup();
  mount();
  expect(
    await screen.findByRole("heading", { name: "Historico.xlsx" }),
  ).toBeTruthy();
  expect(await screen.findByRole("heading", { name: "Control del lote" })).toBeTruthy();
  expect(
    screen.getByRole("link", { name: "IMP-ABC-2" }).getAttribute("href"),
  ).toBe("/seguimiento/trip-saved");
  expect(screen.getByText("No guardada")).toBeTruthy();
  await user.selectOptions(
    screen.getByLabelText("Estado de la fila"),
    "imported",
  );
  expect(screen.queryByText("PLA-003")).toBeNull();
  await user.click(
    screen.getByRole("button", { name: "Ver origen de fila 2" }),
  );
  expect(screen.getByRole("dialog").textContent).toContain("1:FECHA");
  expect(
    screen
      .getByRole("link", { name: "Consultar contabilidad del viaje" })
      .getAttribute("href"),
  ).toBe("/contabilidad/trip-saved");
  expect(fetch).toHaveBeenCalledTimes(2);
});
it("muestra error y permite reintentar un lote sin inventar registros", async () => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(
      new Response(JSON.stringify({ message: "Lote no encontrado" }), {
        status: 404,
      }),
    )
    .mockResolvedValueOnce(
      new Response(JSON.stringify(batch), { status: 200 }),
    )
    .mockResolvedValueOnce(new Response(JSON.stringify(quality), { status: 200 }));
  vi.stubGlobal("fetch", fetch);
  mount();
  expect((await screen.findByRole("alert")).textContent).toContain(
    "Lote no encontrado",
  );
  await userEvent.click(
    screen.getByRole("button", { name: "Actualizar lote" }),
  );
  expect(
    await screen.findByRole("heading", { name: "Historico.xlsx" }),
  ).toBeTruthy();
});
