// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { AppContext, type AppContextValue } from "../../../app/context";
import type { AppData } from "../../../types";
import DatosIngresadosPage from "./DatosIngresadosPage";

beforeEach(() => { Object.defineProperty(HTMLDialogElement.prototype, "showModal", { configurable: true, value() { this.setAttribute("open", ""); } }); Object.defineProperty(HTMLDialogElement.prototype, "close", { configurable: true, value() { this.removeAttribute("open"); } }); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); sessionStorage.clear(); });
const emptyData: AppData = { vehicles: [], drivers: [], routes: [], trips: [], audit: [], meta: { demo: true, currency: "USD", timeZone: "America/Guayaquil" } };

it("lista reportes de disponibilidad y muestra evidencia con descarga autorizada", async () => {
  sessionStorage.setItem("transporteops.session", "synthetic-session-token");
  const requests: { path: string; headers?: HeadersInit }[] = [];
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => { const path = String(input); requests.push({ path, headers: init?.headers }); if (path.includes("/documents/doc-1/download")) return new Response(new Blob(["evidence"], { type: "image/jpeg" })); return new Response(JSON.stringify([{ id: "report-1", sequence: 42, location: "Quito", loadStatus: "LLENO", loadingWhen: "TODAY", plate: "ABC-123", driverName: "Juan Pérez", documentId: "doc-1", status: "WAITING", invoiceNumber: null, trailerPlate: null, destination: null, dispatchedAt: null, completedAt: null, createdAt: "2026-12-08T12:00:00Z" }]), { status: 200, headers: { "Content-Type": "application/json" } }); });
  vi.stubGlobal("fetch", fetchMock); Object.defineProperty(URL, "createObjectURL", { configurable: true, value: vi.fn(() => "blob:evidence-preview") }); Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: vi.fn() });
  const context = { user: { role: "ADMIN" }, data: emptyData, can: (p: string) => ["documentos:leer", "documentos:descargar", "viajes:leer"].includes(p), refresh: vi.fn() } as unknown as AppContextValue;
  render(<AppContext.Provider value={context}><MemoryRouter><DatosIngresadosPage /></MemoryRouter></AppContext.Provider>);
  await screen.findByRole("table", { name: "Reportes de disponibilidad" }); for (const heading of ["Turno", "Placa", "Conductor", "Ubicación", "Estado de carga", "Cuándo carga", "Fecha de envío", "Estado", "Estado del turno", "ACCIONES", "Evidencia"]) expect(screen.getByRole("columnheader", { name: heading })).toBeTruthy();
  for (const removed of ["Factura", "Arrastre", "Destino"]) expect(screen.queryByRole("columnheader", { name: removed })).toBeNull();
  expect(await screen.findByText("42")).toBeTruthy(); expect(screen.getByText("ABC-123")).toBeTruthy(); expect(screen.getByText("Juan Pérez")).toBeTruthy(); expect(screen.getByText("Quito")).toBeTruthy(); expect(screen.getByText("Lleno")).toBeTruthy(); expect(screen.getByText("Hoy")).toBeTruthy(); expect(fetchMock.mock.calls.some(([input]) => String(input).includes("/public/availability/reports"))).toBe(true);
  expect(screen.getByRole("cell", { name: "En cola" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Asignar Turno · Turno 42" })).toBeTruthy();
  await userEvent.setup().click(screen.getByRole("button", { name: "Ver informe" })); const image = await screen.findByRole("img", { name: "Evidencia del reporte ABC-123" }); expect(image.getAttribute("src")).toBe("blob:evidence-preview"); expect(requests.find(r => r.path.includes("/documents/doc-1/download"))?.headers).toEqual({ Authorization: "Bearer synthetic-session-token" });
});

it("consulta facturas y fotos por estado sin modificar turnos", async () => {
  const row = { id: "a", sequence: 12, plate: "ABC-0123", driverName: "Ana Ruiz", status: "IN_ROUTE", invoiceNumber: "FAC-75", documentId: "foto-a", createdAt: "2026-12-09T12:00:00Z" };
  const rows = [row, { ...row, id: "b", sequence: 13, plate: "XYZ-0987", status: "WAITING", invoiceNumber: null }];
  vi.stubGlobal("fetch", vi.fn(async (path: string) => path.endsWith("/a/review") ? new Response(JSON.stringify({reviewed:true})) : path.endsWith("/foto-a/download") ? new Response(new Blob(["foto"])) : new Response(JSON.stringify(rows))));
  Object.defineProperty(URL, "createObjectURL", { configurable: true, value: vi.fn(() => "blob:foto-a") });
  Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: vi.fn() });
  const context = { user: { role: "ADMIN" }, data: emptyData, can: () => true } as unknown as AppContextValue;
  render(<AppContext.Provider value={context}><MemoryRouter><DatosIngresadosPage /></MemoryRouter></AppContext.Provider>);
  const user = userEvent.setup();
  await screen.findByText("ABC-0123");
  expect(screen.queryAllByText("Pendiente")).toHaveLength(0);
  expect(screen.getByRole("button", { name: /Marcar atendido/ })).toBeTruthy();
  const search = screen.getByRole("searchbox");
  await user.type(search, "fac-75");
  expect(screen.queryByText("XYZ-0987")).toBeNull();
  await user.clear(search);
  await user.selectOptions(screen.getByRole("combobox", { name: "Estado del turno" }), "IN_ROUTE");
  expect(screen.queryByText("XYZ-0987")).toBeNull();
  await user.click(screen.getByRole("button", { name: "Ver informe" }));
  expect((await screen.findByRole("img")).getAttribute("src")).toBe("blob:foto-a");
  expect(screen.getByRole("dialog").textContent).toContain("Factura FAC-75");
  expect(screen.getByText("Detalle del informe")).toBeTruthy();
  expect(screen.queryAllByText("Pendiente")).toHaveLength(0);
  expect(screen.getByRole("link", {name: "Abrir foto"}).getAttribute("href")).toBe("blob:foto-a");
  await user.click(screen.getByRole("button", {name: "Marcar como revisado"}));
  await screen.findByText("Revisado");
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:foto-a");
  expect(screen.getByRole("button", {name: /Marcar atendido/})).toBeTruthy();
});

it("restringe la evidencia cuando faltan permisos documentales", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify([{ id: "r2", sequence: 43, location: "Tulcán", loadStatus: "VACIO", loadingWhen: "TOMORROW", plate: "XYZ-987", driverName: "Ana Ruiz", documentId: "doc-2", status: "WAITING", invoiceNumber: null, trailerPlate: null, destination: null, dispatchedAt: null, completedAt: null, createdAt: "2026-12-09T12:00:00Z" }]), { status: 200 }))); const context = { user: { role: "CONTADOR" }, data: emptyData, can: () => false, refresh: vi.fn() } as unknown as AppContextValue;
  render(<AppContext.Provider value={context}><MemoryRouter><DatosIngresadosPage /></MemoryRouter></AppContext.Provider>); expect(await screen.findByText("43")).toBeTruthy(); expect(screen.getByText("Vacío")).toBeTruthy(); expect(screen.getByText("Mañana")).toBeTruthy(); expect(screen.getByText("Restringida")).toBeTruthy(); expect(screen.queryByRole("button", { name: "Ver informe" })).toBeNull(); expect(screen.queryByRole("button", { name: /Marcar atendido/ })).toBeNull();
});
