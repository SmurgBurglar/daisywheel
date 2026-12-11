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

# Steam's controller layout for its keyboard ("Keyboard" action set in controller_base\basicui*.vdf)
# fires B only when it's let go, so holding B can't repeat. Make it fire on press, like every other
# set. Keeps a .daisywheel-backup copy of each file; redone after Steam updates replace the files.
# Steam reads the change when it next starts.
# OFF: this stopped all controller input on the Deck after a restart; not called.
function Repair-SteamB {
  try {
    $steamDir = (Get-ItemProperty -Path 'HKCU:\Software\Valve\Steam' -Name SteamPath -ErrorAction SilentlyContinue).SteamPath
    if (-not $steamDir) { return }
    $pattern = '("button_b"\s*\{\s*"activators"\s*\{\s*)"release"(\s*\{\s*"bindings"\s*\{\s*"binding"\s*"game_action Keyboard B, Back")'
    foreach ($f in Get-ChildItem -Path (Join-Path $steamDir 'controller_base') -Filter 'basicui*.vdf' -ErrorAction SilentlyContinue) {
      $text = [IO.File]::ReadAllText($f.FullName)
      if ($text -notmatch $pattern) { continue }
      $backup = "$($f.FullName).daisywheel-backup"
      [IO.File]::WriteAllText($backup, $text)
      [IO.File]::WriteAllText($f.FullName, [regex]::Replace($text, $pattern, '$1"Full_Press"$2'))
      Log "Steam's keyboard layout ($($f.Name)): B now fires on press (restart Steam to use it; backup: $($f.Name).daisywheel-backup)"
    }
  } catch { Log "couldn't change Steam's keyboard layout for B: $($_.Exception.Message)" }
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

# Save changes made on the wheel itself (colours, recent / favourite colours...) to the settings file.
function Save-WheelSettings($target) {
  $json = Invoke-Js $target.webSocketDebuggerUrl "window.__daisywheelPC && window.__daisywheelPC.takeSettings ? window.__daisywheelPC.takeSettings() : ''"
  if (-not $json -or $json.StartsWith('ERROR')) { return }
  try {
    $null = $json | ConvertFrom-Json
    [IO.File]::WriteAllText($settingsPath, $json, (New-Object Text.UTF8Encoding $false))
    $script:settingsStamp = (Get-Item $settingsPath).LastWriteTimeUtc.Ticks
    Log "settings changed on the wheel; saved"
  } catch { Log "couldn't save the wheel's settings: $($_.Exception.Message)" }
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
  Save-WheelSettings $target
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

# The wheel's window goes over everything, the taskbar included. Windows puts the
# taskbar back on top when it shows (e.g. set to auto-hide), so while the wheel is
# showing it's raised again four times a second. SWP_NOACTIVATE: focus isn't taken.
try {
  Add-Type -Namespace DW -Name Top -MemberDefinition @"
public delegate bool EnumProc(System.IntPtr h, System.IntPtr p);
[System.Runtime.InteropServices.DllImport("user32.dll")] static extern bool EnumWindows(EnumProc cb, System.IntPtr p);
[System.Runtime.InteropServices.DllImport("user32.dll", CharSet = System.Runtime.InteropServices.CharSet.Unicode)] static extern int GetWindowText(System.IntPtr h, System.Text.StringBuilder s, int n);
[System.Runtime.InteropServices.DllImport("user32.dll")] static extern bool IsWindowVisible(System.IntPtr h);
[System.Runtime.InteropServices.DllImport("user32.dll")] static extern bool IsWindow(System.IntPtr h);
[System.Runtime.InteropServices.DllImport("user32.dll")] static extern bool SetWindowPos(System.IntPtr h, System.IntPtr after, int x, int y, int cx, int cy, uint flags);
static System.IntPtr wheel = System.IntPtr.Zero;
static int sinceSearch = 0;
public static void Raise() {
  if (wheel == System.IntPtr.Zero || !IsWindow(wheel)) {
    if (sinceSearch++ % 8 != 0) return; // look for the window every 2 s, not every time
    wheel = System.IntPtr.Zero;
    EnumWindows((h, p) => {
      var sb = new System.Text.StringBuilder(64);
      GetWindowText(h, sb, 64);
      if (sb.ToString() == "Daisywheel") { wheel = h; return false; }
      return true;
    }, System.IntPtr.Zero);
    if (wheel == System.IntPtr.Zero) return;
  }
  // HWND_TOPMOST; SWP_NOSIZE | SWP_NOMOVE | SWP_NOACTIVATE | SWP_NOOWNERZORDER
  if (IsWindowVisible(wheel)) SetWindowPos(wheel, new System.IntPtr(-1), 0, 0, 0, 0, 0x0001 | 0x0002 | 0x0010 | 0x0200);
}
public static bool Shown() { return wheel != System.IntPtr.Zero && IsWindow(wheel) && IsWindowVisible(wheel); }
"@
} catch { }
# The text around the text cursor in the focused program, through UI Automation (what
# screen readers use), so the wheel can offer corrections for the word the cursor is in.
# Only read while the wheel is showing. Returns before + [char]1 + after, or "".
try {
  Add-Type -ReferencedAssemblies UIAutomationClient, UIAutomationTypes -TypeDefinition @"
using System; using System.Windows.Automation; using System.Windows.Automation.Text;
namespace DW { public static class Caret {
  public static string Around() {
    try {
      var el = AutomationElement.FocusedElement; if (el == null) return "";
      object p; if (!el.TryGetCurrentPattern(TextPattern.Pattern, out p)) return "";
      var sel = ((TextPattern)p).GetSelection(); if (sel.Length == 0) return "";
      var c = sel[0];
      if (c.CompareEndpoints(TextPatternRangeEndpoint.Start, c, TextPatternRangeEndpoint.End) != 0) return ""; // text selected
      var b = c.Clone(); b.MoveEndpointByUnit(TextPatternRangeEndpoint.Start, TextUnit.Character, -40);
      var a = c.Clone(); a.MoveEndpointByUnit(TextPatternRangeEndpoint.End, TextUnit.Character, 40);
      return b.GetText(-1) + "\u0001" + a.GetText(-1);
    } catch { return ""; }
  }
} }
"@
} catch { }
$script:lastCaret = $null
function Send-Caret {
  if (-not $target) { return }
  $around = ""
  try { if ([DW.Top]::Shown()) { $around = [DW.Caret]::Around() } } catch { return }
  if ($around -eq $script:lastCaret) { return }
  $script:lastCaret = $around
  $parts = $around -split [char]1, 2
  $json = ConvertTo-Json -Compress @([string]$parts[0], [string]$(if ($parts.Count -gt 1) { $parts[1] } else { "" }))
  try { Invoke-Js $target.webSocketDebuggerUrl "window.__daisywheelPC && window.__daisywheelPC.caret && window.__daisywheelPC.caret(...$json)" | Out-Null } catch { }
}
function Wait-Second {
  for ($k = 0; $k -lt 4; $k++) {
    try { [DW.Top]::Raise() } catch { }
    Send-Caret
    Start-Sleep -Milliseconds 250
  }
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
    Wait-Second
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
  Wait-Second
}
