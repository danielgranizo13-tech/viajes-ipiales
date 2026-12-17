# Integración de las pantallas adicionales de Stitch

Actualizado: 17 de noviembre de 2026.

Las pantallas adicionales se integraron en la aplicación React existente, utilizando sus servicios locales. La referencia visual está en `design/stitch/system-ui-20261117/stitch_transporteops_system_ui/`; incluye versiones de escritorio y móvil para seis grupos funcionales, además de una vista general de operaciones. Las cifras, usuarios, vehículos y documentos dibujados en las maquetas no se incorporaron como registros del sistema.

## Pantallas y acceso

| Grupo de la entrega | Ruta de la aplicación | Funciones conectadas |
| --- | --- | --- |
| Edición y activación de maestros | `/maestros` | Consulta, búsqueda, creación, edición y activación/desactivación de vehículos, conductores y rutas. |
| Empresas y arrastres | `/maestros`, pestañas Empresas y Arrastres | Registro de empresas, identificación fiscal opcional, recursos asociados por ID y arrastres con capacidad y estado. |
| Cancelación y reasignación de viajes | `/seguimiento/:id` | Cambio de vehículo, conductor o arrastre y cancelación de un despacho programado, con motivo y confirmación. |
| Contabilidad detallada | `/contabilidad/:id` | Facturas, cobros parciales, gastos, conciliación, anulación de facturas, conservación inicial del resumen, cierre y reapertura. |
| Detalle de importaciones y moneda | `/importacion/:id` y `/contabilidad` | Consulta de lote, columnas originales, filas guardadas y enlaces a sus viajes; corrección manual de la moneda del resumen contable. |
| Seguridad de la cuenta | `/seguridad`, `/recuperar` y acciones de usuario en `/administracion` | Contraseña, autenticador TOTP, sesiones, recuperación local y restablecimiento administrativo del autenticador. |

La navegación y las acciones utilizan los permisos devueltos por `/auth/me`. Las rutas protegidas muestran una pantalla de acceso restringido cuando falta el permiso. Los controles del servidor vuelven a validar cada operación.

Por defecto, el supervisor accede a operaciones y consulta de maestros, el contador a contabilidad y reportes financieros, y gerencia a indicadores agregados. El administrador dispone del conjunto completo. La configuración puede restringir estos permisos dentro de los límites de cada rol definidos en `shared/permisos.ts`; no basta con ocultar un botón para proteger una acción.

El proveedor de la aplicación solicita únicamente los conjuntos de datos permitidos. El contador no recibe los catálogos operativos ni los viajes con asignaciones; su información proviene de la proyección de `/accounting/trips`. Gerencia recibe agregados sin las listas de conductores, teléfonos o asignaciones.

## Maestros, empresas y arrastres

Los servicios utilizados son `/vehicles`, `/drivers`, `/routes`, `/companies` y `/trailers`: `GET` consulta, `POST` crea y `PATCH /:id` actualiza. Cada catálogo tiene permisos independientes de lectura, creación y edición.

La edición envía únicamente los campos modificados. Activar o desactivar solicita confirmación; la desactivación conserva los registros y su historial. La interfaz identifica recursos en viajes activos o reservados, y el servidor rechaza modificaciones incompatibles con esos viajes.

Un conductor importado debe tener un teléfono válido antes de activarse. Los vehículos y arrastres necesitan capacidad positiva para operar; la empresa asociada debe estar activa. Las rutas conservan ciclo previsto y ventana amarilla, validando que esta ventana no supere la duración del ciclo.

## Gestión de un despacho

- `POST /trips/:id/cancel`: recibe `{ reason }` y conserva el viaje cancelado y su bitácora.
- `POST /trips/:id/reassign`: recibe los identificadores modificados y `{ reason }`; `trailerId: null` retira el arrastre.

Estas acciones se ofrecen en viajes programados que no han iniciado y que cumplen las condiciones de bloqueo. Se excluyen los recursos ocupados por otros viajes activos. El servidor verifica nuevamente disponibilidad, actividad de los recursos, empresa, capacidad, teléfono y situación contable al confirmar. Los conflictos se presentan en el formulario sin afirmar que el cambio se guardó.

Un viaje histórico, cancelado o finalizado no puede avanzar mediante estos controles. La cancelación no tiene una acción de deshacer en la interfaz.

## Detalle contable

La entrada es `GET /accounting/trips/:id/ledger`. Devuelve el resumen contable, moneda, facturas, cobros, gastos y sus totales. Los anticipos no se vuelven a sumar como un gasto adicional. El margen corresponde a flete menos otros costos menos combustible.

En Contabilidad, selecciona un viaje y utiliza el acceso destacado **Ver facturas, cobros y gastos**. El detalle muestra **Agregar factura**, **Registrar cobro** y **Registrar gasto** según los permisos de la cuenta. **Registrar factura** es el botón que guarda el formulario abierto mediante Agregar factura.

