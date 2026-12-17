# Usuarios y auditoría

Implementado en `pages/AdministracionPage.tsx`.

Pantalla de administración para crear usuarios, editar nombre/rol/estado y consultar permisos. La pestaña de auditoría permite buscar acciones, responsables y detalles.

Acceso exclusivo ADMIN en el router. El backend impide desactivar o degradar al último administrador. No incluye recuperación de contraseña, 2FA ni certificados criptográficos.

Los datos y las mutaciones se consumen mediante `useApp()`; no se mantiene una copia independiente del estado del servidor.

