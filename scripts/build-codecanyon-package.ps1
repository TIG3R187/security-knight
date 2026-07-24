param(
  [string]$OutDir = "codecanyon_package"
)

$root = Resolve-Path (Join-Path $PSScriptRoot "..")
$target = Join-Path $root $OutDir

if (Test-Path $target) {
  Remove-Item -Recurse -Force $target
}

New-Item -ItemType Directory -Force -Path $target | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $target "Documentation") | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $target "Source_Code") | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $target "Licensing") | Out-Null

Copy-Item -Path (Join-Path $root "codecanyon/Documentation/index.html") -Destination (Join-Path $target "Documentation/index.html") -Force
Copy-Item -Path (Join-Path $root "codecanyon/Licensing/ENVATO_LICENSE.txt") -Destination (Join-Path $target "Licensing/ENVATO_LICENSE.txt") -Force

$excludes = @(
  ".git",
  "node_modules",
  "tmp",
  ".env",
  "codecanyon_package"
)

$source = Join-Path $root "."
robocopy $source (Join-Path $target "Source_Code") /E /XD $excludes | Out-Null

Write-Host "Created CodeCanyon package at $target"
