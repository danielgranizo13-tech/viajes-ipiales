// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { AppContext, type AppContextValue } from "../../../app/context";
import { api } from "../../../lib/api/client";
import type { AccountingTrip } from "../../../types";
import ContabilidadPage from "../../contabilidad/pages/ContabilidadPage";
import LiquidacionPage from "./LiquidacionPage";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); sessionStorage.clear(); });

it("explica qué falta y guarda solo la referencia modificada con motivo", async () => {
  const trip: AccountingTrip = {
    id: "trip-test", code: "VJ-001", routeName: "Ipiales", country: "Colombia",
    client: "Cliente", cargo: "Carga", departureAt: "2026-11-01T10:00:00Z", stage: "PROGRAMADO",
    accounting: { currency: "USD", freight: 100, cost: 0, fuel: 0, advance: 0, invoice: "", paid: false, closed: false },
  };
  const writes: unknown[] = [];
  vi.stubGlobal("fetch", vi.fn(async (input: string, init?: RequestInit) => {
    const path = String(input);
    if (init?.method === "PUT") { writes.push(JSON.parse(String(init.body))); return Response.json({ ok: true }); }
    if (path.endsWith("/operation")) return Response.json({ tripId: trip.id, code: trip.code, country: "Colombia", fields: null, readiness: { policyActive: false, requiredDocuments: [], missingDocuments: [], canClose: true } });
    return Response.json({ tripId: trip.id, code: trip.code, currency: "USD", accounting: trip.accounting, invoices: [], payments: [], expenses: [], totals: { invoiced: 0, collected: 0, pending: 0, expenses: 0, unreconciled: 0 }, detailed: false });
  }));
  const context = {
    accountingTrips: [trip], can: (permission: string) => permission === "contabilidad:leer" || permission === "contabilidad:editar",
    mutate: api, notify: vi.fn(),
  } as unknown as AppContextValue;
  render(<AppContext.Provider value={context}><MemoryRouter initialEntries={["/liquidacion/trip-test"]}><Routes><Route path="/contabilidad" element={<ContabilidadPage />} /><Route path="/liquidacion/:id" element={<LiquidacionPage />}/></Routes></MemoryRouter></AppContext.Provider>);
  const button = await screen.findByRole("button", { name: "Guardar referencias" }) as HTMLButtonElement;
  expect(button.disabled).toBe(true);
  expect(screen.getByRole("status").textContent).toContain("Escribe o modifica");
  const user = userEvent.setup();
  await user.type(screen.getByLabelText("Planilla / hoja de ruta"), "PLA-123");
  expect(button.disabled).toBe(true);
  expect(screen.getByRole("status").textContent).toContain("motivo de al menos cinco");
  await user.type(screen.getByLabelText(/Motivo del cambio/), "Referencia recibida");
  expect(button.disabled).toBe(false);
  await user.click(button);
  await waitFor(() => expect(writes).toEqual([{ planilla: "PLA-123", motivo: "Referencia recibida" }]));
});
