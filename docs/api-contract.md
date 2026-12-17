# Contrato de integración · 17 de noviembre de 2026

Base: http://127.0.0.1:3001/api. Authorization: Bearer <token>, salvo salud, login y recuperación pública. JSON estricto; campos adicionales se rechazan. POST devuelve 201 salvo autenticación (200); GET/PUT/PATCH 200 y logout 204. Errores: 400 validación, 401 sesión, 403 permiso, 404 inexistente, 409 conflicto, 429 límite de intentos. El cuerpo incluye message y opcionalmente errors por campo.

Matriz única: shared/permisos.ts. DTO y esquemas en cada módulo especifican las validaciones completas. Fechas ISO con zona; presentación America/Guayaquil. Monedas USD/PEN/COP, sin conversión. [Módulos pendientes de frontend](modulos-pendientes-frontend.md).

## Sesión y seguridad

| Método/ruta | Entrada o resultado |
| --- | --- |
| GET /health | Estado público |
| POST /auth/login | {email,password} → {token,user} o {requiresTotp:true,challengeToken,expiresAt} |
| POST /auth/login/totp | {challengeToken,code} → {token,user} |
| GET /auth/me | Usuario con role, lastLoginAt y permisos:string[] |
| POST /auth/logout | Revoca sesión actual, 204 |
| GET /auth/security | Estado 2FA y sesiones propias |
| DELETE /auth/sessions/:id | Revoca sesión propia |
| POST /auth/password | {currentPassword,newPassword,code?}; código si 2FA activa; revoca sesiones |
| POST /auth/totp/setup | {password} → secreto/URI para enlazar autenticador; todavía no activa 2FA |
| POST /auth/totp/confirm | {code}; confirma y activa |
| DELETE /auth/totp/setup | Cancela configuración pendiente |
| POST /auth/totp/disable | {password,code} |
| POST /auth/recovery/request | {email}; respuesta genérica, sin envío de correo |
| POST /auth/recovery/reset | {token,newPassword}; un uso; conserva 2FA |
| POST /users/:id/recovery | usuarios:editar; {motivo} mínimo 10 caracteres; devuelve recoveryPath con token en el fragmento y expiresAt; formulario conectado en /recuperar |
| POST /users/:id/totp/reset | usuarios:editar; {currentPassword,code?,motivo}; verifica al administrador y revoca sesiones del destinatario |

Sesiones persistentes con expiración; tokens almacenados como hash. TOTP cifrado; llave local en APP_DATA_DIR/auth-encryption.key o AUTH_ENCRYPTION_KEY (32 bytes en base64). Respaldar llave, base y documentos. Nunca enviar secretos al frontend salvo el secreto temporal durante la vinculación de la cuenta propia.

## Acceso e inicio

| Método/ruta | Permiso y comportamiento |
| --- | --- |
| GET /dashboard | Sesión; devuelve sólo views.operativo/financiero/ejecutivo autorizados por dashboard:* y meta |
| GET /bootstrap | Retirado: 410 |
| GET /roles | roles:leer |
| GET /roles/:id/permisos | roles:leer; id ADMIN/SUPERVISOR/CONTADOR/GERENCIA |
| PUT /roles/:id/permisos | roles:editar; {permisos:string[],motivo}; límites de privacidad y auditoría |
| GET/POST /users | usuarios:leer / usuarios:crear; alta {name,email,password,role} |
| PATCH /users/:id | usuarios:editar; {name?,role?,active?}; preserva un administrador activo |
| GET /audit | auditoria:leer; incluye login exitoso/fallido y accesos 403 |

El contador no recibe flota, teléfonos ni bitácora operativa. Gerencia sólo ve agregados y no descarga. Los permisos vigentes se recalculan por petición; el frontend consulta /auth/me y usa can(...).

## Operaciones y catálogos

