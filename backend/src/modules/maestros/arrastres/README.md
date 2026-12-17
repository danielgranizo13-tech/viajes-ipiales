# Arrastres

Catálogo de remolques/arrastres: GET/POST `/api/trailers` y PATCH `/api/trailers/:id`, con permisos `arrastres:leer`, `arrastres:crear` y `arrastres:editar`. La asignación a un viaje requiere un arrastre activo y una empresa activa. Un arrastre sólo puede participar en un viaje operativo a la vez; los históricos y cancelados no lo reservan. La desactivación conserva el historial.
