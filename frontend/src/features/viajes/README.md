# Planificación de viajes

Implementado en `pages/ViajesPage.tsx`.

Listado con búsqueda, filtros por ruta/etapa y paginación. El formulario crea un viaje con cliente, carga, salida, ruta, vehículo verde y conductor sin viaje activo.

ADMIN y SUPERVISOR pueden planificar; CONTADOR consulta. El servidor vuelve a comprobar conflictos. La ruta /viajes acepta ?nuevo=1&vehicle=<id> para abrir una asignación desde disponibilidad.

Los datos y las mutaciones se consumen mediante `useApp()`; no se mantiene una copia independiente del estado del servidor.

