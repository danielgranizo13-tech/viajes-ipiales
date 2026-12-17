# Cliente HTTP

`client.ts` centraliza solicitudes, token de sesión, errores y exportación CSV. `api<T>(path, method, body)` agrega el encabezado Bearer y devuelve respuestas tipadas; `ApiError` conserva el estado HTTP y errores de campos.

La URL base es `VITE_API_URL` o `/api` si la variable no está definida. Vite envía `/api` al backend local en el puerto 3001. Un 401 de una sesión activa elimina el token y avisa a la aplicación.

`exportCsv()` descarga el CSV completo del servidor para los roles autorizados. No aplica automáticamente los filtros visuales de reportes.