Los botones autorizados permanecen visibles aunque el viaje necesite conservar primero sus saldos anteriores o reabrir la contabilidad. Se explica el requisito y se bloquea el envío hasta cumplirlo. La incorporación de saldos solicita motivo, fecha y confirmación explícita; no se modifica automáticamente la contabilidad. Para registrar un cobro debe existir una factura vigente con saldo pendiente.

| Operación | Endpoint | Datos principales |
| --- | --- | --- |
| Conservar resumen anterior | `POST /accounting/trips/:id/ledger/initialize` | `acknowledgeSummary: true`, `motivo`, `recordedAt`. |
| Registrar factura | `POST /accounting/trips/:id/invoices` | Número, moneda del viaje, total, emisión, vencimiento opcional y nota. |
| Registrar cobro parcial | `POST /accounting/trips/:id/payments` | Factura vigente, moneda, importe, fecha, referencia y nota. |
| Registrar gasto | `POST /accounting/trips/:id/expenses` | Categoría, moneda, importe, fecha, referencia y nota. |
| Corregir factura, cobro o gasto | `PATCH /accounting/trips/:id/invoices/:invoiceId`, `/payments/:paymentId` o `/expenses/:expenseId` | Todos los campos del comprobante, sin motivo. Se recalculan los totales. |
| Eliminar cobro o gasto | `DELETE /accounting/trips/:id/payments/:paymentId` o `/expenses/:expenseId` | Sin cuerpo ni motivo. El registro se elimina y deja de sumar. |
| Conciliar o revertir conciliación | `PATCH /accounting/trips/:id/payments/:paymentId/reconcile` | `reconciled` y `motivo`. |
| Eliminar factura | `DELETE /accounting/trips/:id/invoices/:invoiceId` | Sin cuerpo ni motivo; requiere eliminar primero sus cobros. |
| Cerrar contabilidad | `PATCH /trips/:id/accounting` | Solo `{ closed: true }` desde el detalle. |
| Reabrir contabilidad | `POST /trips/:id/reopen-accounting` | `{ note }`, con permiso específico. |

Si existen saldos manuales anteriores, no se inicia el detalle automáticamente. La persona revisa el resumen y confirma su conservación. La fecha de consolidación se presenta como fecha de registro, no como fecha original de los comprobantes. Una factura y un flete incoherentes deben corregirse en el resumen antes de consolidar.

El formulario de cobro muestra el saldo de la factura seleccionada y evita excederlo. La conciliación registra una revisión interna; no consulta bancos. El cierre bloquea modificaciones. El contrato actual permite cerrar aunque existan cobros pendientes o sin conciliar: la pantalla muestra esos pendientes y pide confirmación, sin registrarlos como pagados.

Las acciones **Editar** y **Eliminar** aparecen en cada fila vigente según el permiso de facturas, pagos o gastos. Para corregir una factura con cobros, su nuevo importe debe cubrir los cobros vigentes. Para eliminarla, primero se eliminan sus cobros. Un cobro conciliado exige revertir la conciliación antes de editarlo o eliminarlo. La edición y eliminación no piden motivo ni crean un movimiento histórico; el registro se elimina físicamente de la base. Las auditorías antiguas y los respaldos anteriores a este cambio permanecen. No se alteran registros cerrados; una cuenta con permiso de reapertura puede reabrirlos antes de corregir.

Cuando hay movimientos detallados, el resumen manual permite ajustar el anticipo o cerrar, sin enviar campos que el servidor bloquea. La moneda permanece fija en ese detalle.
El campo **Costo de transporte** del formulario de liquidación es de consulta cuando hay movimientos detallados: suma los gastos cuya categoría no es Combustible. El formulario enlaza directamente con **Gastos operativos** para agregar un gasto de transporte o corregir la categoría e importe de uno existente. Combustible se suma por separado.

## Importaciones y corrección de moneda

El detalle del lote utiliza `GET /import/:id`, protegido por `importacion:ejecutar`. Distingue filas válidas de las efectivamente guardadas, conserva los valores de origen y muestra el mapeo aplicado. Los enlaces a seguimiento y contabilidad aparecen según los permisos correspondientes. Consultar un lote no confirma una importación ni modifica sus filas.

La pantalla `/importacion` conserva el flujo de validación previa con archivo y opciones, selección de filas y confirmación. Los viajes guardados son históricos y no confirman regreso, descanso ni disponibilidad. Los vehículos, conductores y arrastres nuevos requieren completar sus datos y activarlos antes de asignarlos.

