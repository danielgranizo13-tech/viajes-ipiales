# Seguimiento

Implementado en `pages/SeguimientoPage.tsx`.

Lista de viajes y detalle con bitácora de etapas, responsable, observación y fecha. Permite registrar la siguiente etapa, reportar/resolver un bloqueo y ajustar la estimación con motivo.

Rutas /seguimiento y /seguimiento/:id. Sólo ADMIN/SUPERVISOR operan; CONTADOR consulta. La liberación exige una confirmación explícita del regreso y descanso. No hay mapa GPS ni automatización aduanera.

Los datos y las mutaciones se consumen mediante `useApp()`; no se mantiene una copia independiente del estado del servidor.

