# Pantalla de usuarios y auditoría

`AdministracionPage.tsx` exporta la página React ejecutable de esta feature.

Pantalla de administración para crear usuarios, editar nombre/rol/estado y consultar permisos. La pestaña de auditoría permite buscar acciones, responsables y detalles.

Acceso exclusivo ADMIN en el router. El backend impide desactivar o degradar al último administrador. No incluye recuperación de contraseña, 2FA ni certificados criptográficos.

