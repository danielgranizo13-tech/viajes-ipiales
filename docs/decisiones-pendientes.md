# Decisiones de negocio por validar

Estas 18 preguntas provienen de la especificación inicial. El backend tiene valores y reglas de trabajo para permitir pruebas locales; eso no equivale a una aprobación del proceso por parte de los responsables del negocio. Las reglas implementadas se describen en `api-contract.md` y `reglas-semaforo.md`.

| N.º | Pregunta | Validar con |
| --- | --- | --- |
| 1 | ¿Quién crea el viaje y quién autoriza la asignación final del vehículo? | Administrador y supervisor |
| 2 | ¿Cuáles son las etapas obligatorias para Ipiales y para cada ruta de Perú? | Supervisor |
| 3 | ¿El tiempo de ciclo incluye carga, descarga, retorno y descanso? | Supervisor |
| 4 | ¿Qué duración inicial tendrá cada ruta y quién puede modificarla? | Administrador y supervisor |
| 5 | ¿La ventana amarilla será de 24, 48 horas u otro valor? | Supervisor |
| 6 | ¿El verde exige confirmación manual o puede activarse por una integración confiable? | Administrador y supervisor |
| 7 | ¿Qué sucede si un vehículo cambia de conductor o arrastre durante el viaje? | Supervisor |
| 8 | ¿Qué documentos deben estar vigentes para asignar vehículo y conductor? | Administrador y supervisor |
| 9 | ¿Qué incidentes bloquean el vehículo y quién puede resolverlos? | Supervisor |
| 10 | ¿Qué fórmulas contables deben reemplazar los cálculos actuales de cada operación? | Contador |
| 11 | ¿Qué campos y soportes son obligatorios para cerrar contabilidad? | Contador |
| 12 | ¿Se manejarán varias monedas, impuestos o tipos de cambio? | Contador |
| 13 | ¿Qué usuarios pueden ver costos, pagos, datos personales y reportes consolidados? | Administrador y contador |
| 14 | ¿Qué canal de alertas se usará y qué eventos deben notificar? | Administrador y supervisor |
| 15 | ¿Cuántos años de histórico se migrarán y qué documentos se conservarán? | Administrador y contador |
| 16 | ¿Existe un sistema de GPS, facturación o contabilidad que deba integrarse? | Administrador |
| 17 | ¿Qué informes diarios, semanales y mensuales usa actualmente cada responsable? | Los tres roles |
| 18 | ¿Quién aprueba una corrección después del cierre operativo o contable? | Administrador y contador |

## Cómo registrar el acuerdo

Para cada respuesta aprobada, registrar fecha, responsables, regla acordada y ejemplos de aceptación. Después actualizar la especificación, el contrato API y las pruebas afectadas. Mantener la decisión anterior cuando se revise una regla para conservar su contexto.

La primera reunión puede recorrer un viaje real completo y sus excepciones: atraso, incidente, regreso sin descanso, factura faltante y corrección posterior al cierre. No es necesario compartir datos personales reales con herramientas de diseño para validar el flujo.
