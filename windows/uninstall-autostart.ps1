# Undoes install-autostart.ps1.
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$state = Join-Path $here 'autostart-backup.txt'
$steamExe = (Get-ItemProperty -Path 'HKCU:\Software\Valve\Steam' -Name SteamExe -ErrorAction SilentlyContinue).SteamExe
if ($steamExe) {
  $flag = Join-Path (Split-Path -Parent ($steamExe -replace '/', '\')) '.cef-enable-remote-debugging'
  if (Test-Path $flag) { Remove-Item $flag; Write-Host "Removed $flag" }
}
$run = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'
if (Test-Path $state) {
  Set-ItemProperty -Path $run -Name Steam -Value ((Get-Content -Raw $state).Trim())
  Remove-Item $state
  Write-Host "Restored Steam's start-with-Windows entry"
}
$vbs = Join-Path ([Environment]::GetFolderPath('Startup')) 'Daisywheel watcher.vbs'
if (Test-Path $vbs) { Remove-Item $vbs; Write-Host "Removed the startup watcher" }
Get-CimInstance Win32_Process -Filter "Name='powershell.exe'" | Where-Object { $_.CommandLine -match 'inject\.ps1' -and $_.CommandLine -match '-Watch' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force; Write-Host "Stopped watcher (pid $($_.ProcessId))" }
Write-Host "Done. Restart Steam to clear the wheel and the debugger." -ForegroundColor Green
Read-Host "Press Enter to close"
