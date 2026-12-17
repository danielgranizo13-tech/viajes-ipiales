// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import PublicTripPage from "./PublicTripPage";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});

it("muestra la marca BearCargo en el formulario público", () => {
  render(<PublicTripPage />);
  expect(screen.getByText("BearCargo")).toBeTruthy();
  expect(document.querySelector("img.brand-mark")?.getAttribute("src")).toBe("/bearcargo.png");
});

it("terminates unavailable check-ins after location and load status without posting", async () => {
  const fetcher = vi.fn();
  vi.stubGlobal("fetch", fetcher);
  render(<PublicTripPage />);
  const user = userEvent.setup();

  expect(
    screen.getByRole("heading", { name: "¿Cuál es tu ubicación actual?" }),
  ).toBeTruthy();
  await user.type(screen.getByRole("textbox", { name: "Ubicación" }), "Quito");
  await user.click(screen.getByRole("button", { name: "Continuar" }));
  expect(screen.getByRole("heading", { name: "¿Vas cargado o vacío?" })).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "Voy vacío" }));

  expect(
    screen.getByRole("heading", { name: "¿Estás disponible para reportarte?" }),
  ).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "No estoy disponible" }));

  expect(screen.getByRole("status").textContent).toContain("Gracias por informar");
  expect(screen.queryByRole("textbox", { name: "Placa" })).toBeNull();
  expect(screen.queryByRole("textbox", { name: "Nombre completo" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Hoy" })).toBeNull();
  expect(fetcher).not.toHaveBeenCalled();
});

it("requires a manual ETA before revealing camera when the vehicle is off plant", async () => {
  let atPlant = false;
  let poll: (() => void) | undefined;
  vi.spyOn(window, "setInterval").mockImplementation((handler, delay) => {
    if (delay === 4000) poll = handler as () => void;
    return 1 as unknown as ReturnType<typeof window.setInterval>;
  });
  vi.spyOn(window, "clearInterval").mockImplementation(() => undefined);
  const fetchMock = vi.fn(async (input: RequestInfo | URL, _init?: RequestInit) => {
    const path = String(input);
    if (path.endsWith("/lookup-active")) return new Response(JSON.stringify({ active: false }), { status: 200 });
    if (path.endsWith("/reports/report-offsite/status")) return new Response(JSON.stringify({
      id: "report-offsite", sequence: 18, plate: "IBA-0456", driverName: "Juan Pérez",
      loadingWhen: "TODAY", loadingDate: "2026-12-16", enPlanta: atPlant, status: "WAITING", invoiceNumber: null,
    }), { status: 200 });
    return new Response(JSON.stringify({ id: "report-offsite", turnNumber: 18, plate: "IBA-0456", loadingWhenDisplay: "Hoy", loadingDate: "2026-12-16", driverName: "Juan Pérez", enPlanta: false }), { status: 201 });
  });
  vi.stubGlobal("fetch", fetchMock);
  const getUserMedia = vi.fn().mockResolvedValue({ getTracks: () => [{ stop: vi.fn() }] });
  vi.stubGlobal("navigator", { ...navigator, mediaDevices: { getUserMedia } });
  vi.spyOn(HTMLVideoElement.prototype, "play").mockResolvedValue(undefined);
  Object.defineProperty(HTMLVideoElement.prototype, "videoWidth", { configurable: true, get: () => 640 });
  Object.defineProperty(HTMLVideoElement.prototype, "videoHeight", { configurable: true, get: () => 480 });
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ drawImage: vi.fn() } as unknown as CanvasRenderingContext2D);
  vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation(callback => callback(new Blob(["synthetic camera image"], { type: "image/jpeg" })));

  render(<PublicTripPage />);
  const user = userEvent.setup();
  await user.type(screen.getByRole("textbox", { name: "Ubicación" }), "Quito");
  await user.click(screen.getByRole("button", { name: "Continuar" }));
  await user.click(screen.getByRole("button", { name: "Voy cargado" }));
  await user.click(screen.getByRole("button", { name: "Sí, estoy disponible" }));
  await user.click(screen.getByRole("button", { name: "Hoy" }));
  await user.type(screen.getByRole("textbox", { name: "Placa" }), "iba456");
  await user.click(screen.getByRole("button", { name: "Continuar" }));
  await user.type(screen.getByRole("textbox", { name: "Nombre completo" }), "Juan Pérez");
  await user.click(screen.getByRole("button", { name: "Continuar" }));
  await user.click(screen.getByRole("button", { name: "No está en planta" }));

  const eta = screen.getByLabelText("Hora estimada de llegada a planta") as HTMLInputElement;
  expect(eta.type).toBe("time");
  expect(screen.queryByRole("button", { name: "Abrir cámara" })).toBeNull();
  await user.type(eta, "14:30");
  expect(screen.getByRole("button", { name: "Abrir cámara" })).toBeTruthy();
  expect(getUserMedia).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button", { name: "Abrir cámara" }));
  await screen.findByLabelText("Vista previa de cámara");
  await user.click(screen.getByRole("button", { name: "Tomar foto" }));
  await user.click(await screen.findByRole("button", { name: "Enviar reporte" }));

  await waitFor(() => expect(localStorage.getItem("availabilityCheckInId")).toBe("report-offsite"));
  const submitted = fetchMock.mock.calls.find(([path]) => String(path) === "/api/public/availability")?.[1]?.body as FormData;
  expect(submitted.get("en_planta")).toBe("false");
  expect(submitted.get("hora_estimada_llegada")).toBe("14:30");
  expect(submitted.get("loadingDate")).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  expect(await screen.findByRole("heading", { name: "Estado: En seguimiento (Fuera de planta)" })).toBeTruthy();
  expect(screen.getByText("Tu unidad (IBA-0456) ya está registrada en cola. Aún no tienes turno asignado porque figuras fuera de planta. Siguiente paso: registra tu llegada (check-in) al ingresar a la planta para habilitar tu turno.")).toBeTruthy();
  expect(screen.getByRole("alert").textContent).toBe("Aún no puedes recibir turno porque te encuentras Fuera de planta. Acércate a la planta y confirma tu ingreso para entrar a asignación.");
  expect(screen.getByText("Pendiente de asignación")).toBeTruthy();
  expect(screen.queryByText("Turno 18")).toBeNull();

  atPlant = true;
  await act(async () => { poll?.(); });
  await waitFor(() => expect(screen.queryByRole("heading", { name: "Estado: En seguimiento (Fuera de planta)" })).toBeNull());
  expect(screen.getByText(/tu turno está en cola/i)).toBeTruthy();
});

