$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $projectRoot
if (-not (Test-Path -LiteralPath (Join-Path $projectRoot 'node_modules\react'))) {
    throw 'Instala las dependencias con npm install en la carpeta transporte.'
}
if (-not $env:API_PROXY_TARGET) { $env:API_PROXY_TARGET = 'http://127.0.0.1:3001' }
try {
    $health = Invoke-RestMethod "$env:API_PROXY_TARGET/api/health" -TimeoutSec 5
    if ($health.status -ne 'ok') { throw 'API no disponible' }
} catch {
    Write-Warning 'Inicia el backend en otra terminal: powershell -NoProfile -File .\scripts\Start-Backend.ps1'
}
Write-Output 'Frontend: http://127.0.0.1:5173. Ctrl+C para detenerlo.'
& npm.cmd run dev:web
if ($LASTEXITCODE -ne 0) { throw 'El frontend termino con un error.' }
