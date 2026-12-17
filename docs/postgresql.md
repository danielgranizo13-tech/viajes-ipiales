# PostgreSQL local del proyecto

Hay dos formas de ejecutar PostgreSQL. Ambas usan el puerto local 55432; elige una a la vez. El servicio PostgreSQL que ya existe en el equipo no se modifica.

## Opcion Windows, sin Docker

Requisito: PostgreSQL 18 instalado en `C:\Program Files\PostgreSQL\18\bin`. Desde la carpeta `transporte`:

```powershell
powershell -NoProfile -File .\scripts\Start-LocalPostgres.ps1
```

El script crea un cluster independiente en `.local-postgres/data`, escucha solamente en `127.0.0.1:55432` y crea la base `transporte`. Genera contrasenas aleatorias para `ruta_admin` (administracion del cluster) y `ruta_app` (API y migraciones). `ruta_app` no es superusuario. Las credenciales quedan en `.local-postgres/credentials.json` y la conexion de la API en `.env.postgres.local`, ambos excluidos de Git. No los compartas ni los incluyas en exportaciones del proyecto.

Para cargar la configuracion en la terminal actual, sin imprimir contrasenas:

```powershell
Get-Content .\.env.postgres.local | ForEach-Object {
    if ($_ -match '^([A-Z_]+)=(.*)$') {
        [Environment]::SetEnvironmentVariable($matches[1], $matches[2], 'Process')
    }
}
npm run db:generate
npm run db:migrate
npm run dev
```

La configuracion local establece `SEED_DEMO=true`: al iniciar una base vacia, la API carga los datos sinteticos y cuentas de demostracion. Los datos existentes se conservan. Para una instalacion real usa `SEED_DEMO=false` y define el alta inicial de administradores segun la documentacion de autenticacion.

El arranque es repetible y verifica si el cluster ya esta activo. Si el puerto esta ocupado por otro proceso, se detiene con un error y no lo altera. Puede indicarse otra instalacion con `-PostgresBin`; un cluster ya creado conserva su puerto.

Para detener exclusivamente este cluster:

```powershell
powershell -NoProfile -File .\scripts\Stop-LocalPostgres.ps1
```

Los datos se conservan. El script no detiene el servicio de PostgreSQL del sistema ni borra bases de datos. Copiar `.local-postgres/data` mientras el servidor escribe no es una copia de seguridad fiable: usa `pg_dump` o detiene primero el cluster.

## Opcion Docker Compose

Requiere Docker Desktop en ejecucion. Define `POSTGRES_PASSWORD` con una clave local de letras y numeros (si contiene caracteres reservados tendrias que codificarlos en la URL de conexion). No hay clave predeterminada:

```powershell
$env:POSTGRES_PASSWORD = '<clave-local-elegida>'
$env:SEED_DEMO = 'true'
docker compose up --build -d
```

La API queda en `http://localhost:3001/api`. Las migraciones se aplican antes de iniciar NestJS. El volumen `transporte_postgres` conserva los datos tras `docker compose down`. No uses `down -v` si necesitas conservarlos.

Esta configuracion es de desarrollo local: puertos limitados a loopback y sin despliegue publico. Para produccion hay que configurar secretos, TLS, CORS del dominio real y copias verificadas. El usuario de PostgreSQL creado por la imagen de desarrollo es administrador del cluster; una instalacion de produccion debe separar migraciones y permisos de la API.
