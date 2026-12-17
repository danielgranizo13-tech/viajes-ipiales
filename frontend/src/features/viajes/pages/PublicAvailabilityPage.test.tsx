// @vitest-environment jsdom
import { afterEach, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import PublicAvailabilityPage from "./PublicAvailabilityPage";

afterEach(() => {
  cleanup();
});

it("uses only Hoy/Mañana after an affirmative availability response", async () => {
  render(<PublicAvailabilityPage />);
  const user = userEvent.setup();

  await user.type(screen.getByRole("textbox", { name: "Ubicación" }), "Quito");
  await user.click(screen.getByRole("button", { name: "Continuar" }));
  await user.click(screen.getByRole("button", { name: "Voy cargado" }));
  expect(screen.getByRole("heading", { name: "¿Estás disponible para reportarte?" })).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "Sí, estoy disponible" }));

  expect(screen.getByRole("heading", { name: "¿Cuándo vas a cargar?" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Hoy" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Mañana" })).toBeTruthy();
  expect(screen.queryByRole("spinbutton")).toBeNull();
  expect(screen.queryByRole("combobox")).toBeNull();
  expect(screen.queryByText(/horas o días|tiempo aproximado|tiempo estimado/i)).toBeNull();
  expect(screen.queryByRole("button", { name: /no tengo un tiempo estimado/i })).toBeNull();

  await user.click(screen.getByRole("button", { name: "Mañana" }));
  expect(screen.getByRole("heading", { name: "¿Cuál es la placa del vehículo?" })).toBeTruthy();
});
