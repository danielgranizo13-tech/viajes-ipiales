/** Catálogo único consumido por la API y la interfaz. No contiene secretos. */
export const ROLES = ["ADMIN", "SUPERVISOR", "CONTADOR", "GERENCIA"] as const;
export type Role = (typeof ROLES)[number];
export const permisos = [
  "dashboard:operativo",
  "dashboard:financiero",
  "dashboard:ejecutivo",
  "viajes:leer",
  "viajes:crear",
  "viajes:eventos",
  "viajes:incidentes",
  "viajes:estimacion",
  "viajes:cancelar",
  "viajes:reasignar",
  "disponibilidad:leer",
  "vehiculos:leer",
  "vehiculos:crear",
  "vehiculos:editar",
  "flota:pareja",
  "conductores:leer",
  "conductores:crear",
  "conductores:editar",
  "rutas:leer",
  "rutas:crear",
  "rutas:editar",
  "empresas:leer",
  "empresas:crear",
  "empresas:editar",
  "arrastres:leer",
  "arrastres:crear",
  "arrastres:editar",
  "documentos:leer",
  "documentos:crear",
  "documentos:editar",
  "documentos:descargar",
  "alertas:leer",
  "importacion:ejecutar",
  "contabilidad:leer",
  "contabilidad:editar",
  "contabilidad:cerrar",
  "contabilidad:reabrir",
  "contabilidad:pagos",
  "contabilidad:facturas",
  "contabilidad:gastos",
  "contabilidad:conciliar",
  "reportes:leer",
  "reportes:exportar",
  "reportes:resumen",
  "informes_ruta:leer",
  "informes_ruta:editar",
  "informes_ruta:exportar",
  "usuarios:leer",
  "usuarios:crear",
  "usuarios:editar",
  "roles:leer",
  "roles:editar",
  "auditoria:leer",
] as const;
export type Permiso = (typeof permisos)[number];

export const permisosPorRol: Readonly<Record<Role, readonly Permiso[]>> =
  Object.freeze({
    ADMIN: Object.freeze([...permisos]),
    SUPERVISOR: Object.freeze<Permiso[]>([
      "dashboard:operativo",
      "viajes:leer",
      "viajes:crear",
      "viajes:eventos",
      "viajes:incidentes",
      "viajes:estimacion",
      "viajes:cancelar",
      "viajes:reasignar",
      "disponibilidad:leer",
      "vehiculos:leer",
      "flota:pareja",
      "conductores:leer",
      "rutas:leer",
      "empresas:leer",
      "arrastres:leer",
      "alertas:leer",
      "documentos:leer",
      "documentos:crear",
      "documentos:descargar",
    ]),
    CONTADOR: Object.freeze<Permiso[]>([
      "dashboard:financiero",
      "contabilidad:leer",
      "contabilidad:editar",
      "contabilidad:cerrar",
      "contabilidad:pagos",
      "contabilidad:facturas",
      "contabilidad:gastos",
      "contabilidad:conciliar",
      "reportes:leer",
      "reportes:exportar",
    ]),
    GERENCIA: Object.freeze<Permiso[]>([
      "dashboard:ejecutivo",
      "reportes:resumen",
    ]),
  });

/** Límites de privacidad que un administrador no puede ampliar por configuración. */
export const permisosPermitidosPorRol: Readonly<
  Record<Role, readonly Permiso[]>
> = Object.freeze({
  ADMIN: permisos,
  SUPERVISOR: Object.freeze(
    permisos.filter((p) =>
      /^(dashboard:operativo|viajes:|disponibilidad:|vehiculos:|flota:pareja|conductores:|rutas:|empresas:|arrastres:|documentos:|alertas:)/.test(
        p,
      ),
    ),
  ),
  CONTADOR: Object.freeze(
    permisos.filter((p) =>
      /^(dashboard:financiero|contabilidad:|reportes:)/.test(p),
    ),
  ),
  GERENCIA: permisosPorRol.GERENCIA,
});

export function can(
  granted: readonly string[] | null | undefined,
  permission: Permiso,
): boolean {
  return Boolean(granted?.includes(permission));
}

/** A terminal/imported trip must never reserve operational resources. */
export function isActiveStage(stage: string): boolean {
  return !["DISPONIBLE", "CANCELADO", "HISTORICO"].includes(stage);
}