it("shows the assigned driver a details form and a BearCargo button", async () => {
  let driverStatus: "WAITING" | "CALLED" | "IN_ROUTE" = "WAITING";
  let poll: (() => void) | undefined;
  vi.spyOn(window, "setInterval").mockImplementation((handler, delay) => { if (delay === 4000) poll = handler as () => void; return 1 as unknown as ReturnType<typeof window.setInterval>; });
  vi.spyOn(window, "clearInterval").mockImplementation(() => undefined);
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input);
    if (path.endsWith("/reports/report-123/status")) {
      return new Response(JSON.stringify({ id: "report-123", sequence: 17, plate: "IBA-0456", driverName: "Juan Pérez", status: driverStatus, invoiceNumber: null, enPlanta: true }), { status: 200 });
    }
    if (path.endsWith("/reports/report-123/dispatch-details")) {
      driverStatus = "IN_ROUTE";
      return new Response(JSON.stringify({ id: "report-123", sequence: 17, plate: "IBA-0456", driverName: "Juan Pérez", status: driverStatus, invoiceNumber: "FAC-77" }), { status: 201 });
    }
    return new Response(JSON.stringify({
      id: "report-123", turnNumber: 17, plate: "IBA-0456", loadingWhenDisplay: "Mañana", driverName: "Juan Pérez",
    }), { status: 201, headers: { "Content-Type": "application/json" } });
  });
  vi.stubGlobal("fetch", fetchMock);
  const stop = vi.fn();
  const stream = { getTracks: () => [{ stop }] } as unknown as MediaStream;
  const getUserMedia = vi.fn().mockResolvedValue(stream);
  vi.stubGlobal("navigator", { ...navigator, mediaDevices: { getUserMedia } });
  Object.defineProperty(URL, "createObjectURL", { configurable: true, value: vi.fn(() => "blob:availability-photo") });
  Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: vi.fn() });
  vi.spyOn(HTMLVideoElement.prototype, "play").mockResolvedValue(undefined);
  Object.defineProperty(HTMLVideoElement.prototype, "videoWidth", { configurable: true, get: () => 640 });
  Object.defineProperty(HTMLVideoElement.prototype, "videoHeight", { configurable: true, get: () => 480 });
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ drawImage: vi.fn() } as unknown as CanvasRenderingContext2D);
  vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation((callback) => callback(new Blob(["synthetic camera image"], { type: "image/jpeg" })));

  const rendered = render(<PublicTripPage />);
  const user = userEvent.setup();
  await user.type(screen.getByRole("textbox", { name: "Ubicación" }), "Quito");
  await user.click(screen.getByRole("button", { name: "Continuar" }));
  await user.click(screen.getByRole("button", { name: "Voy cargado" }));
  await user.click(screen.getByRole("button", { name: "Sí, estoy disponible" }));
  await user.click(screen.getByRole("button", { name: "Mañana" }));
  await user.type(screen.getByRole("textbox", { name: "Placa" }), "iba456");
  await user.click(screen.getByRole("button", { name: "Continuar" }));
  await user.type(screen.getByRole("textbox", { name: "Nombre completo" }), "Juan Pérez");
  await user.click(screen.getByRole("button", { name: "Continuar" }));
  expect(screen.getByText(/Tu turno está programado para mañana.*no necesitas reportarte hoy/i)).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "En planta" }));
  await user.click(screen.getByRole("button", { name: "Abrir cámara" }));
  await screen.findByLabelText("Vista previa de cámara");
  expect(document.querySelectorAll('input[type="file"]')).toHaveLength(0);
  await user.click(screen.getByRole("button", { name: "Tomar foto" }));
  await user.click(await screen.findByRole("button", { name: "Enviar reporte" }));

  expect(await screen.findByText("Turno 17")).toBeTruthy();
  expect(localStorage.getItem("availabilityCheckInId")).toBe("report-123");
  expect(await screen.findByText(/tu turno está en cola/i)).toBeTruthy();
  driverStatus = "CALLED";
  expect(poll).toBeTypeOf("function");
  await act(async () => { poll?.(); });
  await waitFor(() => expect(screen.getByRole("textbox", { name: "Número de factura" })).toBeTruthy());

  const invoice = screen.getByRole("textbox", { name: "Número de factura" });
  expect(screen.getAllByRole("textbox")).toHaveLength(1);
  expect(screen.queryByRole("link", { name: /reportar entrega/i })).toBeNull();
  await user.type(invoice, "FAC-77");
  expect(screen.queryByRole("textbox", { name: "Placa de arrastre (opcional)" })).toBeNull();
  expect(screen.queryByRole("textbox", { name: "Ciudad de destino" })).toBeNull();
  await user.click(screen.getByRole("button", { name: "Guardar factura" }));
  const delivery = await screen.findByRole("link", { name: "Reportar Entrega" });
  const deliveryUrl = new URL(delivery.getAttribute("href")!);
  expect(deliveryUrl.origin + deliveryUrl.pathname + deliveryUrl.hash).toBe("https://bearcargo-production.up.railway.app/#nuevo");
  expect(Object.fromEntries(deliveryUrl.searchParams)).toEqual({ turno_id: "report-123", placa: "IBA-0456", conductor: "Juan Pérez", factura: "FAC-77" });
  const submitCall = fetchMock.mock.calls.find(([path]) => String(path) === "/api/public/availability");
  expect(submitCall?.[1]?.method).toBe("POST");
  const submittedForm = submitCall?.[1]?.body as FormData;
  expect(submittedForm.get("en_planta")).toBe("true");
  expect(submittedForm.get("hora_estimada_llegada")).toBeNull();
  const detailsCall = fetchMock.mock.calls.find(([path]) => String(path).endsWith("/reports/report-123/dispatch-details"));
  expect(detailsCall?.[1]?.method).toBe("POST");
  expect(JSON.parse(String(detailsCall?.[1]?.body))).toEqual({ invoiceNumber: "FAC-77" });
  expect(stop).toHaveBeenCalledTimes(1);

  rendered.unmount();
  render(<PublicTripPage />);
  const returningUser = userEvent.setup();
  await returningUser.type(screen.getByRole("textbox", { name: "Ubicación" }), "Quito");
  await returningUser.click(screen.getByRole("button", { name: "Continuar" }));
  await returningUser.click(screen.getByRole("button", { name: "Voy cargado" }));
  await returningUser.click(screen.getByRole("button", { name: "Sí, estoy disponible" }));
  await returningUser.click(screen.getByRole("button", { name: "Mañana" }));
  await returningUser.type(screen.getByRole("textbox", { name: "Placa" }), "iba456");
  await returningUser.click(screen.getByRole("button", { name: "Continuar" }));
  expect(await screen.findByRole("link", { name: "Reportar Entrega" })).toBeTruthy();
  expect(fetchMock.mock.calls.filter(([path]) => String(path) === "/api/public/availability")).toHaveLength(1);
});

