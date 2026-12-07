' Infinite Ops Command Center — hidden launcher for the system tray icon.
' Starts Start-CommandCenterTray.ps1 with no PowerShell window.
Option Explicit
Dim sh, fso, dir, ps1, cmd
Set fso = CreateObject("Scripting.FileSystemObject")
dir = fso.GetParentFolderName(WScript.ScriptFullName)
ps1 = dir & "\Start-CommandCenterTray.ps1"
Set sh = CreateObject("WScript.Shell")
cmd = "powershell.exe -NoProfile -STA -WindowStyle Hidden -ExecutionPolicy Bypass -File """ & ps1 & """"
sh.Run cmd, 0, False
