// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AppContext, type AppContextValue } from "../../../app/context";
import type { Trip } from "../../../types";
import TripManagement from "./TripManagement";

const trip: Trip = {
  id: "trip-1",
  code: "VJ-TEST-1",
  stage: "PROGRAMADO",
  vehicleId: "v1",
  driverId: "d1",
  trailerId: "r1",
  routeId: "route-1",
  departureAt: "2026-11-17T15:00:00Z",
  estimatedAvailableAt: "2026-11-26T15:00:00Z",
  cargo: "Carga",
  client: "Cliente demo",
  blocked: false,
  events: [],
};
function setup(
  current: Trip = trip,
  permissions = [
    "viajes:cancelar",
    "viajes:reasignar",
    "vehiculos:leer",
    "conductores:leer",
    "arrastres:leer",
  ],
) {
  const mutate = vi.fn().mockResolvedValue(current),
    notify = vi.fn();
  const vehicles = [
    {
      id: "v1",
      plate: "ACT-001",
      company: "Empresa",
      capacity: 30,
      blocked: false,
      ownerDriverId: "d1",
    },
    {
      id: "v2",
      plate: "LIB-002",
      company: "Empresa",
      capacity: 30,
      blocked: false,
      ownerDriverId: "d2",
    },
    {
      id: "v3",
      plate: "OCU-003",
      company: "Empresa",
      capacity: 30,
      blocked: false,
      ownerDriverId: "d3",
    },
  ];
  const ctx = {
    can: (p: string) => permissions.includes(p),
    mutate,
    notify,
    data: {
      vehicles,
      drivers: [
        {
          id: "d1",
          name: "Conductor actual",
          company: "Empresa",
          phone: "0999999999",
        },
        {
          id: "d2",
          name: "Conductor libre",
          company: "Empresa",
          phone: "0999999998",
        },
      ],
      trailers: [
        { id: "r1", plate: "ARR-001", capacity: 30, active: true },
        { id: "r2", plate: "ARR-002", capacity: 30, active: true },
        { id: "r3", plate: "ARR-003", capacity: 0, active: false },
      ],
      companies: [],
      trips: [
        current,
        {
          ...trip,
          id: "other",
          vehicleId: "v3",
          driverId: "d3",
          trailerId: "r2",
        },
      ],
    },
    availability: vehicles.map((v) => ({ vehicle: v, color: "verde" })),
  } as unknown as AppContextValue;
  render(
    <AppContext.Provider value={ctx}>
      <TripManagement trip={current} />
    </AppContext.Provider>,
  );
  return { mutate, notify };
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
afterEach(cleanup);
describe("Gestión real de un despacho programado", () => {
  it("reasigna sólo cambios, permite retirar arrastre y excluye recursos ocupados/inactivos", async () => {
    const user = userEvent.setup(),
      { mutate } = setup();
    await user.click(
      screen.getByRole("button", { name: "Reasignar recursos" }),
    );
    const dialog = within(screen.getByRole("dialog"));
    expect(dialog.queryByRole("option", { name: /OCU-003/ })).toBeNull();
    expect(
      dialog.queryByRole("option", { name: /ARR-002|ARR-003/ }),
    ).toBeNull();
    await user.selectOptions(
      dialog.getByLabelText("Vehículo para el viaje"),
      "v2",
    );
    await user.selectOptions(
      dialog.getByLabelText("Arrastre para el viaje"),
      "",
    );
    await user.type(
      dialog.getByLabelText("Motivo de reasignación"),
      "Cambio de unidad antes de salida",
    );
    await user.click(dialog.getByRole("checkbox"));
    await user.click(
      dialog.getByRole("button", { name: "Confirmar reasignación" }),
    );
    expect(mutate).toHaveBeenCalledWith("/trips/trip-1/reassign", "POST", {
      vehicleId: "v2",
      driverId: "d2",
      trailerId: null,
      reason: "Cambio de unidad antes de salida",
    });
  });
  it("cancelar requiere confirmación y conserva conflicto del servidor para corregir", async () => {
    const user = userEvent.setup(),
      { mutate } = setup();
    mutate.mockRejectedValueOnce(
      new Error("El viaje tiene contabilidad cerrada o pagada."),
    );
    await user.click(screen.getByRole("button", { name: "Cancelar viaje" }));
    const dialog = within(screen.getByRole("dialog"));
    expect(
      (
        dialog.getByRole("button", {
          name: "Confirmar cancelación",
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
    await user.type(
      dialog.getByLabelText("Motivo de cancelación"),
      "Cliente pospone el despacho",
    );
    await user.click(dialog.getByRole("checkbox"));
    await user.click(
      dialog.getByRole("button", { name: "Confirmar cancelación" }),
    );
    expect(mutate).toHaveBeenCalledWith("/trips/trip-1/cancel", "POST", {
      reason: "Cliente pospone el despacho",
    });
    expect((await screen.findByRole("alert")).textContent).toContain(
      "contabilidad cerrada",
    );
    expect(
      (dialog.getByLabelText("Motivo de cancelación") as HTMLTextAreaElement)
        .value,
    ).toBe("Cliente pospone el despacho");
  });
  it.each([
    { ...trip, stage: "EN_RUTA" as const },
    { ...trip, blocked: true },
  ])("no ofrece mutación de un viaje iniciado o bloqueado", (current) => {
    const { mutate } = setup(current);
    expect(
      (
        screen.getByRole("button", {
          name: "Cancelar viaje",
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
    expect(
      (
        screen.getByRole("button", {
          name: "Reasignar recursos",
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
    expect(mutate).not.toHaveBeenCalled();
  });
  it("oculta las operaciones sin permiso", () => {
    setup(trip, []);
    expect(screen.queryByRole("button")).toBeNull();
  });
});
