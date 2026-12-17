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
import { MemoryRouter } from "react-router-dom";
import { permisosPorRol, type Role } from "@transporte/shared";
import { AppContext, type AppContextValue } from "../../app/context";
import { tokenKey } from "../../lib/api/client";
import SeguridadPage from "./pages/SeguridadPage";
import RecuperarPage from "./pages/RecuperarPage";
import AccountSecurityActions from "../administracion/components/AccountSecurityActions";
import type { SecurityStatus } from "./pages/security-utils";
import QRCode from "qrcode";

vi.mock("qrcode", () => ({
  default: { toDataURL: vi.fn(async () => "data:image/png;base64,LOCALQR") },
}));
const session = "local-ui-test-session";
const secret = "JBSWY3DPEHPK3PXPTESTSECRET";
const recovery = "test-only-recovery-token-abcdefghijklmnopqrstuvwxyz";
const target = {
  id: "target-user",
  name: "Luis Pruebas",
  email: "luis@example.test",
  role: "SUPERVISOR" as const,
  permisos: [...permisosPorRol.SUPERVISOR],
  active: true,
};
const status: SecurityStatus = {
  totpEnabled: false,
  pendingSetupExpiresAt: null,
  sessions: [
    {
      id: "current-session",
      current: true,
      ip: "127.0.0.1",
      createdAt: "2026-11-17T12:00:00Z",
      expiresAt: "2026-11-17T20:00:00Z",
    },
    {
      id: "other-session",
      current: false,
      ip: "192.0.2.1",
      createdAt: "2026-11-17T11:00:00Z",
      expiresAt: "2026-11-17T19:00:00Z",
    },
  ],
};
function context(role: Role = "ADMIN") {
  const permissions = [...permisosPorRol[role]];
  return {
    user: {
      id: "current-user",
      name: "Ana Pruebas",
      email: "ana@example.test",
      role,
      permisos: permissions,
    },
    can: (permission: string) =>
      permissions.includes(permission as (typeof permissions)[number]),
    notify: vi.fn(),
  } as unknown as AppContextValue;
}
function mount(node: React.ReactNode, ctx = context()) {
  return {
    ...render(
      <MemoryRouter>
        <AppContext.Provider value={ctx}>{node}</AppContext.Provider>
      </MemoryRouter>,
    ),
    ctx,
  };
}
function reply(data: unknown, code = 200) {
  return new Response(JSON.stringify(data), {
    status: code,
    headers: { "Content-Type": "application/json" },
  });
}
function mockApi(
  handler: (
    path: string,
    method: string,
    body: any,
  ) => Response | Promise<Response>,
) {
  const fetchMock = vi.fn((url: RequestInfo | URL, init?: RequestInit) =>
    handler(
      String(url).replace(/^\/api/, ""),
      init?.method || "GET",
      init?.body ? JSON.parse(String(init.body)) : undefined,
    ),
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}
beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
  sessionStorage.setItem(tokenKey, session);
  window.history.replaceState({}, "", "/");
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", {
    configurable: true,
    value() {
      this.setAttribute("open", "");
    },
  });
  Object.defineProperty(HTMLDialogElement.prototype, "close", {
    configurable: true,
    value() {
      this.removeAttribute("open");
    },
  });
});
afterEach(() => {
  cleanup();
  sessionStorage.clear();
  localStorage.clear();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("Seguridad conectada a la API", () => {
  it("muestra sesiones reales y revoca sólo la sesión seleccionada", async () => {
    let sessions = status.sessions;
    const fetchMock = mockApi((path, method) => {
      if (path === "/auth/security") return reply({ ...status, sessions });
      if (path === "/auth/sessions/other-session" && method === "DELETE") {
        sessions = sessions.filter((item) => item.current);
        return reply({ message: "Sesión revocada" });
      }
      return reply({ message: "Ruta inesperada" }, 500);
    });
    const user = userEvent.setup();
    mount(<SeguridadPage />);
    await screen.findByText("IP: 192.0.2.1");
    expect(screen.queryByText(/Chrome|Dell|85%/)).toBeNull();
    await user.click(
      screen.getByRole("button", { name: "Cerrar las otras sesiones" }),
    );
    await user.click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: "Confirmar",
      }),
    );
    await waitFor(() => expect(screen.queryByText("IP: 192.0.2.1")).toBeNull());
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/auth/sessions/other-session",
      expect.objectContaining({ method: "DELETE" }),
    );
    expect(sessionStorage.getItem(tokenKey)).toBe(session);
  });
  it("un error de contraseña no cierra sesión y el éxito sí elimina el token", async () => {
    let success = false;
    const fetchMock = mockApi((path) =>
      path === "/auth/security"
        ? reply(status)
        : reply(
            {
              message: success ? "Actualizada" : "Contraseña actual incorrecta",
              reauthenticate: success,
            },
            success ? 200 : 401,
          ),
    );
    const user = userEvent.setup();
    mount(<SeguridadPage />);
    await screen.findByLabelText("Contraseña actual");
    await user.type(screen.getByLabelText("Contraseña actual"), "anterior");
    await user.type(
      screen.getByLabelText("Nueva contraseña"),
      "NuevaClaveSegura2026!",
    );
    await user.type(
      screen.getByLabelText("Confirmar nueva contraseña"),
      "NuevaClaveSegura2026!",
    );
    await user.click(
      screen.getByRole("button", { name: "Actualizar contraseña" }),
    );
    await screen.findByText("Contraseña actual incorrecta");
    expect(sessionStorage.getItem(tokenKey)).toBe(session);
    success = true;
    await user.click(
      screen.getByRole("button", { name: "Actualizar contraseña" }),
    );
    await waitFor(() => expect(sessionStorage.getItem(tokenKey)).toBeNull());
    expect(fetchMock).toHaveBeenLastCalledWith(
      "/api/auth/password",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          currentPassword: "anterior",
          newPassword: "NuevaClaveSegura2026!",
        }),
      }),
    );
  });
  it("genera QR local, limpia la clave al cancelar y no la guarda en almacenamiento", async () => {
    mockApi((path, method) =>
      path === "/auth/security"
        ? reply(status)
        : path === "/auth/totp/setup" && method === "POST"
          ? reply(
              {
                secret,
                uri: `otpauth://totp/Test?secret=${secret}`,
                expiresAt: new Date(Date.now() + 600000).toISOString(),
              },
              201,
            )
          : reply({ message: "Cancelada" }),
    );
    const user = userEvent.setup();
    const { ctx } = mount(<SeguridadPage />);
    await user.click(
      await screen.findByRole("button", { name: "Configurar dos pasos" }),
    );
    await user.type(
      screen.getByLabelText("Contraseña de confirmación"),
      "ClaveTemporal2026!",
    );
    await user.click(
      screen.getByRole("button", { name: "Generar configuración" }),
    );
    const qr = await screen.findByAltText(
      "Código QR para configurar tu autenticador",
    );
    expect(qr.getAttribute("src")).toBe("data:image/png;base64,LOCALQR");
    expect(QRCode.toDataURL).toHaveBeenCalledWith(
      `otpauth://totp/Test?secret=${secret}`,
      expect.any(Object),
    );
    expect(screen.getByText(secret)).toBeTruthy();
    expect(JSON.stringify(sessionStorage)).not.toContain(secret);
    expect(localStorage.length).toBe(0);
    await user.click(
      screen.getByRole("button", { name: "Cancelar configuración" }),
    );
    await waitFor(() => expect(screen.queryByText(secret)).toBeNull());
    expect(JSON.stringify(vi.mocked(ctx.notify).mock.calls)).not.toContain(
      secret,
    );
  });
  it("confirma TOTP con el código y elimina clave y sesión después de activarlo", async () => {
    const fetchMock = mockApi((path, method) =>
      path === "/auth/security"
        ? reply(status)
        : path === "/auth/totp/setup" && method === "POST"
          ? reply(
              {
                secret,
                uri: `otpauth://totp/Test?secret=${secret}`,
                expiresAt: new Date(Date.now() + 600000).toISOString(),
              },
              201,
            )
          : reply({ reauthenticate: true }),
    );
    const user = userEvent.setup();
    mount(<SeguridadPage />);
    await user.click(
      await screen.findByRole("button", { name: "Configurar dos pasos" }),
    );
    await user.type(
      screen.getByLabelText("Contraseña de confirmación"),
      "TemporalParaSetup2026!",
    );
    await user.click(
      screen.getByRole("button", { name: "Generar configuración" }),
    );
    await screen.findByText(secret);
    await user.type(screen.getByLabelText("Código del autenticador"), "654321");
    await user.click(
      screen.getByRole("button", { name: "Verificar y activar" }),
    );
    await waitFor(() => expect(sessionStorage.getItem(tokenKey)).toBeNull());
    expect(screen.queryByText(secret)).toBeNull();
    expect(fetchMock).toHaveBeenLastCalledWith(
      "/api/auth/totp/confirm",
      expect.objectContaining({ body: JSON.stringify({ code: "654321" }) }),
    );
  });
  it("desactiva TOTP con contraseña y código, y solicita nueva sesión", async () => {
    const fetchMock = mockApi((path) =>
      path === "/auth/security"
        ? reply({ ...status, totpEnabled: true })
        : reply({ reauthenticate: true }),
    );
    const user = userEvent.setup();
    mount(<SeguridadPage />);
    await user.click(
      await screen.findByRole("button", {
        name: "Desactivar verificación en dos pasos",
      }),
    );
    const dialog = within(screen.getByRole("dialog"));
    await user.type(
      dialog.getByLabelText("Contraseña de confirmación"),
      "TemporalParaDesactivar2026!",
    );
    await user.type(dialog.getByLabelText("Código del autenticador"), "234567");
    await user.click(dialog.getByRole("button", { name: "Confirmar" }));
    await waitFor(() => expect(sessionStorage.getItem(tokenKey)).toBeNull());
    expect(fetchMock).toHaveBeenLastCalledWith(
      "/api/auth/totp/disable",
      expect.objectContaining({
        body: JSON.stringify({
          password: "TemporalParaDesactivar2026!",
          code: "234567",
        }),
      }),
    );
  });
});

