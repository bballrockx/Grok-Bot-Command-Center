# Infinite Ops Command Center — per-user install / update
# No administrator rights, no registry changes.
# Copies files into %LOCALAPPDATA%\InfiniteOps\CommandCenter\,
# creates the desktop and Startup shortcuts, and starts the tray icon.
# Re-run after unzipping a new bundle to update files without wiping the
# saved window-size profile.

#Requires -Version 5.1
$ErrorActionPreference = 'Stop'

$srcDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$appDir = Join-Path $env:LOCALAPPDATA 'InfiniteOps\CommandCenter'
$desktop = [Environment]::GetFolderPath('Desktop')
$startup = [Environment]::GetFolderPath('Startup')
$desktopLnk = Join-Path $desktop 'Infinite Ops Command Center.lnk'
$startupLnk = Join-Path $startup 'Infinite Ops Command Center Tray.lnk'
$iconPath = Join-Path $appDir 'icon.ico'
$htmlPath = Join-Path $appDir 'index.html'
$profileDir = Join-Path $appDir 'profile'
$vbsPath = Join-Path $appDir 'Start-CommandCenterTray.vbs'

$copyNames = @(
    'index.html',
    'status.json',
    'status.js',
    'three-bundle.js',
    'earth-hi.js',
    'icon.ico',
    'Start-CommandCenterTray.ps1',
    'Start-CommandCenterTray.vbs',
    'Uninstall-CommandCenter.ps1',
    'Install-CommandCenter.ps1',
    'README-REMOVE.txt'
)

function Get-BrowserPath {
    $candidates = @(
        "$env:PROGRAMFILES\Google\Chrome\Application\chrome.exe",
        "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
        "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe",
        "$env:PROGRAMFILES\Microsoft\Edge\Application\msedge.exe",
        "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe",
        "$env:LOCALAPPDATA\Microsoft\Edge\Application\msedge.exe"
    )
    foreach ($c in $candidates) {
        if ($c -and (Test-Path -LiteralPath $c)) { return $c }
    }
    return $null
}

function Get-FileUrl([string]$path) {
    $full = (Resolve-Path -LiteralPath $path).Path
    return ([Uri]$full).AbsoluteUri
}

function Get-AppArgumentString([string]$url) {
    $parts = @(
        "--user-data-dir=`"$profileDir`"",
        "--no-first-run",
        "--no-default-browser-check"
    )
    $prefs = Join-Path $profileDir 'Default\Preferences'
    if (-not (Test-Path -LiteralPath $prefs)) {
        $parts += '--window-size=1440,900'
    }
    $parts += "--app=$url"
    return ($parts -join ' ')
}

function Stop-Tray {
    Get-CimInstance Win32_Process -Filter "Name = 'powershell.exe'" -ErrorAction SilentlyContinue |
        Where-Object { $_.CommandLine -and $_.CommandLine -like "*Start-CommandCenterTray.ps1*" } |
        ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
}

New-Item -ItemType Directory -Force -Path $appDir | Out-Null
New-Item -ItemType Directory -Force -Path $profileDir | Out-Null

# Copy payload into the install folder (skip if already running from there).
$srcFull = (Resolve-Path -LiteralPath $srcDir).Path
$dstFull = (Resolve-Path -LiteralPath $appDir).Path
if ($srcFull.TrimEnd('\') -ne $dstFull.TrimEnd('\')) {
    foreach ($name in $copyNames) {
        $from = Join-Path $srcDir $name
        if (Test-Path -LiteralPath $from) {
            Copy-Item -LiteralPath $from -Destination (Join-Path $appDir $name) -Force
            Write-Host "Updated $name"
        }
    }
} else {
    Write-Host "Install files already in $appDir"
}

if (-not (Test-Path -LiteralPath $htmlPath)) {
    throw "index.html is missing from $appDir. Unzip the bundle first, then re-run this script."
}

# Recreate shortcuts so a re-run picks up the dedicated browser profile.
$wsh = New-Object -ComObject WScript.Shell
$browser = Get-BrowserPath

$desk = $wsh.CreateShortcut($desktopLnk)
if ($browser) {
    $desk.TargetPath = $browser
    $desk.Arguments = Get-AppArgumentString (Get-FileUrl $htmlPath)
} else {
    $desk.TargetPath = $htmlPath
    $desk.Arguments = ''
}
$desk.WorkingDirectory = $appDir
$desk.WindowStyle = 1
$desk.Description = 'Infinite Ops Command Center'
if (Test-Path -LiteralPath $iconPath) { $desk.IconLocation = $iconPath }
$desk.Save()
Write-Host "Shortcut: $desktopLnk"

$start = $wsh.CreateShortcut($startupLnk)
$start.TargetPath = Join-Path $env:SystemRoot 'System32\wscript.exe'
$start.Arguments = "`"$vbsPath`""
$start.WorkingDirectory = $appDir
$start.WindowStyle = 7
$start.Description = 'Infinite Ops Command Center tray icon'
if (Test-Path -LiteralPath $iconPath) { $start.IconLocation = $iconPath }
$start.Save()
Write-Host "Shortcut: $startupLnk"

Stop-Tray
Start-Sleep -Milliseconds 400
Start-Process -FilePath (Join-Path $env:SystemRoot 'System32\wscript.exe') -ArgumentList "`"$vbsPath`""
Write-Host "Started tray icon."
Write-Host "Infinite Ops Command Center is installed in $appDir"
Write-Host "The profile folder (window size/position) is $profileDir and is kept on updates."
