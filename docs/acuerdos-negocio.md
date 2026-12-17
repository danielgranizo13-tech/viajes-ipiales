# Acuerdos de negocio y decisiones pendientes

Registro de trabajo actualizado el 11 de diciembre de 2026. Este documento separa los acuerdos expresos de las decisiones aún no confirmadas. No autoriza importar datos reales ni activar reglas de negocio.

## Acuerdos expresos

- La aplicación permite crear un borrador con ruta, salida prevista, vehículo y conductor vinculados, arrastre opcional, cliente y carga.
- Cada placa/vehículo tiene un conductor fijo; al crear o despachar un viaje solo se permite esa pareja. No se puede cambiar uno de los dos por separado.
- Solo ADMIN y SUPERVISOR pueden registrar o cambiar parejas en el catálogo; cada conductor pertenece a una sola placa.
- Una pareja puede reemplazarse únicamente cuando el vehículo no tenga viajes activos; el cambio registra motivo/auditoría y no altera las asignaciones históricas.
- Los vehículos existentes sin pareja registrada no se vinculan automáticamente, aunque el historial sugiera una pareja. Deben quedar bloqueados para nuevas asignaciones hasta que ADMIN/SUPERVISOR registre explícitamente la pareja.

- Los campos de liquidación deben corresponder al Excel y país de la operación; no se debe mostrar un único formulario financiero genérico para reemplazar las plantillas específicas.
- Se conserva la moneda de cada viaje. No hay conversión monetaria automática mientras no se acuerden tasa, fecha, redondeo y reglas.
- La información de Perú y Colombia/Ipiales debe mantenerse separada, evitando módulos duplicados.
- Los valores de demostración no son reglas aprobadas. En particular, ciclo de 16 días, ventana amarilla de 48 horas y la fórmula «margen = flete − costos − combustible» no quedan aprobados por haberse mostrado en la interfaz.
- Los Excel pueden ayudar a confirmar campos y comprobantes, pero no definen responsables, permisos, fórmulas ni procesos por sí solos.
- No convertir decisiones pendientes en reglas del sistema sin confirmación expresa del responsable.
- El formulario público `/nuevo-viaje` recibe placa, nombre, estado de carga, origen y destino. No solicita ni envía datos de factura para viajes LLENOS o VACÍOS; la factura no forma parte de la captura del conductor. No pide una ruta aparte: el sistema conserva una etiqueta derivada «origen hacia destino» para mostrar el trayecto sin duplicar campos. Si el conductor no existe, solicita teléfono una sola vez; no pregunta empresa ni capacidad. No asocia ese trayecto automáticamente al catálogo ni infiere duración. En el seguimiento usa el origen declarado para SALIDA/RETORNO y el destino para LLEGADA/DESEMBARQUE; solo pide una ubicación variable durante EN_RUTA. La evidencia de desembarque se exige únicamente para viajes declarados LLENOS; los viajes VACÍOS confirman la etapa sin foto.
- El ingreso operativo de nuevos viajes se realiza por el formulario público y el flujo de llamada/turno. Se retiró de la navegación la pantalla «Asignar viaje» y sus accesos para no duplicar el registro. La ruta antigua `/agenda` redirige a Disponibilidad. Se conserva por ahora la API y los datos de borradores/despacho; no se eliminan ni migran datos históricos como parte de esta limpieza de interfaz.
- En viajes LLENOS, la evidencia requerida se captura en ese momento mediante la cámara activa; el formulario no ofrece selector de galería y permite alternar entre cámara trasera y frontal durante la misma vista. Esto limita la interfaz: el servidor valida presencia y tamaño del archivo, pero no puede certificar técnicamente el origen de la imagen.
- Solo ADMIN y SUPERVISOR consultan inicialmente el módulo interno **Datos ingresados**, que muestra los registros identificados como provenientes del formulario público, su historial y la evidencia disponible. No cambia ni infiere parejas históricas.
- Placa y nombre sin credenciales no prueban identidad; una protección adicional queda pendiente de decisión.
- El nuevo flujo público sustituye el registro público de viajes y la fila/turnos anteriores. Pregunta, de una en una y en este orden: ubicación actual (ciudad/sector o GPS), si va cargado o vacío; pregunta cuándo va a cargar con solo «Hoy» o «Mañana»; luego pregunta si está disponible. Si no está disponible, agradece y termina sin solicitar más datos ni ejecutar acciones. Si sí está disponible, luego solicita placa y nombre del conductor; pregunta si el vehículo está en planta. Si no está en planta, exige una hora estimada manual (HH:MM) antes de mostrar la cámara; si está en planta, ofrece la cámara directamente. En ambos casos exige una foto tomada con la cámara antes de guardar. Para cargas de mañana, explica que el conductor no debe reportarse hoy; recoge hora estimada de llegada si está fuera de planta y evita la instrucción de reportarse hoy. El backend guarda presencia, hora estimada (solo cuando está fuera de planta), evidencia y un registro independiente de disponibilidad/check-in (no un viaje ni destino ficticio), vincula la evidencia y asigna un consecutivo interno global más una posición FIFO independiente por fecha exacta de carga (`loadingDate`, zona `America/Guayaquil`). Reservar para otro día no ocupa lugar en la cola de hoy y no se puede llamar un reporte antes de su fecha. Para registros históricos, la migración deriva la fecha a partir de `createdAt` en la zona operativa y `loadingWhen` (Hoy = mismo día; Mañana = día siguiente), sin borrar registros. La confirmación muestra placa y fecha de carga; si la unidad no está en planta, muestra «Pendiente de asignación» sin número de turno hasta que el estado pase a En planta. La migración es solo para la base local; no se aplica a Railway.
- El formulario público permite al conductor escribir placa y nombre completo sin exigir pareja fija entre ambos en el módulo público; cada viaje guarda la placa y el conductor que efectivamente lo reportan. Si alguno no existe, el envío crea el registro de vehículo/conductor; pide teléfono únicamente cuando el conductor aún no está registrado, y ese teléfono debe tener exactamente 10 dígitos numéricos. Empresa y capacidad no se preguntan en este flujo. La regla interna de pareja fija se conserva fuera del formulario público.
- El conductor indica si va a cargar o si ya va lleno. El trayecto mostrado se construye a partir del origen y destino declarados; no se fuerza el uso del catálogo ni se infiere duración. Los envíos pendientes de revisión no deben iniciar seguimiento hasta que un supervisor valide la declaración.
- El supervisor revisa y valida el origen y destino declarados; para ese viaje selecciona y registra los pasos requeridos. El conductor confirma la salida. Los viajes se conservan individualmente en el historial.
- Para cada viaje revisado, el supervisor determina y registra los pasos operativos requeridos, incluidos retorno u otros. En el formulario público, el descanso después de llegar al patio es una opción del conductor y no es requisito para enturnarse.
- Después de registrar RETORNO («Llegada al patio»), el conductor puede iniciar el descanso opcional o saltarlo y solicitar turno directamente. Si descansa, un solo botón finaliza el descanso y solicita el turno. El sistema registra inicio/fin internamente, sin cronómetro ni duración mínima configurada. La solicitud registra fecha/hora y número consecutivo; la fila es FIFO por hora de solicitud, sin editar el orden. ADMIN/SUPERVISOR puede llamar únicamente al primero de la fila cuando el viaje anterior terminó y la unidad está DISPONIBLE. El conductor llena el siguiente viaje solo después de ser llamado; no se copian datos anteriores y la solicitud no crea ni asigna otro viaje.