describe("Recuperación local y administración", () => {
  it("registra solicitud sin afirmar envío de correo", async () => {
    const fetchMock = mockApi(() =>
      reply({
        message: "Contacta al administrador para verificar tu identidad.",
      }),
    );
    const user = userEvent.setup();
    mount(<RecuperarPage />);
    await user.type(
      screen.getByLabelText("Correo electrónico"),
      "ana@example.test",
    );
    await user.click(
      screen.getByRole("button", { name: "Registrar solicitud" }),
    );
    await screen.findByText(
      "Contacta al administrador para verificar tu identidad.",
    );
    expect(screen.getByText(/El sistema no envía correos/)).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/auth/recovery/request",
      expect.objectContaining({
        body: JSON.stringify({ email: "ana@example.test" }),
      }),
    );
  });
  it("retira token del fragmento, lo envía sólo al restablecer y lo descarta después", async () => {
    window.history.replaceState({}, "", `/recuperar#token=${recovery}`);
    const fetchMock = mockApi(() =>
      reply({ message: "Contraseña actualizada" }),
    );
    const user = userEvent.setup();
    mount(<RecuperarPage />);
    expect(window.location.hash).toBe("");
    expect(fetchMock).not.toHaveBeenCalled();
    await user.type(
      screen.getByLabelText("Nueva contraseña"),
      "RecuperadaTemporal2026!",
    );
    await user.type(
      screen.getByLabelText("Confirmar nueva contraseña"),
      "RecuperadaTemporal2026!",
    );
    await user.click(
      screen.getByRole("button", { name: "Guardar nueva contraseña" }),
    );
    await screen.findByText(/Tu contraseña fue actualizada/);
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/auth/recovery/reset",
      expect.objectContaining({
        body: JSON.stringify({
          token: recovery,
          newPassword: "RecuperadaTemporal2026!",
        }),
      }),
    );
    expect(document.body.textContent).not.toContain(recovery);
    expect(sessionStorage.getItem(tokenKey)).toBeNull();
    expect(localStorage.length).toBe(0);
    expect(
      screen.queryByRole("button", { name: "Guardar nueva contraseña" }),
    ).toBeNull();
  });
  it("el enlace administrativo se entrega manualmente y desaparece al cerrar", async () => {
    const fetchMock = mockApi(() =>
      reply(
        {
          recoveryPath: `/recuperar#token=${recovery}`,
          expiresAt: new Date(Date.now() + 1800000).toISOString(),
        },
        201,
      ),
    );
    const user = userEvent.setup();
    const { ctx } = mount(<AccountSecurityActions target={target} />);
    await user.click(
      screen.getByRole("button", { name: "Generar enlace de recuperación" }),
    );
    await user.type(
      screen.getByLabelText("Motivo de la intervención"),
      "Identidad verificada presencialmente",
    );
    await user.click(screen.getByRole("checkbox"));
    await user.click(screen.getByRole("button", { name: "Generar enlace" }));
    const field = await screen.findByLabelText("Enlace de recuperación");
    expect((field as HTMLTextAreaElement).value).toContain(
      `#token=${recovery}`,
    );
    expect(screen.getByText(/No se ha enviado ningún correo/)).toBeTruthy();
    expect(fetchMock.mock.calls).toHaveLength(1);
    expect(ctx.notify).not.toHaveBeenCalled();
    await user.click(
      screen.getByRole("button", { name: "Cerrar y ocultar enlace" }),
    );
    expect(screen.queryByLabelText("Enlace de recuperación")).toBeNull();
    expect(JSON.stringify(sessionStorage)).not.toContain(recovery);
  });
  it("restablecer autenticador exige contraseña y código del administrador, y conserva sesión ante 401", async () => {
    let accepted = false;
    const fetchMock = mockApi((path) =>
      path === "/auth/security"
        ? reply({ ...status, totpEnabled: true })
        : reply(
            { message: accepted ? "Restablecido" : "Código inválido" },
            accepted ? 201 : 401,
          ),
    );
    const user = userEvent.setup();
    const { ctx } = mount(<AccountSecurityActions target={target} />);
    await user.click(
      screen.getByRole("button", { name: "Restablecer autenticador" }),
    );
    await screen.findByLabelText("Tu contraseña de administrador");
    async function fill() {
      const reason = screen.getByLabelText("Motivo de la intervención"),
        password = screen.getByLabelText("Tu contraseña de administrador"),
        code = screen.getByLabelText(
          "Código de tu autenticador de administrador",
        );
      await user.clear(reason);
      await user.type(reason, "Identidad verificada por canal independiente");
      if (!(screen.getByRole("checkbox") as HTMLInputElement).checked)
        await user.click(screen.getByRole("checkbox"));
      await user.clear(password);
      await user.type(password, "AdminTemporal2026!");
      await user.clear(code);
      await user.type(code, "123456");
    }
    await fill();
    await user.click(
      screen.getByRole("button", { name: "Confirmar restablecimiento" }),
    );
    await screen.findByText("Código inválido");
    expect(sessionStorage.getItem(tokenKey)).toBe(session);
    accepted = true;
    await fill();
    await user.click(
      screen.getByRole("button", { name: "Confirmar restablecimiento" }),
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(fetchMock).toHaveBeenLastCalledWith(
      "/api/users/target-user/totp/reset",
      expect.objectContaining({
        body: JSON.stringify({
          motivo: "Identidad verificada por canal independiente",
          currentPassword: "AdminTemporal2026!",
          code: "123456",
        }),
      }),
    );
    expect(JSON.stringify(vi.mocked(ctx.notify).mock.calls)).not.toContain(
      "123456",
    );
    expect(sessionStorage.getItem(tokenKey)).toBe(session);
  });
  it("oculta acciones administrativas cuando faltan permisos", () => {
    const fetchMock = mockApi(() => reply({}));
    mount(<AccountSecurityActions target={target} />, context("SUPERVISOR"));
    expect(screen.queryByRole("button")).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("muestra una denegación 403 del servidor sin afirmar éxito", async () => {
    mockApi(() => reply({ message: "Tu cuenta no tiene permiso" }, 403));
    const user = userEvent.setup();
    const { ctx } = mount(<AccountSecurityActions target={target} />);
    await user.click(
      screen.getByRole("button", { name: "Generar enlace de recuperación" }),
    );
    fireEvent.change(screen.getByLabelText("Motivo de la intervención"), {
      target: { value: "Motivo válido de intervención" },
    });
    await user.click(screen.getByRole("checkbox"));
    await user.click(screen.getByRole("button", { name: "Generar enlace" }));
    await screen.findByText("Tu cuenta no tiene permiso");
    expect(screen.queryByLabelText("Enlace de recuperación")).toBeNull();
    expect(ctx.notify).not.toHaveBeenCalled();
  });
});
