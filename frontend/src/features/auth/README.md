# Acceso

Implementado en `pages/LoginPage.tsx`.

Formulario de inicio de sesión con visibilidad de contraseña, estados de envío y mensajes de error. Invoca la autenticación real del backend a través de App. Las cuentas de demostración sólo corresponden a bases inicializadas con datos sintéticos.

La pantalla se presenta cuando no hay sesión activa. El cierre y la expiración de sesión se administran en App y el cliente HTTP.

Los datos y las mutaciones se consumen mediante `useApp()`; no se mantiene una copia independiente del estado del servidor.