| Método/ruta | Permiso | Contrato |
| --- | --- | --- |
| GET /trips | viajes:leer | Operación sin ficha contable |
| POST /trips | viajes:crear | {vehicleId,driverId,routeId,trailerId?,departureAt,cargo,client}; empresa derivada del vehículo |
| POST /trips/:id/events | viajes:eventos | {stage,note}; etapa consecutiva; DISPONIBLE exige registrar explícitamente regreso y descanso |
| POST /trips/:id/incident | viajes:incidentes | {note,blocked} |
| PATCH /trips/:id/estimate | viajes:estimacion | {estimatedAvailableAt,note} |
| POST /trips/:id/cancel | viajes:cancelar | {reason}; motivo de al menos 5 caracteres; sólo PROGRAMADO sin bloqueo, pago, cierre o movimientos detallados |
| POST /trips/:id/reassign | viajes:reasignar | {vehicleId?,driverId?,trailerId?,reason}; PROGRAMADO, recursos disponibles; trailerId:null retira el arrastre |
| GET /availability | disponibilidad:leer | Semáforo calculado por servidor |
| GET/POST /vehicles | vehiculos:leer / crear | Alta {plate,companyId?,company?,capacity} |
| PATCH /vehicles/:id | vehiculos:editar | {plate?,companyId?,company?,capacity?,active?} |
| GET/POST /drivers | conductores:leer / crear | Alta {name,phone,companyId?,company?} |
| PATCH /drivers/:id | conductores:editar | Datos parciales y active? |
| GET/POST /routes | rutas:leer / crear | {name,origin,destination,country,cycleDays,yellowHours} |
| PATCH /routes/:id | rutas:editar | Datos parciales y active? |
| GET/POST /companies | empresas:leer / crear | {name,ruc?,active?} |
| PATCH /companies/:id | empresas:editar | Datos parciales / baja lógica |
| GET/POST /trailers | arrastres:leer / crear | {plate,companyId,capacity,active?} |
| PATCH /trailers/:id | arrastres:editar | Datos parciales / baja lógica |

No se editan recursos ocupados ni se duplica ocupación de vehículo, conductor o arrastre. Empresa vinculada al viaje preserva histórico. Bajas por active:false, sin borrar historial. Cancelados/históricos no reservan recursos.

Vehículos y conductores requieren companyId o company. Crear una empresa nueva mediante texto exige además empresas:crear. Reasignar requiere un cambio real y rechaza viajes bloqueados, pagados/cerrados o previamente iniciados, aunque vuelvan a mostrar PROGRAMADO.

PROGRAMADO → CARGANDO → EN_RUTA → DESCARGANDO → RETORNANDO → DESCANSO → DISPONIBLE. CANCELADO e HISTORICO son terminales. Nueve días transcurridos nunca liberan por sí solos el vehículo.

## Importación

Todas las rutas exigen importacion:ejecutar (ADMIN por defecto).

- POST /import/preview: multipart file XLSX hasta 8 MB y options como texto JSON. No crea viajes. Devuelve batchId, hojas, encabezados, mapping, rutas de origen, filas y resumen.
- Opciones: {sheet?,headerRow?,mapping?,routeMappings:{},currency:'USD'|'PEN'|'COP',includeFinancials:false}. mapping asigna columnas desde 1 a date,driver,plate,trailer,company,route,cargo,client,reference,freight,cost,fuel,advance,invoice. Requeridos: date,driver,plate,company,route. routeMappings relaciona texto exacto del Excel con ID de ruta.
- POST /import/confirm: {batchId,selectedRows:number[],motivo,acknowledgeHistorical:true,acknowledgeNewResources:true}. Sólo filas válidas seleccionadas, transacción atómica, duplicados e idempotencia. Vista previa vence a las 24 horas.
- GET /import/history; GET /import/:id. El detalle incluye options (mapeo/moneda), rows (origen/validación), summary y records: [{rowNumber,tripId,code}]. Sólo records identifica filas realmente confirmadas; una fila válida puede no haberse seleccionado. La pantalla /importacion/:id consulta el lote y sus viajes; una vista previa antigua se vuelve a validar antes de confirmar.

