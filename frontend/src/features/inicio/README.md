# Inicio

Implementado en `pages/InicioPage.tsx`.

Tablero con indicadores derivados de los datos registrados: viajes activos, disponibilidad, próximas liberaciones y novedades. Los enlaces abren las pantallas de planificación, seguimiento y flota.

Los estados de flota provienen de /availability. No muestra telemetría, ubicación GPS ni métricas inventadas.

Los datos y las mutaciones se consumen mediante `useApp()`; no se mantiene una copia independiente del estado del servidor.