En `/contabilidad`, «Cambiar moneda» comprueba primero el estado actual mediante el ledger. El cambio se permite únicamente con contabilidad abierta y sin movimientos detallados. Exige elegir USD, PEN o COP y confirmar que las cifras se conservarán. La solicitud es `PATCH /trips/:id/accounting` con `{ currency }`; **no convierte importes ni aplica un tipo de cambio**. El servidor también rechaza el cambio si el estado se modifica mientras el formulario está abierto.

## Seguridad y recuperación

`/seguridad` utiliza `/auth/security` para consultar TOTP y sesiones propias. El cambio de contraseña envía contraseña actual y nueva, con código del autenticador cuando corresponde. La configuración TOTP requiere contraseña; el QR se genera localmente, sin enviar la clave a un servicio externo. Confirmar o desactivar TOTP y cambiar contraseña revoca las sesiones y solicita nueva autenticación.

La revocación individual utiliza `DELETE /auth/sessions/:id`. La opción de cerrar las otras sesiones actúa sobre las sesiones mostradas y comunica posibles fallos parciales.

La recuperación sigue un proceso local:

1. La persona registra la solicitud en `/recuperar` y contacta al administrador.
2. En `/administracion`, una cuenta con permiso `usuarios:editar` verifica la identidad y genera un enlace de un solo uso con motivo registrado.
3. El enlace se entrega manualmente; no se envían correos desde el sistema.
4. El destinatario introduce una contraseña nueva. El token se toma del fragmento de la URL y se retira de la barra de dirección.

Si también se perdió el autenticador, la intervención administrativa exige motivo, confirmación de identidad, contraseña del administrador y su código TOTP cuando corresponda. Recuperar la contraseña por sí solo no desactiva TOTP.

## Elementos de la maqueta sin servicio conectado

No se presentan como funciones operativas las tasas oficiales ni la sincronización con DIAN, SUNAT o BCRP, la conversión de divisas, la emisión de facturas electrónicas, las transferencias bancarias, las validaciones fiscales externas ni las ubicaciones GPS de las maquetas.

El detalle contable no tiene exportación individual PDF/XLS ni impresión de voucher. Los reportes generales permiten Excel y PDF desde la interfaz; el endpoint CSV continúa disponible. Los comprobantes de los movimientos se identifican mediante referencia y nota; la carga de documentos existente es un módulo separado y no establece una asociación contable por movimiento.

La seguridad muestra las sesiones e IP que entrega el servidor. No inventa navegador, modelo de equipo, ubicación geográfica, puntuación de seguridad ni códigos de respaldo.

## Pruebas disponibles

Las pruebas de interfaz utilizan respuestas controladas; no importan archivos del usuario ni modifican operaciones reales.

La prueba adicional frontend/e2e/smoke.spec.ts utiliza un navegador real y una API aislada, con datos JSON temporales. Recorre altas/edición, programación con arrastre, reasignación/cancelación, factura/cobro/gasto/conciliación, importación sintética e historial y consulta de seguridad. Repite los recorridos en escritorio y móvil; comprueba también el ancho de la página al abrir y cerrar formularios. Se ejecuta con npm run test:browser -w frontend y requiere Microsoft Edge instalado (o PLAYWRIGHT_CHANNEL=chrome para Chrome).

| Archivo | Comportamientos cubiertos |
| --- | --- |
| `frontend/src/app/App.test.tsx` | Acceso, separación por permisos, cargas autorizadas, errores de conexión y flujos principales integrados. |
| `frontend/src/lib/api/client.test.ts` | Manejo de sesión y respuestas de autenticación. |
| `frontend/src/features/maestros/masters.test.tsx` | Creación, edición parcial, activación, recursos ocupados, conflictos y prevención de envío duplicado. |
| `frontend/src/features/seguimiento/components/TripManagement.test.tsx` | Reasignación, retiro de arrastre, exclusión de ocupados, confirmación de cancelación y errores del servidor. |
| `frontend/src/features/importacion/pages/ImportacionDetallePage.test.tsx` | Filas revisadas frente a guardadas, datos originales, carga fallida y reintento. |
| `frontend/src/features/contabilidad/ledger.test.tsx` | Facturas en moneda del viaje, cobros por saldo, gastos, conflictos, inicialización explícita, permisos, anulación, cierre y cambio manual de moneda. |
| `frontend/src/features/auth/security-ui.test.tsx` | Sesiones, contraseña, QR local, TOTP, recuperación y acciones administrativas. |

La API cuenta además con pruebas en `backend/test`, incluidas suites de acceso, escrituras por permiso, seguridad, catálogos e importación. Desde la raíz del proyecto, `npm test` ejecuta las comprobaciones automatizadas y `npm run build` compila los espacios compartido, backend y frontend. Los resultados de una ejecución concreta deben consultarse en su salida; este documento no fija un conteo global de pruebas ni sustituye la revisión visual en navegador.
