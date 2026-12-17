param(
    [ValidateSet('PostgreSQL','Json')][string]$Storage = 'PostgreSQL',
    [switch]$Watch
)
$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $projectRoot
if (-not (Test-Path -LiteralPath (Join-Path $projectRoot 'node_modules'))) {
    throw 'Instala primero las dependencias con npm install en la carpeta transporte.'
}
if (Get-NetTCPConnection -LocalPort 3001 -State Listen -ErrorAction SilentlyContinue) {
    throw 'El puerto 3001 ya esta en uso. Deten la API anterior antes de generar el cliente o aplicar migraciones.'
}
$env:APP_DATA_DIR = Join-Path $projectRoot 'backend\data'
& npm.cmd run build -w shared
if ($LASTEXITCODE -ne 0) { throw 'No se pudo compilar el catalogo compartido de permisos.' }
if ($Storage -eq 'PostgreSQL') {
    & (Join-Path $PSScriptRoot 'Start-LocalPostgres.ps1')
    Get-Content -LiteralPath (Join-Path $projectRoot '.env.postgres.local') | ForEach-Object {
        if ($_ -match '^([A-Z_]+)=(.*)$') {
            [Environment]::SetEnvironmentVariable($matches[1], $matches[2], 'Process')
        }
    }
    & npm.cmd run db:generate
    if ($LASTEXITCODE -ne 0) { throw 'No se pudo generar el cliente de PostgreSQL.' }
    & (Join-Path $PSScriptRoot 'Backup-LocalPostgres.ps1')
    & npm.cmd run db:migrate
    if ($LASTEXITCODE -ne 0) { throw 'No se pudieron aplicar las migraciones.' }
} else {
    [Environment]::SetEnvironmentVariable('DATABASE_URL', $null, 'Process')
    $env:APP_DATA_DIR = Join-Path $projectRoot 'backend\data'
    $env:SEED_DEMO = 'true'
}
$env:HOST = '127.0.0.1'
$env:PORT = '3001'
if ($Watch) {
    & npm.cmd run dev
} else {
    & npm.cmd run build -w backend
    if ($LASTEXITCODE -ne 0) { throw 'La compilacion fallo; revisa los errores antes de continuar.' }
    & npm.cmd run start
}
if ($LASTEXITCODE -ne 0) { throw 'El backend termino con un error.' }
