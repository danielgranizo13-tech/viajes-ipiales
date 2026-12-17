# Datos maestros

Implementado en `pages/MaestrosPage.tsx`.

Consulta de vehículos, conductores, rutas y agrupación de empresas. ADMIN puede crear vehículos, conductores y rutas; los demás roles consultan.

Las empresas se derivan del campo company de vehículos y conductores; no son todavía un catálogo empresarial independiente. No se implementaron edición/borrado de maestros ni gestión de arrastres.

Los datos y las mutaciones se consumen mediante `useApp()`; no se mantiene una copia independiente del estado del servidor.

