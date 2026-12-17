const base = (import.meta.env.VITE_API_URL || "/api").replace(/\/$/, "");
export const tokenKey = "transporteops.session";
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public fields: { field: string; message: string }[] = [],
  ) {
    super(message);
  }
}
export async function api<T>(
  path: string,
  method = "GET",
  body?: unknown,
  options: { keepSessionOnUnauthorized?: boolean } = {},
): Promise<T> {
  const token = sessionStorage.getItem(tokenKey);
  const multipart = typeof FormData !== "undefined" && body instanceof FormData;
  let response: Response;
  try {
    response = await fetch(base + path, {
      method,
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(body !== undefined && !multipart
          ? { "Content-Type": "application/json" }
          : {}),
      },
      body: multipart
        ? body
        : body !== undefined
          ? JSON.stringify(body)
          : undefined,
    });
  } catch {
    throw new ApiError(
      0,
      "No se pudo conectar con el servidor. Comprueba que el backend esté encendido.",
    );
  }
  if (!response.ok) {
    const result = await response
      .json()
      .catch(() => ({ message: "No se pudo completar la solicitud." }));
    if (
      response.status === 401 &&
      !options.keepSessionOnUnauthorized &&
      path !== "/auth/login" &&
      token === sessionStorage.getItem(tokenKey)
    ) {
      sessionStorage.removeItem(tokenKey);
      window.dispatchEvent(new Event("session-expired"));
    }
    throw new ApiError(
      response.status,
      result.message || "Error del servidor",
      result.errors || [],
    );
  }
  if (response.status === 204) return undefined as T;
  return response.json();
}
export async function exportCsv(query = "") {
  return downloadAuthorized(
    "/reports/export" + query,
    "transporteops-viajes.csv",
  );
}
export async function exportExcel(query = "") {
  return downloadAuthorized(
    "/reports/excel" + query,
    "transporteops-viajes.xlsx",
  );
}
export async function authorizedBlob(path: string): Promise<Blob> {
  const token = sessionStorage.getItem(tokenKey);
  let response: Response;
  try {
    response = await fetch(base + path, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
  } catch {
    throw new ApiError(0, "No se pudo conectar con el servidor.");
  }
  if (!response.ok) {
    if (response.status === 401 && token && token === sessionStorage.getItem(tokenKey)) {
      sessionStorage.removeItem(tokenKey);
      window.dispatchEvent(new Event("session-expired"));
    }
    const detail = await response.json().catch(() => null);
    throw new ApiError(response.status, detail?.message || "No fue posible abrir la evidencia.");
  }
  return response.blob();
}

export async function downloadAuthorized(path: string, filename: string) {
  const token = sessionStorage.getItem(tokenKey);
  let response: Response;
  try {
    response = await fetch(base + path, {
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch {
    throw new ApiError(0, "No se pudo conectar con el servidor.");
  }
  if (!response.ok) {
    if (response.status === 401 && token && token === sessionStorage.getItem(tokenKey)) {
      sessionStorage.removeItem(tokenKey);
      window.dispatchEvent(new Event("session-expired"));
    }
    const detail = await response.json().catch(() => null);
    throw new ApiError(
      response.status,
      detail?.message || "No fue posible descargar el archivo.",
    );
  }
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename.replace(/[\\/:*?"<>|]/g, "_");
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
