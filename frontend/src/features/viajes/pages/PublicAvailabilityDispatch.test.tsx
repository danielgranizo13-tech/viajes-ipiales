// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { AppContext, type AppContextValue } from "../../../app/context";
import type { AppData } from "../../../types";
import PublicAvailabilityAdminPage from "./PublicAvailabilityAdminPage";

beforeEach(() => { Object.defineProperty(HTMLDialogElement.prototype, "showModal", { configurable: true, value() { this.setAttribute("open", ""); } }); Object.defineProperty(HTMLDialogElement.prototype, "close", { configurable: true, value() { this.removeAttribute("open"); } }); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); sessionStorage.clear(); });

const emptyData: AppData = { vehicles: [], drivers: [], routes: [], trips: [], audit: [], meta: { demo: true, currency: "USD", timeZone: "America/Guayaquil" } };
function businessDateAfter(days: number) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Guayaquil", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  const part = (type: string) => Number(parts.find(item => item.type === type)!.value);
  const date = new Date(Date.UTC(part("year"), part("month") - 1, part("day") + days));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
}

it("assigns a queued turn without dispatch details and leaves those details to the driver", async () => {
  let report: { id: string; sequence: number; location: string; loadStatus: string; loadingWhen: string; loadingDate: string; enPlanta: boolean | null; horaEstimadaLlegada: string | null; plate: string; driverName: string; documentId: string; status: string; invoiceNumber: string | null; trailerPlate: string | null; destination: string | null; dispatchedAt: string | null; completedAt: string | null; createdAt: string } = {
    id: "report-123", sequence: 1, location: "Quito", loadStatus: "LLENO", loadingWhen: "TODAY",
    loadingDate: businessDateAfter(0), enPlanta: true, horaEstimadaLlegada: null,
    plate: "IBA-0456", driverName: "Juan Pérez", documentId: "doc-1", status: "WAITING",
    invoiceNumber: null, trailerPlate: null, destination: null, dispatchedAt: null, completedAt: null,
    createdAt: "2026-12-14T12:00:00Z",
  };
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input);
    if (path.endsWith("/reports/report-123/assign")) {
      report = { ...report, status: "CALLED" };
      return new Response(JSON.stringify(report), { status: 200 });
    }
    return new Response(JSON.stringify([report]), { status: 200 });
  });
  vi.stubGlobal("fetch", fetchMock);
  const context = { user: { role: "ADMIN" }, data: emptyData, can: () => true, refresh: vi.fn() } as unknown as AppContextValue;
  render(<AppContext.Provider value={context}><MemoryRouter><PublicAvailabilityAdminPage /></MemoryRouter></AppContext.Provider>);
  const user = userEvent.setup();

  const currentRow = await screen.findByRole("row", { name: /IBA-0456/ });
  expect(within(currentRow).getByText("En planta")).toBeTruthy();
  expect(screen.getByRole("columnheader", { name: "Fecha de carga" })).toBeTruthy();
  expect(screen.getByRole("columnheader", { name: "Hora estimada de llegada" })).toBeTruthy();
  await user.click(await screen.findByRole("button", { name: "Asignar turno 1" }));
  await waitFor(() => expect(screen.getByText("Esperando datos del conductor")).toBeTruthy());
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(screen.queryByRole("columnheader", { name: "Factura" })).toBeNull();
  expect(screen.queryByRole("columnheader", { name: "Arrastre" })).toBeNull();
  expect(screen.queryByRole("columnheader", { name: "Destino" })).toBeNull();
  const assignment = fetchMock.mock.calls.find(([input]) => String(input).endsWith("/reports/report-123/assign"));
  expect(assignment).toBeTruthy();
  expect(assignment?.[1]?.method).toBe("POST");
  expect(assignment?.[1]?.body).toBeUndefined();
});

it("keeps tomorrow's queue visible but prevents assigning it today", async () => {
  const tomorrow = {
    id: "report-tomorrow", sequence: 1, location: "Quito", loadStatus: "LLENO", loadingWhen: "TOMORROW",
    loadingDate: businessDateAfter(1), enPlanta: false, horaEstimadaLlegada: "08:00", plate: "IBA-0456",
    driverName: "Juan Pérez", documentId: "doc-2", reviewed: false, status: "WAITING", invoiceNumber: null,
    trailerPlate: null, destination: null, dispatchedAt: null, completedAt: null, createdAt: "2026-12-16T12:00:00Z",
  };
  const fetchMock = vi.fn(async () => new Response(JSON.stringify([tomorrow]), { status: 200 }));
  vi.stubGlobal("fetch", fetchMock);
  const context = { user: { role: "ADMIN" }, data: emptyData, can: () => true, refresh: vi.fn() } as unknown as AppContextValue;
  render(<AppContext.Provider value={context}><MemoryRouter><PublicAvailabilityAdminPage /></MemoryRouter></AppContext.Provider>);

  const futureRow = await screen.findByRole("row", { name: /IBA-0456/ });
  expect(within(futureRow).getByText("Fuera de planta")).toBeTruthy();
  expect(within(futureRow).getByText("08:00")).toBeTruthy();
  expect(await screen.findByText(/no asignar antes/i)).toBeTruthy();
  expect(screen.queryByRole("button", { name: /asignar turno 1/i })).toBeNull();
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

it("keeps today's off-plant vehicle queued and blocks the admin assignment", async () => {
  const offsite = {
    id: "report-offsite", sequence: 2, location: "Quito", loadStatus: "LLENO", loadingWhen: "TODAY",
    loadingDate: businessDateAfter(0), enPlanta: false, horaEstimadaLlegada: "08:00", plate: "IBA-0456",
    driverName: "Juan Pérez", documentId: "doc-offsite", reviewed: false, status: "WAITING", invoiceNumber: null,
    trailerPlate: null, destination: null, dispatchedAt: null, completedAt: null, createdAt: "2026-12-16T12:00:00Z",
  };
  const fetchMock = vi.fn(async () => new Response(JSON.stringify([offsite]), { status: 200 }));
  vi.stubGlobal("fetch", fetchMock);
  const context = { user: { role: "ADMIN" }, data: emptyData, can: () => true, refresh: vi.fn() } as unknown as AppContextValue;
  render(<AppContext.Provider value={context}><MemoryRouter><PublicAvailabilityAdminPage /></MemoryRouter></AppContext.Provider>);
  const row = await screen.findByRole("row", { name: /IBA-0456/ });

  expect(within(row).getByText("Fuera de planta")).toBeTruthy();
  const blocked = within(row).getByRole("button", { name: "Esperando ingreso" }) as HTMLButtonElement;
  expect(blocked.disabled).toBe(true);
  expect(blocked.title).toBe("Bloqueado: la unidad IBA-0456 (Juan Pérez) aún está fuera de planta.");
  expect(within(row).queryByRole("button", { name: /Asignar turno/i })).toBeNull();

  await userEvent.setup().click(within(row).getByRole("button", { name: "Ver motivo del bloqueo" }));
  expect(screen.getByRole("dialog").textContent).toContain("No se puede asignar turno. El conductor Juan Pérez (unidad IBA-0456) figura Fuera de planta. La unidad permanece visible en el mapeo y en cola, pero el turno solo se habilitará cuando registre su ingreso a planta.");
  expect(fetchMock.mock.calls.some(([input]) => String(input).endsWith("/assign"))).toBe(false);
});