it("lets a returning driver open turn lookup and resume without repeating check-in", async () => {
  localStorage.setItem("availabilityCheckInId", "report-123");
  localStorage.setItem("availabilityCheckInPlate", "IBA-0456");
  const fetchMock = vi.fn(async (input: RequestInfo | URL, _init?: RequestInit) => {
    expect(String(input)).toBe("/api/public/availability/reports/report-123/status");
    return new Response(JSON.stringify({
      id: "report-123", sequence: 17, plate: "IBA-0456", driverName: "Juan Pérez",
      loadingWhen: "TODAY", status: "CALLED", invoiceNumber: null, enPlanta: true,
    }), { status: 200, headers: { "Content-Type": "application/json" } });
  });
  vi.stubGlobal("fetch", fetchMock);
  render(<PublicTripPage />);
  const user = userEvent.setup();

  await user.click(screen.getByRole("button", { name: "Ya tengo un turno" }));
  await user.type(screen.getByRole("textbox", { name: "Placa" }), "iba456");
  await user.click(screen.getByRole("button", { name: "Buscar turno" }));

  expect(await screen.findByText("Turno 17")).toBeTruthy();
  expect(await screen.findByRole("textbox", { name: "Número de factura" })).toBeTruthy();
  expect(fetchMock).toHaveBeenCalled();
  expect(fetchMock.mock.calls.every(([path]) => String(path) === "/api/public/availability/reports/report-123/status")).toBe(true);
});

