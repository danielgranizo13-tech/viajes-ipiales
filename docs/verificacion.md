# Verificación · 17 de noviembre de 2026

## Resultado ejecutado

| Comprobación | Resultado |
| --- | --- |
| npm run build | shared + NestJS/TypeScript + React/Vite correctos |
| npm test -w backend / npm test -w frontend | 65 pruebas backend y 68 frontend aprobadas; cero fallos. Una prueba PostgreSQL opt-in se omite en esta ejecución. |
| PostgreSQL opt-in | Aprobada por separado en transporte_validation_20261117094808; la suite normal la omite para proteger bases |
| Matriz HTTP | 54 rutas protegidas × 4 roles; también escrituras válidas y endpoints propios de seguridad |
| Migraciones | Cuatro aplicadas en transporte; sin pendientes y sin reset |
| Prisma validate/generate | Correctos |
| verify-api.mjs | 35 comprobaciones en almacén JSON temporal; sin agregar viajes a transporte |
| npm audit | Cero vulnerabilidades reportadas en esta ejecución |
| Docker Compose | Configuración válida; imagen no construida porque Docker no estaba disponible |

Se verificaron proyecciones sin datos de flota para contador, agregados sin descarga para Gerencia, cambios dinámicos de permisos, auditoría, sesiones que sobreviven reinicio, expiración/revocación, contraseñas, recuperación de un uso, cifrado TOTP y códigos no reutilizables.

Importación: confirmación atómica/idempotente, validación de XLSX, duplicados, recursos nuevos inactivos e históricos sin ocupación. Documentos: permisos, integridad, vencimientos y baja lógica. Contabilidad: parcialidades, sobrepago, monedas, cierre, conversión explícita de saldos y conciliación. Catálogos/viajes: bloqueo en uso, arrastres, cancelación/reasignación auditada y preservación de histórico.

## Base existente y respaldo

Antes y después de las migraciones se compararon huellas de los campos originales y conteos: 12 viajes, 12 fichas contables, 56 eventos, 13 vehículos, 13 conductores, 4 rutas, 3 usuarios y 29 auditorías, conservados sin cambios. Luego se añadió únicamente Gerencia demo de forma idempotente: 4 usuarios y 30 auditorías. Los logins posteriores de verificación añaden auditoría y lastLoginAt.

Respaldo previo validado:
.local-postgres/backups/transporte_20261117_100828_122.dump

El arranque posterior creó además:
.local-postgres/backups/transporte_20261117_101926_563.dump

El arranque de la entrega del segundo ZIP creó otro respaldo: .local-postgres/backups/transporte_20261117_113718_647.dump. Las cuatro migraciones ya estaban aplicadas; no hubo migraciones pendientes ni reinicialización.

El respaldo automático de arranque cubre PostgreSQL. Los documentos y la clave TOTP de backend/data deben respaldarse aparte y conservarse con la base correspondiente. No se borró ni reinicializó la base original.

## Verificación en navegador

La integración del segundo ZIP aprobó ocho recorridos en frontend/e2e/smoke.spec.ts y dos regresiones posteriores de saldos anteriores: Edge headless, API en 3105 y frontend en 5181, con almacén JSON temporal. No utiliza PostgreSQL ni las cuentas de la instalación habitual. Verifica catálogos, viajes, detalle contable, importación sintética y consulta de seguridad, en escritorio de 1440 px y móvil de 390 px. Hay doce capturas system-ui-* en docs/capturas/.

La revisión detectó una etiqueta accesible de la tabla de viajes que, al no tener un contenedor de posición, ampliaba indebidamente la página móvil y descentraba los formularios. Se corrigió el contenedor de tabla y se añadió una regresión que espera la tabla cargada, abre Nuevo viaje por botón y acceso directo, comprueba el ancho de 390 px y realiza la operación con clics normales. El fondo queda inmóvil durante los diálogos y recupera su comportamiento al cerrarlos.

La revisión posterior de Contabilidad confirmó que el administrador tiene los permisos financieros completos y que los viajes existentes conservan resúmenes anteriores sin movimientos detallados. Las acciones autorizadas ahora permanecen visibles y explican su bloqueo; el enlace al detalle se destaca al inicio del viaje seleccionado. Las pruebas cubren ADMIN/CONTADOR, saldos anteriores, viaje vacío, cierre y cobros condicionados a una factura con saldo. No se inicializaron saldos de la base habitual para verificarlo.

