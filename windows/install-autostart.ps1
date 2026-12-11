<#
  Makes Steam start with the daisywheel without the .bat:
   1. Puts an empty ".cef-enable-remote-debugging" file in the Steam folder
      (this turns the debugger on for every Steam start on Linux/Deck; on
      Windows it may or may not be honoured - see step 3).
   2. Adds -cef-enable-debugging to Steam's own "start with Windows" entry.
   3. Adds a hidden watcher to your Startup folder that injects the wheel
      whenever Steam is running with the debugger on, and starts it now.
  Undo everything with uninstall-autostart.ps1.
#>
$ErrorActionPreference = 'Stop'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$state = Join-Path $here 'autostart-backup.txt'

$steamExe = (Get-ItemProperty -Path 'HKCU:\Software\Valve\Steam' -Name SteamExe -ErrorAction SilentlyContinue).SteamExe
if (-not $steamExe) { throw "Couldn't find Steam in the registry." }
$steamDir = Split-Path -Parent ($steamExe -replace '/', '\')

# 1. debugger flag file
$flag = Join-Path $steamDir '.cef-enable-remote-debugging'
if (-not (Test-Path $flag)) { New-Item -ItemType File -Path $flag | Out-Null }
Write-Host "1. Created $flag"

# 2. Steam's autostart entry
$run = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'
$cur = (Get-ItemProperty -Path $run -Name Steam -ErrorAction SilentlyContinue).Steam
if ($cur) {
  if ($cur -notmatch '-cef-enable-debugging') {
    Set-Content -Path $state -Value $cur -Encoding UTF8
    Set-ItemProperty -Path $run -Name Steam -Value ($cur + ' -cef-enable-debugging')
    Write-Host "2. Steam's start-with-Windows entry now includes -cef-enable-debugging"
  } else { Write-Host "2. Steam's start-with-Windows entry already has -cef-enable-debugging" }
} else { Write-Host "2. Steam isn't set to start with Windows; skipped" }

# 3. hidden watcher at logon
$startup = [Environment]::GetFolderPath('Startup')
$vbs = Join-Path $startup 'Daisywheel watcher.vbs'
$ps1 = Join-Path $here 'inject.ps1'
$cmd = 'powershell -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File ""' + $ps1 + '"" -Watch'
Set-Content -Path $vbs -Encoding ASCII -Value ('CreateObject("WScript.Shell").Run "' + $cmd + '", 0, False')
Start-Process -FilePath 'wscript.exe' -ArgumentList ('"' + $vbs + '"')
Write-Host "3. Added and started the hidden watcher: $vbs"

Write-Host ""
Write-Host "Done. Exit Steam completely and start it the normal way to test." -ForegroundColor Green
Read-Host "Press Enter to close"