it("hides assigned-turn details when a returning driver is not in plant", async () => {
  localStorage.setItem("availabilityCheckInId", "report-123");
  localStorage.setItem("availabilityCheckInPlate", "IBA-0456");
  const fetchMock = vi.fn(async () => new Response(JSON.stringify({
    id: "report-123", sequence: 17, plate: "IBA-0456", driverName: "Juan Pérez",
    loadingWhen: "TODAY", status: "CALLED", invoiceNumber: null, enPlanta: false,
  }), { status: 200, headers: { "Content-Type": "application/json" } }));
  vi.stubGlobal("fetch", fetchMock);
  render(<PublicTripPage />);
  const user = userEvent.setup();

  await user.click(screen.getByRole("button", { name: "Ya tengo un turno" }));
  await user.type(screen.getByRole("textbox", { name: "Placa" }), "iba456");
  await user.click(screen.getByRole("button", { name: "Buscar turno" }));

  expect(await screen.findByRole("heading", { name: "Estado: En seguimiento (Fuera de planta)" })).toBeTruthy();
  expect(screen.getByRole("alert").textContent).toBe("Aún no puedes recibir turno porque te encuentras Fuera de planta. Acércate a la planta y confirma tu ingreso para entrar a asignación.");
  expect(screen.queryByText("Turno 17")).toBeNull();
  expect(screen.queryByRole("textbox", { name: "Número de factura" })).toBeNull();
});
