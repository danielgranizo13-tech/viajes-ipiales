param(
    [string]$PostgresBin = 'C:\Program Files\PostgreSQL\18\bin',
    [ValidateRange(1024,65535)][int]$Port = 55432
)
$ErrorActionPreference = 'Stop'
$projectRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$clusterRoot = [IO.Path]::GetFullPath((Join-Path $projectRoot '.local-postgres'))
$dataDirectory = Join-Path $clusterRoot 'data'
$credentialsPath = Join-Path $clusterRoot 'credentials.json'
$environmentPath = Join-Path $projectRoot '.env.postgres.local'
$logPath = Join-Path $clusterRoot 'postgres.log'
if (-not $clusterRoot.StartsWith($projectRoot + [IO.Path]::DirectorySeparatorChar, [StringComparison]::OrdinalIgnoreCase)) { throw 'El directorio de PostgreSQL debe estar dentro del proyecto.' }
foreach ($binary in @('initdb.exe','pg_ctl.exe','psql.exe')) {
    if (-not (Test-Path -LiteralPath (Join-Path $PostgresBin $binary))) { throw "No se encontro $binary en $PostgresBin. Indica -PostgresBin con la ruta instalada." }
}
if (Test-Path -LiteralPath $clusterRoot) {
    if ((Get-Item -LiteralPath $clusterRoot).Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'No se permiten enlaces en el directorio del cluster.' }
} else { New-Item -ItemType Directory -Path $clusterRoot | Out-Null }

function New-LocalPassword {
    $bytes = [byte[]]::new(32)
    $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
    try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
    return [Convert]::ToBase64String($bytes)
}
if (Test-Path -LiteralPath $credentialsPath) {
    $credentials = Get-Content -LiteralPath $credentialsPath -Raw | ConvertFrom-Json
    if ([int]$credentials.port -ne $Port) { throw "Este cluster fue creado en el puerto $($credentials.port). Usa ese puerto para conservar su configuracion." }
} else {
    if (Test-Path -LiteralPath (Join-Path $dataDirectory 'PG_VERSION')) { throw 'El cluster existe pero faltan sus credenciales locales. No se alterara.' }
    $credentials = [pscustomobject]@{ port = $Port; adminPassword = New-LocalPassword; appPassword = New-LocalPassword }
    [IO.File]::WriteAllText($credentialsPath, ($credentials | ConvertTo-Json), [Text.UTF8Encoding]::new($false))
}

$pgCtl = Join-Path $PostgresBin 'pg_ctl.exe'
$psql = Join-Path $PostgresBin 'psql.exe'
$alreadyRunning = $false
if (Test-Path -LiteralPath (Join-Path $dataDirectory 'PG_VERSION')) {
    & $pgCtl status -D $dataDirectory *> $null
    $alreadyRunning = $LASTEXITCODE -eq 0
}
if (-not $alreadyRunning) {
    $busy = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
    if ($busy) { throw "El puerto $Port esta ocupado por otro proceso. No se modificara." }
}
if (-not (Test-Path -LiteralPath (Join-Path $dataDirectory 'PG_VERSION'))) {
    $passwordPath = Join-Path $clusterRoot 'init-password.tmp'
    try {
        [IO.File]::WriteAllText($passwordPath, [string]$credentials.adminPassword, [Text.UTF8Encoding]::new($false))
        & (Join-Path $PostgresBin 'initdb.exe') -D $dataDirectory -U ruta_admin --encoding=UTF8 --locale=C --auth=scram-sha-256 --pwfile=$passwordPath
        if ($LASTEXITCODE -ne 0) { throw 'No se pudo inicializar el cluster local.' }
    } finally {
        if (Test-Path -LiteralPath $passwordPath) { Remove-Item -LiteralPath $passwordPath -Force }
    }
}
if (-not $alreadyRunning) {
    & $pgCtl start -D $dataDirectory -l $logPath -o "-h 127.0.0.1 -p $Port" -w -t 30
    if ($LASTEXITCODE -ne 0) { throw "No se pudo iniciar PostgreSQL. Revisa $logPath." }
}

$priorPassword = $env:PGPASSWORD
try {
    $env:PGPASSWORD = [string]$credentials.adminPassword
    $connection = @('-h','127.0.0.1','-p',"$Port",'-U','ruta_admin','-d','postgres','-v','ON_ERROR_STOP=1','-t','-A')
    $roleExists = & $psql @connection -c "SELECT 1 FROM pg_roles WHERE rolname='ruta_app';"
    if ($LASTEXITCODE -ne 0) { throw 'No se pudo comprobar el usuario del cluster local.' }
    if ($roleExists -ne '1') {
        # Las claves son Base64 generadas localmente; aun asi se escapan para SQL.
        $escapedPassword = ([string]$credentials.appPassword).Replace("'", "''")
        "CREATE ROLE ruta_app LOGIN PASSWORD '$escapedPassword';" | & $psql @connection
        if ($LASTEXITCODE -ne 0) { throw 'No se pudo crear el usuario local.' }
    }
    $dbExists = & $psql @connection -c "SELECT 1 FROM pg_database WHERE datname='transporte';"
    if ($LASTEXITCODE -ne 0) { throw 'No se pudo comprobar la base de datos.' }
    if ($dbExists -ne '1') {
        & $psql @connection -c 'CREATE DATABASE transporte OWNER ruta_app;'
        if ($LASTEXITCODE -ne 0) { throw 'No se pudo crear la base de datos.' }
    }
    $encodedPassword = [Uri]::EscapeDataString([string]$credentials.appPassword)
    $localConfiguration = "# Generado para este equipo; no compartir ni versionar.`nDATABASE_URL=postgresql://ruta_app:${encodedPassword}@127.0.0.1:${Port}/transporte?schema=public`nHOST=127.0.0.1`nPORT=3001`nFRONTEND_ORIGIN=http://localhost:5173`nSEED_DEMO=true`n"
    [IO.File]::WriteAllText($environmentPath, $localConfiguration, [Text.UTF8Encoding]::new($false))
    Write-Output "PostgreSQL del proyecto disponible en 127.0.0.1:$Port."
    Write-Output 'Base: transporte. Usuario de la API: ruta_app (sin privilegios de superusuario).'
    Write-Output 'Configuracion guardada en .env.postgres.local. El servicio PostgreSQL existente no fue modificado.'
} finally {
    if ($null -eq $priorPassword) { Remove-Item Env:PGPASSWORD -ErrorAction SilentlyContinue } else { $env:PGPASSWORD = $priorPassword }
}
