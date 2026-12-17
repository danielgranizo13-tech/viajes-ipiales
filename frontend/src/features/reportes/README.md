# Reportes e indicadores

Implementado en `pages/ReportesPage.tsx`.

Indicadores operativos y económicos con filtros de período, ruta y empresa. Presenta distribución por etapas y resúmenes por ruta a partir de viajes registrados.

Disponible para ADMIN/CONTADOR. El botón de exportación descarga todos los viajes autorizados en CSV; los filtros de pantalla no se envían a ese endpoint. No se generan XLSX/PDF ni reportes automáticos.

Los datos y las mutaciones se consumen mediante `useApp()`; no se mantiene una copia independiente del estado del servidor.

