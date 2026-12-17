param([string]$OutputPath)
$ErrorActionPreference = 'Stop'
$projectRoot = [IO.Path]::GetFullPath((Split-Path -Parent $PSScriptRoot))
if (-not $OutputPath) {
    $outputFolder = Join-Path (Split-Path -Parent $projectRoot) 'outputs\proyecto-transporte'
    New-Item -ItemType Directory -Force -Path $outputFolder | Out-Null
    $OutputPath = Join-Path $outputFolder ('transporte-codigo-' + (Get-Date -Format 'yyyyMMdd-HHmmss') + '.zip')
}
$OutputPath = [IO.Path]::GetFullPath($OutputPath)
if (Test-Path -LiteralPath $OutputPath) { throw 'El ZIP ya existe. Elige otro nombre para conservar la copia anterior.' }
Add-Type -AssemblyName System.IO.Compression.FileSystem
Add-Type -AssemblyName System.IO.Compression
$excludedFolders = @('node_modules','dist','data','uploads','backups','.local-postgres','.git','coverage','test-results','playwright-report','.browser-qa')
function Get-SourceFiles([string]$folder) {
    foreach ($item in (Get-ChildItem -LiteralPath $folder -Force)) {
        if ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) { continue }
        if ($item.PSIsContainer) {
            if ($item.Name -notin $excludedFolders) { Get-SourceFiles $item.FullName }
        } elseif (($item.Name -notlike '.env*' -or $item.Name -eq '.env.example') -and
                  $item.Extension -notin @('.log','.zip','.pem','.key','.tsbuildinfo') -and
                  $item.Name -ne 'credentials.json') {
            $item
        }
    }
}
$files = @()
foreach ($folder in @('shared','backend','frontend','docs','scripts','.github')) {
    $path = Join-Path $projectRoot $folder
    if (Test-Path -LiteralPath $path) { $files += @(Get-SourceFiles $path) }
}
foreach ($name in @('README.md','package.json','package-lock.json','.gitignore','.dockerignore','.env.example','docker-compose.yml','docker-compose.prod.yml')) {
    $path = Join-Path $projectRoot $name
    if (Test-Path -LiteralPath $path) { $files += Get-Item -LiteralPath $path -Force }
}
$archive = [IO.Compression.ZipFile]::Open($OutputPath, [IO.Compression.ZipArchiveMode]::Create)
try {
    foreach ($file in $files) {
        $relative = $file.FullName.Substring($projectRoot.Length + 1).Replace('\','/')
        [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive, $file.FullName, ('transporte/' + $relative), [IO.Compression.CompressionLevel]::Optimal) | Out-Null
    }
} finally { $archive.Dispose() }
Write-Output "Codigo empaquetado: $OutputPath"
Write-Output ("Archivos: " + $files.Count)
Write-Output 'Se excluyeron credenciales, datos, dependencias instaladas y archivos compilados.'