La regresión de navegador confirmó en ambos tamaños la secuencia lista → acceso destacado → tres botones visibles con explicación → incorporación explícita de saldos → acciones habilitadas → formulario Registrar factura. La API temporal conservó flete 1500, costo 200, combustible 100 y anticipo 75, con una factura inicial y sin duplicar cobros. Las capturas contabilidad-saldos muestran el estado previo a la confirmación.

La aplicación habitual se inició con sus scripts y respondió correctamente en http://127.0.0.1:5173 y /api/health, con storage=postgresql. No se importaron archivos reales ni se modificaron contraseñas o 2FA de sus cuentas.

Comprobación de la entrega anterior, conservada como referencia:

Sobre http://127.0.0.1:5173 contra PostgreSQL:

- Login GERENCIA y panel agregado; intento de abrir disponibilidad muestra Acceso restringido.
- Login CONTADOR, navegación financiera y disponibilidad restringida.
- Reporte Ipiales aplicado: 6 registros, selección descargada en PDF; PDF renderizado y revisado, una página legible con los mismos seis viajes.
- ADMIN: pantallas de importación, documentos y alertas conectadas; historial de importaciones vacío, documentos vacíos y alertas operativas calculadas.
- Importación en ancho móvil de 390 px, sin desbordamiento horizontal; menú adaptable. Tamaño temporal restablecido al finalizar.

Capturas en docs/capturas/inicio-gerencia.jpg, importacion-movil.jpg y reporte-ipiales.png. Los datos mostrados son demostrativos. Se reinició únicamente Vite de este proyecto para descartar caché de módulos de una edición anterior.

## Lectura de los Excel originales

El 25 de noviembre se añadió **Informe Ipiales y Perú** tomando las cabeceras originales como modelo, sin importar filas. La prueba automatizada comprueba ficha específica por ruta, cálculo de CxC - TCI, preservación de ceros iniciales, hoja combinada filtrable, hojas individuales y acceso denegado al contador. `npm test` terminó con 67 pruebas backend y 72 frontend aprobadas (dos pruebas PostgreSQL de base descartable omitidas). La API local respondió 200 para ADMIN en lista y XLSX y 403 para CONTADOR. [Detalle del informe](informe-ipiales-peru.md).

Se corrigió una pantalla blanca en Vite: el submódulo compartido `route-report` se precompila para el navegador. Se reinició Vite y se comprobó visualmente el inicio de sesión, los campos de Ipiales y los campos específicos de Perú en `/reportes/rutas`; la compilación de producción también pasó.

Se ejecutó backend/scripts/verify-source-workbooks.ts sin conexión a la base, sin guardar lotes y sin modificar los archivos.

| Archivo | Detección y revisión necesaria |
| --- | --- |
| Ipiales.xlsx | Hoja IPIALES, encabezado fila3. 661 filas con ruta UIO-IPI necesitan relacionarse explícitamente con una ruta del sistema. Otras182 filas se marcaron por fechas/campos incompletos. Se detectaron faltantes de empresa y posibles duplicados; revisar la selección, no importar en bloque. |
| Perú.xlsx | Hoja Hoja1, encabezado fila1; 532 filas revisadas. 447 pasan con los catálogos demo actuales; 71 de TRUJILLO y14 de CALLAO requieren crear/relacionar rutas. |

Se corrigió una fecha corrupta de Excel que interrumpía el archivo completo: ahora se rechaza esa fila y se siguen revisando las demás. Regresión automatizada para fecha corrupta y calendario1904. La validez depende del mapeo y catálogos seleccionados; no implica confirmación del negocio ni de los importes.

No se confirmaron viajes de los Excel reales. La contabilidad de importación permanece desactivada por defecto.

## Límites comprobados

Las nuevas pantallas del segundo ZIP quedaron conectadas; el detalle está en integracion-stitch-system-ui.md. Las ampliaciones restantes están en modulos-pendientes-frontend.md: correo automático, bancos, conversión de moneda, GPS, aduanas, facturación electrónica y publicación. Cancelación/reasignación sólo antes de iniciar; la corrección manual de moneda no convierte cifras. Vite genera correctamente la aplicación y avisa que el bloque principal supera 500 kB; se puede dividir por pantallas antes de una publicación pública.
