# Backend listo para las siguientes plantillas de frontend

Contrato del backend preparado el 17 de noviembre de 2026; el frontend correspondiente quedó conectado el 18 de noviembre de 2026. [Ver pantallas integradas](integracion-stitch-20261118.md). Base local: `http://127.0.0.1:3001/api`. Todas las rutas requieren la sesión existente (`Authorization: Bearer …`); el frontend muestra acciones con `can(permiso)` obtenido de `GET /auth/me`.

| Plantilla que puedes pasar | Pantalla / acción | API y permiso |
| --- | --- | --- |
| **Centro de importación y conciliación** | Equivalencias de nombres de ruta de Excel | `GET/POST /import/aliases`, `PATCH /import/aliases/:id` · `importacion:ejecutar` |
| | Vista previa y revisión por lote | Existentes `POST /import/preview`, `POST /import/confirm`, `GET /import/history`, `GET /import/:id`; nuevo `GET /import/:id/quality` · `importacion:ejecutar` |
| **Agenda de flota y borrador de viaje** | Agenda visual por vehículo | `GET /availability/agenda?horizonDays=30` (1 a 90) · `disponibilidad:leer` |
| | Crear, editar y despachar borrador | `GET/POST /trips/drafts`, `PATCH /trips/drafts/:id`, `POST /trips/drafts/:id/cancel`, `POST /trips/drafts/:id/dispatch` · lectura `viajes:leer`, cambios `viajes:crear` |
| **Liquidación por viaje** | Referencias Colombia / Perú y requisitos de cierre | `GET/PUT /accounting/trips/:id/operation` · `contabilidad:leer` / `contabilidad:editar` |
| **Tarifas y requisitos de ruta** | Tarifario económico | `GET/POST /routes/tariffs`, `PATCH /routes/tariffs/:id` · `contabilidad:leer` / `contabilidad:editar` |
| | Opciones básicas de ruta y empresa para Contabilidad | `GET /routes/tariff-options` · `contabilidad:leer` |
| | Documentos obligatorios de ruta | `GET/PUT /routes/:id/requirements` · `rutas:leer` / `rutas:editar` |
| **Indicadores operativos** | Supervisión por ruta | `GET /reports/operations` · `dashboard:operativo` |
| | Gerencia, solo agregados | `GET /reports/operations-summary` · `dashboard:ejecutivo` |

## Datos que necesitan las pantallas

**Importación.** Crear equivalencia: `{ "source": "Nombre en Excel", "routeId": "uuid", "motivo": "..." }`. Editar permite `source`, `routeId`, `active` y exige `motivo`. Las equivalencias activas se aplican en las siguientes vistas previas; un mapeo explícito enviado en `options.routeMappings` tiene prioridad. `quality` devuelve `counts` (`total`, `eligible`, `invalid`, `duplicate`, `imported`, `pending`), causas en `issues`, rutas detectadas y, si se importaron cifras, sumas `financials.eligible` e `imported` por la moneda elegida. La vista previa no crea viajes. La confirmación requiere selección expresa de filas válidas. Esas sumas comparan filas del lote; no equivalen a conciliación bancaria ni sustituyen revisión humana.

**Agenda.** `vehicles[]` contiene `vehicleId`, `plate`, `companyId`, `tripId`, `stage`, `color`, `label`, `reason`, `estimatedAvailableAt`, `daysUntilEstimate`, `withinHorizon`, `confidence` (`CONFIRMED`, `ESTIMATED`, `UNKNOWN`) y `draftCount`. La fecha estimada es pronóstico: solo la confirmación final del viaje vuelve verde el semáforo. Un borrador no reserva vehículo ni conductor. El despacho valida todo de nuevo y entonces crea el viaje programado y la reserva.

**Borrador.** `POST/PATCH /trips/drafts` acepta `routeId`, `departureAt` ISO con zona, `cargo`, `client`, `vehicleId`, `driverId`, `trailerId` (opcional); se pueden dejar incompletos. `cancel` exige `{ "motivo": "..." }`. `dispatch` no lleva cuerpo y devuelve `{ draft, trip }`. Tras despachar o cancelar, el borrador queda como historial y no se puede editar ni despachar otra vez.

**Liquidación.** `GET /accounting/trips/:id/operation` devuelve `country`, `fields` y `readiness` (`policyActive`, `requiredDocuments`, `missingDocuments`, `canClose`). `PUT` admite referencias opcionales `planilla`, `cpi`, `carrierInvoice`, `cashReference`, `note` y exige `motivo`. Son identificadores de soporte, no importes. Flete, facturas, cobros, gastos y moneda continúan en el módulo de contabilidad existente. El formulario puede mostrar planilla/efectivo para Colombia y CPI/flete para Perú, pero las referencias siguen opcionales hasta que se acuerden reglas de negocio.

**Tarifas.** Alta: `{ "routeId": "uuid", "companyId": null, "currency": "USD", "amount": 1200, "effectiveFrom": "2026-11-17", "effectiveTo": null, "note": "..." }`. `companyId: null` significa tarifa general. Edición acepta los mismos campos parciales, `active` y `motivo`. No se permiten períodos activos superpuestos para la misma ruta, empresa y moneda. Las tarifas son referencias configurables: no cambian automáticamente el flete registrado en viajes, y no se convierten monedas. Solo Admin y Contador tienen permisos financieros por defecto.

**Requisitos.** `PUT /routes/:id/requirements`: `{ "requiredDocuments": [{ "entityType": "TRIP", "category": "Manifiesto" }], "active": true, "motivo": "..." }`; entidades posibles `TRIP`, `VEHICLE`, `DRIVER`. Una regla activa impide cerrar contabilidad si falta un documento vigente de esa categoría. Inicialmente ninguna ruta tiene reglas activas. La categoría y exigencia legal deben ser definidas por la operación antes de activarlas.

**Indicadores.** Ambas rutas dan `generatedAt`, `basis`, `totals` y `byRoute`: viajes, activos, concluidos con eventos, atrasados, sin actualización en 24 horas, ciclo planificado y promedio real. El promedio usa `CARGANDO`/`EN_RUTA` hasta un evento `DISPONIBLE`; si aún no hay ciclos confirmados, muestra `null`. Excluye históricos importados y cancelados. Gerencia recibe agregados sin identificadores de ruta, placas, personas ni descarga.

## Plantillas entregadas e integradas

1. Centro de importación: equivalencias, vista previa con incidencias y detalle de lote con sumas comparables.
2. Agenda: calendario o tabla de disponibilidad con confianza de la fecha y contador de borradores; formulario para borrador y botón de despacho.
3. Liquidación por viaje: referencias según país, documentos faltantes y estado de cierre.
4. Tarifario y requisitos de ruta: vigencias, moneda, empresa, activación y motivo de cambio.
5. Indicadores: una vista de supervisión y otra de gerencia con agregados, sin datos de flota en la segunda.

Permanecen como decisiones de negocio antes de automatizarlas: equivalencias concretas de los Excel reales, tarifas oficiales, documentos obligatorios por país y cálculo monetario de una liquidación. No se inventaron esos valores ni se importaron los archivos originales a la base habitual.