## Pendiente de decisión

| Tema | Falta confirmar | Estado del sistema/documentación |
| --- | --- | --- |
| Responsabilidades | Quién registra el viaje y quién aprueba la asignación final. | El sistema ya permite preparar borradores; no inferir autoridad final. |
| Etapas por país/ruta | Si las etapas de carga, viaje, descarga, retorno y descanso son iguales para Ipiales y Perú. | La secuencia actual es configurable/provisional; validar excepciones por ruta. |
| Tiempos de operación | Duración real del ciclo y umbral de ventana amarilla por ruta. | 16 días y 48 horas vistos en demo no están aprobados. |
| Documentos de despacho | Documentos vigentes obligatorios para asignar vehículo/conductor y excepciones. | El módulo de documentos funciona; no activar requisitos sin acuerdo. |
| Incidentes | Qué incidentes bloquean recursos y quién puede resolverlos. | No ampliar permisos ni bloqueos por suposición. |
| Cambios durante viaje | Procedimiento y autorización para relevo de conductor o cambio de arrastre tras iniciar. | La reasignación actual se limita a viajes aún no iniciados. |
| Fórmula contable | Fórmula de liquidación por operación, tratamiento de anticipos, costos y combustible. | Fórmulas existentes son operativas, no aprobación final. |
| Cierre contable | Campos y soportes obligatorios para cerrar; reglas de excepciones. | Requisitos configurables; no se deben marcar como obligatorios sin aprobación. |
| Moneda e impuestos | Monedas permitidas, impuestos aplicables y eventual tipo de cambio. | Se admiten USD/PEN/COP; no existe conversión automática. |
| Acceso a información | Roles autorizados para costos, pagos, datos personales y reportes agregados. | La matriz actual es una base técnica, pendiente de validación de negocio. |
| Alertas | Eventos que notifican, destinatarios y canal externo (correo/SMS/mensajería). | Hay alertas internas; canales externos no constan como conectados. |
| Correcciones | Quién puede corregir viajes/liquidaciones cerrados, con qué motivo y auditoría. | Reapertura/cambios tienen permisos técnicos; falta confirmar gobernanza. |
| Conservación | Plazo de retención de históricos y documentos. | No definir purgas por calendario hasta acordar y validar respaldo. |
| Integraciones | Prioridad y alcance de GPS, aduanas y facturación/contabilidad externa. | No conectadas; requieren proveedor, contrato y credenciales. |
| Informes | Informes diarios, semanales y mensuales que necesita cada rol. | Reportes actuales existen, pero el catálogo de negocio debe validarse. |
| Importación Excel | Aprobación de catálogos, rutas, duplicados, campos faltantes y montos antes de cargar. | Los originales siguen sin confirmar/importar a la base habitual. |

## Próximo paso seguro

Resolver estas preguntas con Administración, Supervisión y Contabilidad. Registrar cada respuesta con fecha, responsable y ejemplos de aceptación; luego actualizar contrato, configuración y pruebas. Hasta entonces, conservar los archivos originales y usar únicamente copias o almacenes temporales para ensayos de importación.
