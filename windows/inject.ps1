<#
  Daisywheel for Windows Steam Big Picture.
  Injects daisywheel-pc.js into Steam's SharedJSContext through Steam's CEF
  debugger (http://127.0.0.1:8080). Steam must be started with -cef-enable-debugging.

  .\inject.ps1 -Launch -Watch   start Steam (Big Picture, debugging on) if needed, keep the wheel injected
  .\inject.ps1                  inject once
  .\inject.ps1 -Off / -On       switch back to Steam's keyboard / to the wheel
  .\inject.ps1 -Remove          remove the wheel until next injection
  .\inject.ps1 -Status          show what the wheel reports
#>
param([switch]$Launch, [switch]$Watch, [switch]$Off, [switch]$On, [switch]$Remove, [switch]$Status, [int]$Port = 8080)
$ErrorActionPreference = 'Stop'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$bundlePath = Join-Path $here 'daisywheel-pc.js'
$settingsPath = Join-Path $here 'daisywheel-settings.json'
$logPath = Join-Path $here 'daisywheel-watcher.log'
$script:settingsStamp = $null
$script:bundleStamp = $null
$script:lastDiag = ''

# The watcher usually runs hidden, so it also writes what it does to daisywheel-watcher.log.
function Log([string]$line) {
  Write-Host "[daisywheel] $line"
  try {
    if ((Test-Path $logPath) -and (Get-Item $logPath).Length -gt 1MB) { Move-Item -Force $logPath "$logPath.old" }
    Add-Content -Path $logPath -Encoding UTF8 -Value ("{0:yyyy-MM-dd HH:mm:ss} {1}" -f (Get-Date), $line)
  } catch {}
}

function Get-SettingsJson {
  if (-not (Test-Path $settingsPath)) { return 'null' }
  try { $raw = Get-Content -Raw -Encoding UTF8 $settingsPath; $null = $raw | ConvertFrom-Json; return $raw } catch { Log "daisywheel-settings.json isn't valid JSON; ignoring it"; return 'null' }
}

# Re-send the settings file when it has changed since we last sent it.
function Sync-Settings($target) {
  if (-not (Test-Path $settingsPath)) { return }
  $stamp = (Get-Item $settingsPath).LastWriteTimeUtc.Ticks
  if ($stamp -eq $script:settingsStamp) { return }
  $json = Get-SettingsJson
  $res = Invoke-Js $target.webSocketDebuggerUrl "window.__daisywheelPC ? JSON.stringify(window.__daisywheelPC.applySettings($json)) : 'not installed'"
  if ($res -ne 'not installed') { $script:settingsStamp = $stamp; Log "settings applied: $res" }
}

function Get-Target {
  try {
    $t = Invoke-RestMethod -Uri "http://127.0.0.1:$Port/json" -TimeoutSec 3
    return $t | Where-Object { $_.title -eq 'SharedJSContext' } | Select-Object -First 1
  } catch { return $null }
}

function Invoke-Js([string]$wsUrl, [string]$expr) {
  $ws = New-Object System.Net.WebSockets.ClientWebSocket
  $ct = [Threading.CancellationToken]::None
  $ws.ConnectAsync([Uri]$wsUrl, $ct).Wait()
  try {
    $msg = @{ id = 1; method = 'Runtime.evaluate'; params = @{ expression = $expr; returnByValue = $true; awaitPromise = $false } } | ConvertTo-Json -Depth 5 -Compress
    $bytes = [Text.Encoding]::UTF8.GetBytes($msg)
    $ws.SendAsync([ArraySegment[byte]]::new($bytes), [Net.WebSockets.WebSocketMessageType]::Text, $true, $ct).Wait()
    $buf = New-Object byte[] 65536
    $ms = New-Object IO.MemoryStream
    do {
      $r = $ws.ReceiveAsync([ArraySegment[byte]]::new($buf), $ct).Result
      $ms.Write($buf, 0, $r.Count)
    } while (-not $r.EndOfMessage)
    $resp = [Text.Encoding]::UTF8.GetString($ms.ToArray()) | ConvertFrom-Json
    if ($resp.result.exceptionDetails) { return "ERROR: " + $resp.result.exceptionDetails.exception.description }
    return $resp.result.result.value
  } finally {
    try { $ws.CloseAsync([Net.WebSockets.WebSocketCloseStatus]::NormalClosure, '', $ct).Wait() } catch {}
  }
}

function Inject($target) {
  $bundle = Get-Content -Raw -Encoding UTF8 $bundlePath
  $settingsJson = Get-SettingsJson
  $script:settingsStamp = if (Test-Path $settingsPath) { (Get-Item $settingsPath).LastWriteTimeUtc.Ticks } else { $null }
  $script:bundleStamp = (Get-Item $bundlePath).LastWriteTimeUtc.Ticks
  $expr = "(function(){`nwindow.__daisywheelPCSettings = $settingsJson;`n$bundle`n;return JSON.stringify(window.__daisywheelPC ? window.__daisywheelPC.status() : 'not installed');})()"
  $res = Invoke-Js $target.webSocketDebuggerUrl $expr
  Log "injected: $res"
}

# One pass of the watcher: (re)inject when Steam restarted or daisywheel-pc.js was
# updated, send changed settings, and note what is drawn behind the wheel when it opens.
function Watch-Step($target, [int]$tick) {
  if ($tick % 5 -eq 0) {
    $state = Invoke-Js $target.webSocketDebuggerUrl "typeof window.__daisywheelPC"
    if ($state -eq 'undefined') { Start-Sleep -Seconds 3; Inject $target; return }
    if ((Get-Item $bundlePath).LastWriteTimeUtc.Ticks -ne $script:bundleStamp) { Log "daisywheel-pc.js changed; updating"; Inject $target; return }
  }
  Sync-Settings $target
  if ($tick % 3 -eq 0) {
    $d = Invoke-Js $target.webSocketDebuggerUrl "window.__daisywheelPC && window.__daisywheelPC.diag ? JSON.stringify(window.__daisywheelPC.diag()) : ''"
    if ($d -and $d -ne '"wheel not open"' -and $d -ne $script:lastDiag) { $script:lastDiag = $d; Log "wheel open, behind it: $d" }
  }
}

# Only one watcher at a time: stop older ones (they may be running old code).
function Stop-OtherWatchers {
  try {
    Get-CimInstance Win32_Process -Filter "Name='powershell.exe' OR Name='pwsh.exe'" |
      Where-Object { $_.ProcessId -ne $PID -and $_.CommandLine -match 'inject\.ps1' -and $_.CommandLine -match '-Watch' } |
      ForEach-Object { Log "stopping older watcher (process $($_.ProcessId))"; Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
  } catch {}
}

if ($Launch -and -not (Get-Target)) {
  if (Get-Process -Name steam -ErrorAction SilentlyContinue) {
    Write-Host "Steam is already running without debugging. Exit Steam completely (Steam menu > Exit), then run this again." -ForegroundColor Yellow
    Read-Host "Press Enter to close"; exit 1
  }
  $steamExe = (Get-ItemProperty -Path 'HKCU:\Software\Valve\Steam' -Name SteamExe -ErrorAction SilentlyContinue).SteamExe
  if (-not $steamExe) { $steamExe = "${env:ProgramFiles(x86)}\Steam\steam.exe" }
  Write-Host "Starting Steam in Big Picture with debugging on: $steamExe"
  Start-Process -FilePath $steamExe -ArgumentList '-cef-enable-debugging', '-bigpicture'
}

# In watch mode without -Launch (e.g. started at logon) just wait for Steam quietly.
if ($Watch) { Stop-OtherWatchers; Log "watcher started" }
if ($Watch -and -not $Launch) {
  Write-Host "Watching for Steam with debugging on; the wheel is added whenever Steam starts."
  $tick = 0
  while ($true) {
    # Every second: send the settings file if it changed (cheap: only a file timestamp check).
    # Every 5 seconds: make sure the wheel is still in Steam (re-add after Steam restarts).
    $target = Get-Target
    if ($target) {
      try {
        Watch-Step $target $tick
      } catch { Log "watcher error: $($_.Exception.Message)" }
    }
    $tick++
    Start-Sleep -Seconds 1
  }
}

$target = $null
for ($i = 0; $i -lt 90 -and -not $target; $i++) {
  $target = Get-Target
  if (-not $target) { if ($i -eq 0) { Write-Host "Waiting for Steam's debugger on port $Port..." }; Start-Sleep -Seconds 2 }
}
if (-not $target) {
  Write-Host "Steam's debugger isn't reachable on port $Port. Start Steam with -cef-enable-debugging (or run with -Launch)." -ForegroundColor Red
  Read-Host "Press Enter to close"; exit 1
}

if ($Off)    { Write-Host (Invoke-Js $target.webSocketDebuggerUrl "window.__daisywheelPC ? String(window.__daisywheelPC.setEnabled(false)) : 'not installed'"); exit }
if ($On)     { Write-Host (Invoke-Js $target.webSocketDebuggerUrl "window.__daisywheelPC ? String(window.__daisywheelPC.setEnabled(true)) : 'not installed'"); exit }
if ($Remove) { Write-Host (Invoke-Js $target.webSocketDebuggerUrl "window.__daisywheelPC ? (window.__daisywheelPC.uninstall(), 'removed') : 'not installed'"); exit }
if ($Status) { Write-Host (Invoke-Js $target.webSocketDebuggerUrl "JSON.stringify(window.__daisywheelPC ? window.__daisywheelPC.status() : 'not installed')"); exit }

if (-not $Watch) { Inject $target; exit }

Write-Host "Watching Steam; the wheel is re-added whenever Steam restarts. Close this window to stop."
$tick = 0
while ($true) {
  $target = Get-Target
  if ($target) {
    try {
      Watch-Step $target $tick
    } catch { Log "watcher error: $($_.Exception.Message)" }
  }
  $tick++
  Start-Sleep -Seconds 1
}
