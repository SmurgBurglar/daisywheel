# Daisywheel for Windows Steam Big Picture

Same wheel as the Steam Deck plugin, for Big Picture on Windows. There's no
Decky on Windows, so `inject.ps1` adds the wheel to Steam through Steam's
built-in Chromium debugger.

## Use

1. Exit Steam completely (Steam menu > Exit).
2. Double-click **Start Big Picture with Daisywheel.bat**.
   It starts Steam in Big Picture with debugging on, adds the wheel, and keeps
   watching so the wheel comes back if Steam restarts. Leave its window open
   (minimise it).
3. Select a text field (or press Steam + X with a controller): the daisywheel
   replaces Steam's keyboard.

Controls are the same as on the Deck: left stick or d-pad picks a petal,
X/Y/B/A type, LB backspace, RB space, hold LT numbers, hold RT capitals,
Menu = Enter, View = on-screen settings (B with the stick centred closes the keyboard).
Changes made in the on-screen settings (including the colour selector's Recent and
Favourites) are written to `daisywheel-settings.json` by the watcher within about a second,
so they are kept. The colour selector is the same as on the Deck (see the main README).

## Start automatically (no .bat each time)

Double-click **Install autostart.bat** once. It:

1. puts an empty `.cef-enable-remote-debugging` file in your Steam folder
   (turns the debugger on for every Steam start on the Deck; Windows may
   ignore it),
2. adds `-cef-enable-debugging` to Steam's own "start with Windows" entry,
3. adds a hidden watcher to your Startup folder that adds the wheel whenever
   Steam runs with the debugger on (and starts it now).

**Remove autostart.bat** undoes all three.

## Look, size and position

Edit **daisywheel-settings.json** in this folder (Notepad is fine) and save.
No Steam restart needed: the watcher checks the file every second and the
change shows straight away, even with the wheel open.

| Setting | Values |
|---|---|
| `profile` | `"match"` (colours of your Steam UI theme), `"classic"` (original daisywheel colours), `"custom"` |
| `colours` | used with `"custom"`: any of `ring`, `flower`, `petal`, `selected`, `text`, `x`, `y`, `b`, `a` as `"#rrggbb"`, e.g. `{ "ring": "#000000", "a": "#59bf40" }` |
| `active` | look while you're typing: `size` 20 to 100 (% of the largest size that fits), `posX` -100 (left) to 100 (right), `posY` -100 (top) to 100 (bottom), `opacity` 10 to 100 |
| `idleEnabled` | `true` to switch to the `idle` look when you stop typing |
| `idleAfter` | seconds without input before going idle (1 to 30) |
| `idle` | look while idle, same fields as `active` |
| `showHints` | `false` hides the LB/RB/LT/RT labels around the flower |

## Switch off / remove

From PowerShell in this folder:

```powershell
powershell -ExecutionPolicy Bypass -File .\inject.ps1 -Off      # Steam's keyboard back
powershell -ExecutionPolicy Bypass -File .\inject.ps1 -On       # wheel again
powershell -ExecutionPolicy Bypass -File .\inject.ps1 -Remove   # remove until next start
powershell -ExecutionPolicy Bypass -File .\inject.ps1 -Status   # what the wheel reports
```

Starting Steam normally (without the .bat) gives you plain Steam with no
wheel and no debugger.

## Security note

While Steam runs with `-cef-enable-debugging`, any program on this PC can
control Steam through port 8080 (localhost only, not the network). Start
Steam normally when you don't need the wheel if that matters to you.

## Files

| File | Purpose |
|---|---|
| `daisywheel-pc.js` | The wheel, built from `../daisywheel-decky/src` (`npx rollup -c rollup.pc.config.js`). |
| `inject.ps1` | Starts Steam with debugging, injects and re-injects the wheel. |
| `Install autostart.bat` / `Remove autostart.bat` | Set up / undo starting with the wheel automatically. |
| `Start Big Picture with Daisywheel.bat` | Double-click launcher for `inject.ps1 -Launch -Watch`. |

## Updates and the log

The watcher (from `Install autostart.bat` or `Start Big Picture with Daisywheel.bat`)
puts a new `daisywheel-pc.js` into the running Steam within about 5 seconds, and
applies changes to `daisywheel-settings.json` within about a second — no Steam restart.
Only one watcher runs at a time; starting a new one stops the old one.
It writes what it does to `daisywheel-watcher.log` in this folder.

## Word size, font and per-game fonts

Add any of these to `daisywheel-settings.json` (they apply live):

```json
"wordSize": 24,
"font": "dejavu",
"perGame": {
  "1376260": { "name": "Some game", "wordSize": 30, "font": "serif" }
}
```

- `wordSize`: 12–40 (default 24). The outer ring grows and shrinks with it.
- `letterSize`: 14–38 (default 24), the letters and emoji on the petals.
- `font`: `steam`, `noto`, `dejavu`, `cantarell`, `adwaita`, `serif`, `dejavuserif`, `hack`, `robotomono`
  (fonts on the Steam Deck; on Windows each falls back to a look-alike if it is not installed).
  Older names (`arial`, `georgia`, ...) still work and map to the nearest of these.
- `perGame`: settings used while that game is running, keyed by its Steam app id
  (the number in the game's store page address). Leave out `wordSize` or `font`
  to use the general one. When you open the wheel in a game, its app id and
  name are written to `daisywheel-watcher.log` (look for `"game"`).
- `desktopFloat`: `true` (default) draws the wheel in its own see-through window on
  the desktop; `false` uses Steam's keyboard window (with its box).
