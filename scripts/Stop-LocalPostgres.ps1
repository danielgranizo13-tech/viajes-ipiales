param([string]$PostgresBin = 'C:\Program Files\PostgreSQL\18\bin')
$ErrorActionPreference = 'Stop'
$projectRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$dataDirectory = [IO.Path]::GetFullPath((Join-Path $projectRoot '.local-postgres\data'))
if (-not $dataDirectory.StartsWith($projectRoot + [IO.Path]::DirectorySeparatorChar, [StringComparison]::OrdinalIgnoreCase)) { throw 'Ruta del cluster invalida.' }
if (-not (Test-Path -LiteralPath (Join-Path $dataDirectory 'PG_VERSION'))) { Write-Output 'No existe un cluster local de este proyecto.'; exit 0 }
$pgCtl = Join-Path $PostgresBin 'pg_ctl.exe'
if (-not (Test-Path -LiteralPath $pgCtl)) { throw 'No se encontro pg_ctl.exe.' }
& $pgCtl status -D $dataDirectory *> $null
if ($LASTEXITCODE -ne 0) { Write-Output 'El cluster de este proyecto ya esta detenido.'; exit 0 }
& $pgCtl stop -D $dataDirectory -m fast -w -t 30
if ($LASTEXITCODE -ne 0) { throw 'No se pudo detener el cluster local.' }
Write-Output 'Cluster del proyecto detenido; sus datos se conservan.'