Crea viajes HISTORICO, sin afirmar regreso ni disponibilidad. Nuevos vehículos/conductores/arrastres quedan inactivos hasta completar datos. Conserva columnas de origen; no ejecuta fórmulas y advierte uso de resultados guardados. Contabilidad desactivada por defecto: mapear y verificar importes/moneda antes de habilitarla. Los archivos reales no se confirmaron en la base durante la entrega.

## Documentos y alertas

| Método/ruta | Permiso | Contrato |
| --- | --- | --- |
| GET /documents | documentos:leer | entityType?,entityId?,active=true/false/all,expiringDays? |
| POST /documents | documentos:crear | Multipart file,entityType VEHICLE/DRIVER/TRIP/COMPANY,entityId,category,expiresAt? |
| PATCH /documents/:id | documentos:editar | {category?,expiresAt?,active?,motivo}; null elimina vencimiento |
| GET /documents/:id/download | documentos:descargar | PDF/PNG/JPG privado, hasta 8 MB |
| GET /alerts | alertas:leer | {generatedAt,total,thresholds,alerts} |

Archivos en APP_DATA_DIR/uploads con nombre aleatorio e integridad SHA-256; sin URL pública. Alertas de bloqueo, atraso, operación sin actualizar 24 h, documentos vencidos o por vencer en 30 días. No envía notificaciones externas.

## Contabilidad

| Método/ruta | Permiso | Contrato |
| --- | --- | --- |
| GET /accounting/trips | contabilidad:leer | Fichas sin IDs de flota, teléfono ni eventos |
| PATCH /trips/:id/accounting | contabilidad:editar; también cerrar si cierra | {freight?,cost?,fuel?,advance?,invoice?,paid?,closed?,currency?} |
| POST /trips/:id/reopen-accounting | contabilidad:reabrir | {note} |
| GET /accounting/trips/:id/ledger | contabilidad:leer | Facturas, cobros, gastos, totales, detailed |
| POST /accounting/trips/:id/ledger/initialize | facturas,pagos,gastos | {acknowledgeSummary:true,motivo,recordedAt}; conserva saldos previos |
| POST /accounting/trips/:id/invoices | contabilidad:facturas | {number,currency,total,issuedAt,dueAt?,note?} |
| POST /accounting/trips/:id/payments | contabilidad:pagos | {invoiceId,currency,amount,paidAt,reference,note?} |
| POST /accounting/trips/:id/expenses | contabilidad:gastos | {category,currency,amount,incurredAt,reference,note?} |
| PATCH /accounting/trips/:id/payments/:paymentId/reconcile | contabilidad:conciliar | {reconciled,motivo} |
| POST /accounting/trips/:id/invoices/:invoiceId/void | contabilidad:facturas | {motivo}; sin cobros asociados |

Gastos: TRANSPORTE,COMBUSTIBLE,PEAJE,DESCARGA,ESTADIA,OTRO. Importes positivos, dos decimales y misma moneda del viaje. No sobrepaga facturas; referencias únicas por viaje. Cierre bloquea movimientos; reapertura autorizada con motivo.

Margen = flete − costo − combustible; anticipo no se descuenta de nuevo. Los cobros parciales reducen pendiente. Con detalle existente, resumen sólo admite anticipo/cierre. Iniciar detalle sobre saldos previos exige conversión explícita y factura/flete coherentes: recordedAt es consolidación, no fecha original del comprobante. Cobros consolidados quedan sin conciliar. No ejecuta transferencias ni factura electrónicamente.

## Reportes

GET /reports (reportes:leer) devuelve records,summary,filters,options; GET /reports/summary (reportes:resumen) sólo agregados JSON; GET /reports/excel descarga XLSX con columnas, fechas e importes tipados; GET /reports/export conserva CSV y GET /reports/pdf genera PDF. Las tres descargas requieren reportes:exportar y respetan los filtros enviados.

Filtros comunes: from/to YYYY-MM-DD inclusivos en Ecuador, route y company por nombre, currency, status=todos/abiertos/cerrados/por-cobrar. Totales por moneda, nunca mezcla monedas; cancelados excluidos de importes. Gerencia sin exportar, teléfonos, conductores, placas ni identificadores individuales.
