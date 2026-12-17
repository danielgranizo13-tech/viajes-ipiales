# Alcance del backend actual

Se implementaron los diez puntos de acceso: matriz compartida, GERENCIA, guard por permiso, permisos en auth/me, endpoints separados, listados protegidos, inicio por permiso, agregados sin descarga para Gerencia, auditoría de login/403 con lastLoginAt y pruebas e2e de la matriz.

También existen APIs para permisos editables, importación Excel, documentos, edición de catálogos, cancelación/reasignación, empresas/arrastres, detalle contable, reportes filtrados Excel/CSV/PDF, contraseña/TOTP/sesiones persistentes y alertas.

[Contrato y reglas](api-contract.md) · [Pantallas pendientes](modulos-pendientes-frontend.md) · [Verificación](verificacion.md).

Recuperación manual, sin servicio de correo. Conciliación registra revisión manual y no ejecuta pagos. No hay GPS, aduanas, facturación electrónica ni notificaciones externas. Archivos privados en disco local y metadata PostgreSQL requieren respaldo conjunto.
