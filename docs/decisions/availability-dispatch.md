# Decisión de negocio: despacho de reportes de disponibilidad

## Confirmado por el usuario
- Un reporte `WAITING` se muestra como **En cola** y el administrador/supervisor puede pulsar **Asignar Turno**; esa acción no pide factura ni otros datos al administrador.
- Tras la asignación, el conductor ingresa únicamente el número de factura. Al guardarlo aparece **Reportar Entrega** hacia `https://bearcargo-production.up.railway.app/#nuevo`.
- No se solicitan destino ni placa de arrastre. Se conservan los datos históricos.
- La asignación cambia `WAITING` a `CALLED`, saca el reporte de la cola y compacta las posiciones de los reportes `WAITING` restantes de la misma fecha de carga. Al enviar los datos del conductor, cambia a `IN_ROUTE`.
- La cola FIFO se separa por fecha calendario de carga (`loadingDate`) en la zona `America/Guayaquil`: reservar para miércoles no consume ni altera turnos del martes. Cada fecha empieza su propia numeración. Un turno con fecha futura se muestra como programado y no puede asignarse antes de ese día. La ausencia de planta no elimina la reserva; solo se exige la hora estimada y la foto según el flujo ya aprobado.
- En la vista del conductor, `enPlanta !== true` se presenta como «Pendiente de asignación», sin mostrar un número de turno ni habilitar el formulario de factura; aparece el aviso «Estado: En seguimiento (Fuera de planta)». Al actualizarse la respuesta de estado a `enPlanta: true`, el aviso desaparece y vuelve la espera normal. Esta regla documenta la interfaz del conductor; no sustituye la validación del endpoint de asignación.

- Viajes → Datos ingresados → Ver informe abre la foto de registro sin panel aparte. Revisar se registra por ID en auditoría, sin asignar ni cerrar el turno.

## Interpretación provisional

- El usuario puede entrar desde la pantalla inicial con **Ya tengo un turno** y consultar primero por placa, sin repetir ubicación, carga ni disponibilidad. En la misma pestaña se recupera por UUID guardado; en otra sesión se solicita también el nombre del conductor antes de buscar. La coincidencia de placa/nombre ignora mayúsculas y espacios repetidos y evita crear un segundo reporte activo.
- La placa y el nombre son una comprobación de baja autenticación, no una prueba fuerte de identidad; no se añaden cuentas ni códigos en este alcance.
- El enlace al BearCargo desplegado será exactamente `https://bearcargo-production.up.railway.app/#nuevo`. El sistema destino actualmente no confirma soporte para recibir o guardar los datos de TransporteOps mediante parámetros URL; no se presume ese comportamiento.

## Continuidad de la regla previamente aprobada
- `WAITING`, `CALLED` e `IN_ROUTE` mantienen la placa bloqueada contra un nuevo reporte.
- Un administrador o supervisor marca el turno como atendido después de la entrega; `COMPLETED` libera la placa. BearCargo no envía un callback de cierre en este alcance.

## Tratamiento de datos existentes
- Se conservan los números internos existentes y se agrega `queuePosition` para la cola mutable; al migrar, las filas `WAITING` reciben su posición actual desde `sequence`.
- `assignedTurnNumber` conserva el turno que se asignó; los nuevos campos de factura, arrastre, destino y fechas son nulos para reportes históricos.
- La migración propuesta es aditiva; no borrar registros ni aplicar cambios a Railway sin aprobación y respaldo.

## Límite de confianza
- Los parámetros de BearCargo son una comodidad de autocompletado, no autenticación ni prueba de identidad.
