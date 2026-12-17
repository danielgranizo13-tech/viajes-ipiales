# Ejecución y despliegue

## Estado actual

El backend y el frontend React basado en Stitch se ejecutan localmente en este equipo. No se ha publicado una web ni un servicio en internet. El frontend escucha en `http://127.0.0.1:5173` y conecta por proxy a la API en el puerto 3001. Ver [resultado de la integración](integracion-stitch-resultado.md) e [instrucciones de arranque](../README.md).

La API NestJS usa PostgreSQL con Prisma. También dispone de un almacén JSON para desarrollo; ambos modos conservan datos separados y cambiar de modo no realiza una migración.

## Arranque local recomendado

Desde la raíz `transporte`, con Node.js y PostgreSQL 18 instalados:

```powershell
npm install
powershell -NoProfile -File .\scripts\Start-Backend.ps1
```

El script prepara PostgreSQL independiente en `127.0.0.1:55432`, aplica las migraciones, compila e inicia la API en `http://127.0.0.1:3001/api`. Su configuración queda en `.env.postgres.local`, ignorada por Git. El servicio PostgreSQL del sistema y sus bases no se modifican.

```powershell
Invoke-RestMethod http://127.0.0.1:3001/api/health
```

Para desarrollo con recarga, usar `-Watch`. Para el modo alternativo de archivo JSON, usar `-Storage Json`. Para detener la API iniciada en una terminal, pulsar `Ctrl+C`; la base se detiene con `scripts/Stop-LocalPostgres.ps1` y conserva sus datos.

Consulta [postgresql.md](postgresql.md) para los detalles del cluster y la alternativa Docker Compose. Docker requiere su servicio activo; la configuración Compose fue validada, pero no sustituye una prueba de ejecución de los contenedores.

## Configuración para el futuro frontend

- URL local de API: `http://127.0.0.1:3001/api`.
- Origen web de desarrollo autorizado: `http://localhost:5173`, configurable mediante `FRONTEND_ORIGIN`.
- Variables visibles en navegador: sólo configuración pública, como `VITE_API_URL`.
- Contraseñas, URL privada de base de datos y credenciales de administración pertenecen al servidor.
- Una vez implementado React, ejecutar su compilación y pruebas junto a las del backend antes de publicar.

## Publicación futura pendiente

La selección de servidor, dominio y proveedor se realizará cuando se solicite publicar. Antes de ese despliegue:

1. Aprobar las reglas de negocio y probar el flujo con administrador, supervisor y contador.
2. Usar un almacén PostgreSQL separado del desarrollo y comprobar restauración de respaldos.
3. Configurar secretos de servidor, `SEED_DEMO=false` y el primer administrador mediante las variables `BOOTSTRAP_ADMIN_*`.
4. Configurar HTTPS y `FRONTEND_ORIGIN` con el dominio exacto de la web.
5. Aplicar migraciones versionadas y verificar `/api/health` antes de habilitar uso operativo.
6. Las sesiones ya se guardan en PostgreSQL. Antes de usar múltiples réplicas, compartir de forma segura AUTH_ENCRYPTION_KEY y el almacenamiento de documentos; revisar también los límites de intentos, que se mantienen en el proceso.
7. Definir supervisión de errores, respaldo y recuperación, y probar autorización por rol desde la web.

Las cuentas y contraseñas de demostración son sólo para pruebas locales. Existe un flujo CI de verificación en `.github/workflows/ci.yml`; el despliegue automático (CD) y la configuración del servidor de producción siguen pendientes.
