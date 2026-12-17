# Semáforo de disponibilidad

La API calcula el estado con la hora actual, el viaje activo y la configuración de la ruta. El tiempo de ciclo incluye carga, viaje, descarga, retorno y descanso. El valor de nueve días es configurable por ruta.

| Prioridad | Condición | Resultado |
| --- | --- | --- |
| 1 | Vehículo o viaje bloqueado | Rojo: bloqueado |
| 2 | Vehículo sin viaje asignado | Verde: disponible |
| 3 | Etapa disponible con evento de confirmación | Verde: disponible |
| 4 | Falta fecha válida, ruta o confirmación necesaria | Gris: por confirmar |
| 5 | Fecha estimada vencida sin liberación | Rojo: atrasado |
| 6 | Viaje programado | Rojo: reservado |
| 7 | Faltan hasta las horas de ventana amarilla | Amarillo: próximo a liberarse |
| 8 | Viaje activo fuera de la ventana amarilla | Rojo: en operación |

La fecha estimada inicial es la salida prevista más los días del ciclo. Al comenzar la carga se ancla al inicio real de ese ciclo. Los eventos posteriores conservan esa estimación. El supervisor puede revisarla mediante `PATCH /api/trips/:id/estimate`, indicando una fecha futura y un motivo; la revisión queda en auditoría. No se usan porcentajes inventados para distribuir el tiempo entre etapas.

Una estimación vencida nunca produce verde por sí sola. El supervisor debe confirmar las etapas en orden y registrar la liberación después del descanso. Una factura pagada o un cierre contable no confirma el regreso.

Para producción se validarán con los usuarios los tiempos reales por etapa, el descanso mínimo, la ventana amarilla y los incidentes que bloquean una nueva asignación. Esta versión registra la confirmación del descanso, sin afirmar que se verificó mediante GPS o un sistema de jornada del conductor.
