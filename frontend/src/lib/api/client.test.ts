// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api, exportCsv, exportExcel, tokenKey } from "./client";

beforeEach(() => sessionStorage.clear());
afterEach(() => {
  sessionStorage.clear();
  vi.unstubAllGlobals();
});

describe("Respuestas de una sesión anterior", () => {
  it("conserva la sesión al rechazar contraseña de verificación en seguridad", async () => {
    sessionStorage.setItem(tokenKey, "active-session");
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          new Response(
            JSON.stringify({ message: "Contraseña actual incorrecta" }),
            { status: 401 },
          ),
        ),
    );
    await expect(
      api(
        "/auth/password",
        "POST",
        { currentPassword: "incorrecta", newPassword: "nueva-clave-de-prueba" },
        { keepSessionOnUnauthorized: true },
      ),
    ).rejects.toMatchObject({ status: 401 });
    expect(sessionStorage.getItem(tokenKey)).toBe("active-session");
  });
  it.each([
    {
      name: "consulta de datos",
      request: () => api("/dashboard"),
      path: "/api/dashboard",
    },
    {
      name: "exportación CSV",
      request: () => exportCsv(),
      path: "/api/reports/export",
    },
    {
      name: "exportación Excel",
      request: () => exportExcel(),
      path: "/api/reports/excel",
    },
  ])(
    "no elimina la nueva sesión por un 401 tardío de $name",
    async ({ request, path }) => {
      let finishOldRequest!: (response: Response) => void;
      const fetchMock = vi.fn(
        () =>
          new Promise<Response>((resolve) => {
            finishOldRequest = resolve;
          }),
      );
      vi.stubGlobal("fetch", fetchMock);
      const expired = vi.fn();
      window.addEventListener("session-expired", expired);
      try {
        sessionStorage.setItem(tokenKey, "old-test-session");
        const oldResult = request().catch((error: unknown) => error);
        expect(fetchMock).toHaveBeenCalledWith(
          path,
          expect.objectContaining({
            headers: expect.objectContaining({
              Authorization: "Bearer old-test-session",
            }),
          }),
        );

        // El usuario inicia otra sesión mientras la solicitud anterior sigue pendiente.
        sessionStorage.setItem(tokenKey, "new-test-session");
        finishOldRequest(
          new Response(JSON.stringify({ message: "Sesión anterior vencida" }), {
            status: 401,
            headers: { "Content-Type": "application/json" },
          }),
        );
        expect(await oldResult).toMatchObject({ status: 401 });
        expect(sessionStorage.getItem(tokenKey)).toBe("new-test-session");
        expect(expired).not.toHaveBeenCalled();
      } finally {
        window.removeEventListener("session-expired", expired);
      }
    },
  );
});
