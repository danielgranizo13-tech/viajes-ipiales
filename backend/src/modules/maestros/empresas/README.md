# Empresas

Catálogo relacional de empresas: GET/POST `/api/companies` y PATCH `/api/companies/:id`, con permisos `empresas:leer`, `empresas:crear` y `empresas:editar`. La desactivación conserva registros históricos. Las empresas con recursos en viajes activos o programados no se pueden editar. Los viajes conservan su propia empresa aunque luego cambie la asignación del vehículo.
