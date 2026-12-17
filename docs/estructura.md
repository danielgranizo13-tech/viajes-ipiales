# Organización del proyecto

Raíz: C:\Anderson\Ander\PRACTICAS\transporte. Tres workspaces: shared, backend y frontend.

```text
transporte/
  shared/
    permisos.ts          Matriz única, roles y límites de privacidad
  backend/
    prisma/
      schema.prisma
      migrations/        Evoluciones sin reset
      add-demo-gerencia.ts
    src/
      common/            Decorador/guard, permisos, validación, archivos
      config/
      database/          Repositorios PostgreSQL y JSON
      domain/            Modelo, seed y migración de estado
      modules/
        auth/            Sesiones, contraseña, recuperación y TOTP
        roles/           Permisos editables y auditoría
        usuarios/
        maestros/
          empresas/
          arrastres/
          vehiculos/
          conductores/
          rutas/
        viajes/          Alta, consulta, estimación, cancelar y reasignar
        eventos-viaje/
        incidentes/
        disponibilidad/
        contabilidad/    Resumen y ledger de facturas/cobros/gastos
        reportes/        Filtros, agregados, Excel, CSV y PDF
        auditoria/
        importacion/     Preview XLSX, mapeo, validación, confirmación
        documentos/      Archivos privados y vencimientos
        alertas/         Alertas calculadas al consultar
    test/                Dominio, migraciones, permisos, e2e y seguridad
    scripts/verify-source-workbooks.ts  Lectura sin guardar los Excel
    scripts/serve-browser-qa.ts         API aislada para pruebas de navegador
    data/                Datos privados; excluido del paquete de fuentes
  frontend/
    src/
      app/               Sesión, contexto, navegación, carga por permiso
      components/ui/
      lib/api/
      lib/auth/
      features/
        auth/
        inicio/
        disponibilidad/
        viajes/
        seguimiento/
        maestros/
        administracion/
        contabilidad/
        reportes/
        importacion/
        documentos/
        alertas/
      types/
      styles/
    e2e/                 Recorridos de navegador con datos temporales
    playwright.config.ts Escritorio y móvil, sin usar la base habitual
  design/stitch/         Export de referencia, no código ejecutable
  docs/                  Contratos, módulos pendientes y verificación
  scripts/               Arranque local, respaldo y empaquetado
```

Los servicios validan permisos y reglas de negocio. La auditoría y los cambios se persisten juntos. PostgreSQL utiliza transacciones y bloqueos de concurrencia; JSON es alternativa de desarrollo para un proceso. React recibe permisos por /auth/me y consulta endpoints separados, sin /bootstrap.

El nuevo export integra empresas/arrastres y edición en features/maestros, cancelación/reasignación en seguimiento, detalle contable en contabilidad, seguridad/recuperación en auth y lotes históricos en importacion. [Integración de las nuevas pantallas](integracion-stitch-system-ui.md) · [Ampliaciones pendientes](modulos-pendientes-frontend.md).

Fuera del ZIP: node_modules, compilaciones/dist, .local-postgres, datos, uploads, claves, respaldos y credenciales. El ZIP incluye shared, fuentes, migraciones, scripts y documentación. En otro equipo instalar dependencias y configurar una base; los datos no viajan con el código.
