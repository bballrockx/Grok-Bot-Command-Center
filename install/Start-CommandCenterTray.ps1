# Infinite Ops Command Center — system tray icon
# Lives in %LOCALAPPDATA%\InfiniteOps\CommandCenter\
# Right-click the tray icon for Open Command Center or Exit.
# To remove: run Uninstall-CommandCenter.ps1 in this folder, or see README-REMOVE.txt.

#Requires -Version 5.1
# WinForms-friendly: avoid StrictMode
$ErrorActionPreference = 'Stop'

# Single-instance: if a tray for this app is already running, exit quietly.
$mutexName = 'Local\InfiniteOpsCommandCenterTray'
$mutex = New-Object System.Threading.Mutex($false, $mutexName)
if (-not $mutex.WaitOne(0, $false)) {
    exit 0
}

Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
[System.Windows.Forms.Application]::EnableVisualStyles()

$appDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$htmlPath = Join-Path $appDir 'index.html'
$iconPath = Join-Path $appDir 'icon.ico'
$profileDir = Join-Path $appDir 'profile'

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
    $uri = [Uri]$full
    return $uri.AbsoluteUri
}

function Get-AppArguments([string]$url) {
    # Dedicated profile so Chrome/Edge remember this app window's size and position.
    $args = @(
        "--user-data-dir=$profileDir",
        "--no-first-run",
        "--no-default-browser-check"
    )
    $prefs = Join-Path $profileDir 'Default\Preferences'
    if (-not (Test-Path -LiteralPath $prefs)) {
        $args += '--window-size=1440,900'
    }
    $args += "--app=$url"
    return $args
}

function Open-CommandCenter {
    if (-not (Test-Path -LiteralPath $htmlPath)) {
        [System.Windows.Forms.MessageBox]::Show(
            "Could not find index.html in:`n$appDir",
            "Infinite Ops Command Center",
            [System.Windows.Forms.MessageBoxButtons]::OK,
            [System.Windows.Forms.MessageBoxIcon]::Error
        ) | Out-Null
        return
    }
    New-Item -ItemType Directory -Force -Path $profileDir | Out-Null
    $url = Get-FileUrl $htmlPath
    $browser = Get-BrowserPath
    if ($browser) {
        Start-Process -FilePath $browser -ArgumentList (Get-AppArguments $url)
    } else {
        Start-Process $url
    }
}

$icon = $null
if (Test-Path -LiteralPath $iconPath) {
    $icon = New-Object System.Drawing.Icon $iconPath
} else {
    $icon = [System.Drawing.SystemIcons]::Application
}

$notify = New-Object System.Windows.Forms.NotifyIcon
$notify.Icon = $icon
$notify.Text = "Infinite Ops Command Center"
$notify.Visible = $true

$menu = New-Object System.Windows.Forms.ContextMenuStrip
$openItem = New-Object System.Windows.Forms.ToolStripMenuItem "Open Command Center"
$openItem.Add_Click({ Open-CommandCenter })
$exitItem = New-Object System.Windows.Forms.ToolStripMenuItem "Exit"
$exitItem.Add_Click({
    $notify.Visible = $false
    $notify.Dispose()
    [System.Windows.Forms.Application]::Exit()
})
[void]$menu.Items.Add($openItem)
[void]$menu.Items.Add((New-Object System.Windows.Forms.ToolStripSeparator))
[void]$menu.Items.Add($exitItem)
$notify.ContextMenuStrip = $menu
$notify.Add_DoubleClick({ Open-CommandCenter })

# Keep the process alive until Exit is chosen.
[System.Windows.Forms.Application]::Run()

$notify.Visible = $false
$notify.Dispose()
try { $mutex.ReleaseMutex() } catch { }
