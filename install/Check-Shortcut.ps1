$sh = New-Object -ComObject WScript.Shell
$desktop = [Environment]::GetFolderPath('Desktop')
$lnk = Join-Path $desktop 'Infinite Ops Command Center.lnk'
if (Test-Path -LiteralPath $lnk) {
  $s = $sh.CreateShortcut($lnk)
  Write-Output ('TARGET=' + $s.TargetPath)
  Write-Output ('ARGS=' + $s.Arguments)
  Write-Output ('WORKDIR=' + $s.WorkingDirectory)
} else {
  Write-Output 'shortcut missing'
  Get-ChildItem $desktop -Filter '*.lnk' | ForEach-Object { $_.Name }
}
Write-Output '--- nested command-center-app ---'
$nested = Join-Path $env:LOCALAPPDATA 'InfiniteOps\CommandCenter\command-center-app'
if (Test-Path -LiteralPath $nested) {
  Get-ChildItem $nested -File | ForEach-Object { '{0,10}  {1}  {2}' -f $_.Length, $_.LastWriteTime.ToString('yyyy-MM-dd HH:mm'), $_.Name }
}
Write-Output '--- hashes ---'
$inst = Join-Path $env:LOCALAPPDATA 'InfiniteOps\CommandCenter\index.html'
$pkg = Join-Path $env:USERPROFILE 'Downloads\cc-app\index.html'
$paths = @($inst, $pkg) | Where-Object { Test-Path -LiteralPath $_ }
if ($paths) {
  Get-FileHash -Algorithm SHA256 $paths | ForEach-Object { $_.Hash + '  ' + $_.Path }
}
