param([string]$PostgresBin = 'C:\Program Files\PostgreSQL\18\bin')
$ErrorActionPreference = 'Stop'
$taskRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$taskCluster = Join-Path $taskRoot '.local-postgres'
$taskCredentials = Get-Content -LiteralPath (Join-Path $taskCluster 'credentials.json') -Raw | ConvertFrom-Json
if ([int]$taskCredentials.port -ne 55432) { throw 'Este respaldo solo admite el cluster del proyecto en 127.0.0.1:55432.' }
$taskBackupDirectory = Join-Path $taskCluster 'backups'
New-Item -ItemType Directory -Path $taskBackupDirectory -Force | Out-Null
$taskBackup = Join-Path $taskBackupDirectory ('transporte_' + (Get-Date -Format 'yyyyMMdd_HHmmss_fff') + '.dump')
$priorPassword = $env:PGPASSWORD
try {
    $env:PGPASSWORD = [string]$taskCredentials.appPassword
    & (Join-Path $PostgresBin 'pg_dump.exe') -h 127.0.0.1 -p 55432 -U ruta_app -d transporte -Fc -f $taskBackup
    if ($LASTEXITCODE -ne 0) { throw 'El respaldo no termino; no se deben ejecutar migraciones.' }
    & (Join-Path $PostgresBin 'pg_restore.exe') --list $taskBackup *> $null
    if ($LASTEXITCODE -ne 0) { throw 'No se pudo validar el archivo de respaldo.' }
    Write-Output ('Respaldo PostgreSQL: ' + $taskBackup)
} finally {
    if ($null -eq $priorPassword) { Remove-Item Env:PGPASSWORD -ErrorAction SilentlyContinue } else { $env:PGPASSWORD = $priorPassword }
}
