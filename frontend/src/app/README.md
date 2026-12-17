# Aplicación React

App.tsx coordina sesión, rutas y carga por permiso; context.ts expone useApp. Consulta /auth/me y /dashboard, y únicamente los listados autorizados. No consulta /bootstrap. Actualiza al recuperar foco y cada 30 segundos mientras está visible. Mutaciones recargan datos y distinguen guardado exitoso de refresco fallido.
