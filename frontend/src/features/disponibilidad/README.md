# Disponibilidad de flota

Implementado en `pages/DisponibilidadPage.tsx`.

Tablero del semáforo autoritativo de /availability, con indicadores, filtros por estado/empresa/país, búsqueda y detalle de vehículo. Desde una unidad verde se puede iniciar la planificación.

El color no se deriva de un temporizador del navegador. Las fechas estimadas se distinguen de la liberación confirmada. operaciones.css contiene estilos locales compartidos con viajes y seguimiento.

Los datos y las mutaciones se consumen mediante `useApp()`; no se mantiene una copia independiente del estado del servidor.

