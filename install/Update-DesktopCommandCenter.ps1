$ErrorActionPreference = 'Stop'
$src = Join-Path $env:LOCALAPPDATA 'InfiniteOps\CommandCenter'
$bak = Join-Path $env:LOCALAPPDATA 'InfiniteOps\CommandCenter-backup'
$zip = Join-Path $env:USERPROFILE 'Downloads\command-center-app.zip'
$dest = Join-Path $env:USERPROFILE 'Downloads\cc-app'

Write-Output '=== InfiniteOps ==='
$ops = Join-Path $env:LOCALAPPDATA 'InfiniteOps'
if (Test-Path -LiteralPath $ops) {
  Get-ChildItem $ops | ForEach-Object { '{0}  {1}' -f $_.Mode, $_.Name }
}

Write-Output '=== installed before ==='
Get-ChildItem $src -File | ForEach-Object { '{0,10}  {1}  {2}' -f $_.Length, $_.LastWriteTime.ToString('yyyy-MM-dd HH:mm'), $_.Name }

if (-not (Test-Path -LiteralPath $bak)) {
  New-Item -ItemType Directory -Force -Path $bak | Out-Null
}
Get-ChildItem $src -File | Copy-Item -Destination $bak -Force
Write-Output '=== backup ==='
Get-ChildItem $bak -File | ForEach-Object { '{0,10}  {1}' -f $_.Length, $_.Name }

if (Test-Path -LiteralPath $dest) { Remove-Item -LiteralPath $dest -Recurse -Force }
Expand-Archive -Path $zip -DestinationPath $dest -Force
Write-Output '=== extracted ==='
Get-ChildItem $dest -File | ForEach-Object { '{0,10}  {1}' -f $_.Length, $_.Name }
