# TransporteOps · Gestión de transporte

Aplicación local para Ipiales y Perú: React/Vite/TypeScript basado en el export de Stitch; API NestJS, Prisma y PostgreSQL. Matriz única de permisos en shared/permisos.ts.

[Organización de carpetas](docs/estructura.md) · [Informe Ipiales y Perú](docs/informe-ipiales-peru.md) · [Contrato API](docs/api-contract.md) · [Integración Stitch del 18 de noviembre](docs/integracion-stitch-20261118.md) · [Integración anterior](docs/integracion-stitch-system-ui.md) · [Pendientes](docs/modulos-pendientes-frontend.md) · [Verificaciones](docs/verificacion.md)

## Arranque en este equipo

Node.js 24 y PostgreSQL 18. Desde C:\Anderson\Ander\PRACTICAS\transporte:

```powershell
npm install
powershell -NoProfile -File .\scripts\Start-Backend.ps1
```

En otra terminal:

```powershell
powershell -NoProfile -File .\scripts\Start-Frontend.ps1
```

Abrir http://127.0.0.1:5173. API http://127.0.0.1:3001/api; salud /health. El script inicia PostgreSQL aislado en 127.0.0.1:55432, aplica migraciones y compila shared/backend. Conserva datos y no modifica el servicio PostgreSQL del equipo. Las terminales deben seguir abiertas; Ctrl+C detiene cada aplicación. Los documentos y la clave de 2FA se guardan en backend/data.

Para recarga del backend: -Watch. Para desarrollo con archivo JSON en un proceso: -Storage Json. Son almacenes separados; cambiar de modo no traslada los datos.

## Cuentas demo

| Rol | Correo | Contraseña demo |
| --- | --- | --- |
| Administrador | admin@ruta.local | RutaDemo2026! |
| Supervisor | supervisor@ruta.local | RutaDemo2026! |
| Contador | contador@ruta.local | RutaDemo2026! |
| Gerencia | gerencia@ruta.local | RutaDemo2026! |

Los datos iniciales son sintéticos. SEED_DEMO=true crea las cuentas al inicializar un almacén vacío. La cuenta GERENCIA de esta base existente se añadió con un script idempotente. Para instalación real, SEED_DEMO=false y BOOTSTRAP_ADMIN_EMAIL/PASSWORD/NAME antes del primer arranque.

## Accesos

- ADMIN: administración, operación y finanzas según permisos configurados.
- SUPERVISOR: operación, disponibilidad, documentos y alertas; sin importes contables.
- CONTADOR: contabilidad y reportes; no recibe flota, teléfonos ni bitácora operativa.
- GERENCIA: indicadores agregados; sin exportaciones ni datos personales de flota.
- Informe Ipiales y Perú: acceso inicial exclusivo de ADMIN porque reúne datos de flota y dinero en la misma ficha.

GET /auth/me devuelve permisos vigentes. El backend aplica @Permiso y validación en servicios; React usa can(...). /bootstrap fue retirado (410): cada módulo consulta su endpoint autorizado. Configuración de roles con motivo y auditoría, dentro de límites de privacidad.

## Funciones implementadas

Viajes, etapas secuenciales, incidentes y semáforo; catálogos relacionales con empresas/arrastres; cancelación/reasignación de viajes programados; importación XLSX con vista previa y confirmación; archivos privados y vencimientos; alertas; resumen y detalle contable con monedas, facturas, cobros, gastos y conciliación; reportes filtrados JSON/Excel/CSV/PDF; sesiones persistentes, contraseña y TOTP opcional; auditoría de cambios y accesos.

El segundo export, **stitch_transporteops_system_ui.zip**, ya se integró: empresas y arrastres, edición/activación de catálogos, cancelación/reasignación de viajes programados, detalle contable, cambio manual de moneda, seguridad de cuenta e historial detallado de Excel. Se adaptaron las pantallas de escritorio y móvil al backend existente y a los permisos del usuario. [Pantallas, rutas y límites](docs/integracion-stitch-system-ui.md).

El export **stitch_transporteops_system_ui (1).zip** aporta importación y equivalencias, agenda con borradores, liquidación por viaje, tarifas y requisitos e indicadores operativos y gerenciales. Estas cinco áreas también están conectadas en React. [Pantallas, permisos y límites](docs/integracion-stitch-20261118.md).

Las filas de Ipiales.xlsx y Perú.xlsx están disponibles en el informe por destino. Se cargan como fichas históricas de consulta y edición. La creación de viajes operativos desde archivos sigue el flujo de importación con vista previa y confirmación.

## Comandos

```powershell
npm run build        # shared, backend y frontend
npm test             # pruebas backend y frontend
npm run test:browser -w frontend # recorridos con Edge headless y almacén temporal
npm audit            # dependencias
npm run dev          # backend con recarga
npm run dev:web      # React con recarga
npm run db:generate  # cliente Prisma
npm run db:migrate   # migraciones, DATABASE_URL configurada
node scripts/verify-api.mjs # sólo almacén demo; registra un viaje de prueba
powershell -NoProfile -File .\scripts\Package-Source.ps1
```

Configuración en backend/.env.example; credenciales locales en .env.postgres.local, excluidas de fuentes. Las sesiones sobreviven reinicios y expiran según SESSION_TTL_HOURS; se revocan por logout, cambio de contraseña o gestión de cuenta. TOTP usa AUTH_ENCRYPTION_KEY o backend/data/auth-encryption.key generado localmente: respaldar la clave, uploads y base juntos.

## Organización y límites

shared/ contiene permisos; backend/ dominio, módulos, persistencia y pruebas; frontend/ pantallas por negocio; design/stitch/ export original; docs/ contratos y verificaciones; scripts/ arranque, respaldo y empaquetado.

Aplicación local, sin publicación en internet. No conecta bancos, GPS, aduanas, facturación electrónica ni notificaciones externas. Recuperación de cuenta manual por administrador, sin envío de correo. No hay conversión de moneda ni agenda de múltiples reservas futuras. Docker Compose está validado; construcción de imagen pendiente de un daemon Docker disponible.

[PostgreSQL y Docker](docs/postgresql.md) · [Reglas del semáforo](docs/reglas-semaforo.md)
