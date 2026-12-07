# Infinite Ops Command Center — uninstall (user-level only, no admin required)
# Stops the tray icon, removes the desktop and Startup shortcuts, and deletes this folder
# (including the Chrome/Edge app profile used to remember window size).
#Requires -Version 5.1
$ErrorActionPreference = 'Continue'

$appDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$desktop = [Environment]::GetFolderPath('Desktop')
$startup = [Environment]::GetFolderPath('Startup')
$desktopLnk = Join-Path $desktop 'Infinite Ops Command Center.lnk'
$startupLnk = Join-Path $startup 'Infinite Ops Command Center Tray.lnk'

# Stop tray processes that were started from this folder
Get-CimInstance Win32_Process -Filter "Name = 'powershell.exe'" -ErrorAction SilentlyContinue |
    Where-Object { $_.CommandLine -and $_.CommandLine -like "*Start-CommandCenterTray.ps1*" } |
    ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }

Start-Sleep -Milliseconds 400

foreach ($p in @($desktopLnk, $startupLnk)) {
    if (Test-Path -LiteralPath $p) {
        Remove-Item -LiteralPath $p -Force
        Write-Host "Removed $p"
    }
}

$parent = Split-Path -Parent $appDir
Set-Location $env:USERPROFILE
if (Test-Path -LiteralPath $appDir) {
    Remove-Item -LiteralPath $appDir -Recurse -Force
    Write-Host "Removed $appDir"
}
# Remove parent InfiniteOps folder only if it is now empty
if ((Test-Path -LiteralPath $parent) -and -not (Get-ChildItem -LiteralPath $parent -Force -ErrorAction SilentlyContinue)) {
    Remove-Item -LiteralPath $parent -Force
    Write-Host "Removed empty $parent"
}
Write-Host "Infinite Ops Command Center has been removed."
