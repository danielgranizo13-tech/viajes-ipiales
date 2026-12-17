# Integración frontend

La interfaz React/Vite funciona en http://127.0.0.1:5173 y redirige /api a http://127.0.0.1:3001. Sesión en sessionStorage y backend persistente. Cliente central: frontend/src/lib/api/client.ts.

Cargar /auth/me, aplicar sus permisos con can(...), consultar /dashboard y sólo los listados autorizados. /bootstrap devuelve410. El contador usa /accounting/trips, sin pedir flota; Gerencia usa agregados. Actualización periódica y al volver a la pestaña.

[Contrato completo](api-contract.md) · [Pantallas conectadas y módulos pendientes](modulos-pendientes-frontend.md) · [Resultado de Stitch](integracion-stitch-resultado.md).

No copiar claves de base ni TOTP al código público. Usar descarga autenticada para documentos/reportes. Los formularios deben mostrar errores del servidor; guardar una operación requiere respuesta exitosa, nunca sólo cambiar estado visual.
