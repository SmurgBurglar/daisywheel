# Project history (from the original chat, 10–11 Dec 2026)

A summary of what was built, what was learned and what is still open, so a new
Claude Code session can continue without the original conversation.

## Where things live (Kate's PC)
`C:\Users\User\Documents\Unsloth Studio\Projects\daisy-wheel-kb-9cfda266\sandbox\`
- `daisywheel-repo\` – this repository (clean copy).
- `daisywheel-decky\`, `daisywheel-pc\`, `deck-remote\` – the working folders used during the chat
  (same code; `deck-remote\deck-run.bat` there points at `..\daisywheel-decky\daisywheel-decky.zip`).
- `daisywheel-steam-replacement\` – the original project that was reviewed and replaced (not modified).
- Steam Deck: `deck@192.168.1.6`, SSH key login set up. Plugin folder
  `/home/deck/homebrew/plugins/daisywheel` (folder itself owned by root: copy over files, don't delete them).

## How it was developed
- Builds were made in a cloud sandbox and copied to the PC; Kate ran `deck-run.bat`
  (scp the zip, run `deck-cmd.sh` over ssh, output in `deck-out.txt`), and Decky hot-reloads the plugin.
  `deck-cmd.sh` was rewritten for each step (install / report / switch plugins off).
- Windows: `windows\inject.ps1 -Watch` (started by `Install autostart.bat` or
  `Start Big Picture with Daisywheel.bat`) re-injects `daisywheel-pc.js` when it changes and applies
  `daisywheel-settings.json` live. Read `daisywheel-watcher.log` to see what happened.
- Kate types any passwords herself (sudo on the Deck has no passwordless rule).

## Features (as requested, in order)
1. Rewrite of the broken original; reuse its DaisywheelJS look; 8 petals.
2. Key repeat while held (450 ms delay, 70 ms interval).
3. Centre circle while the stick is centred: A Space, B close (or back from emoji), X Enter, Y emoji. Monochrome icons.
4. Emoji menu: 8 Steam emoji categories (Steam's icons); Y cycles Categories > Most used > Recently used;
   LT/RT page through flowers of 32.
5. No text box, no background dimming.
6. Look settings: size, horizontal/vertical position, transparency, with separate "in use" and "idle"
   looks (idle on by default) and an idle timeout. Colours: Match Steam UI (follows the UI theme incl.
   CSS Loader themes, not the keyboard skin) / Classic / Custom.
7. D-pad = arrow keys (moves the text cursor). (Briefly changed to pick petals by mistake; reverted.)
8. Word prediction: 8 words around the inside of the outer ring, lined up with petals; also next-word
   suggestions before a letter is typed (learns word pairs, stored in localStorage `daisywheel.nextWords`).
   RB tap = top word; hold RB + point the left stick = pick another. RB = Space when there are no words.
9. Shoulder labels curve along the ring (LB/RB above, LT/RT below); option to hide them.
10. Outside Big Picture (Windows desktop) Steam + X opens Steam's own small keyboard window, which
    Windows draws with a box, tint and ×. The wheel now opens its own see-through always-on-top window
    and moves Steam's off-screen (`floatWindow.ts`, setting `desktopFloat`). Untested.
11. Word size (ring grows with it), font choice, per-game word size/font (keyed by Steam app id).
12. Live preview of the wheel while the Decky plugin menu is open (setting `showPreview`).

## Hard lessons (see also CLAUDE.md)
- `useControllerAxesFeed` / `StartControllerStateFlow` / `SetCalibratingIndex` froze all controller input on the Deck until reboot.
- 0.11.1 froze Steam's UI at boot on the Deck: the jsx-runtime search required every webpack module that
  mentioned `jsxs` (thousands). Fixed in 0.11.2 (only the module cache, or one precisely-matched module).
- TabMaster (another Decky plugin) independently froze the Deck the same night; it is switched off in
  `~/homebrew/settings/loader.json` -> `disabled_plugins`. Diagnosis method that worked: check whether
  SharedJSContext answers a CDP `Runtime.evaluate` on 127.0.0.1:8080, then switch plugins off via
  `disabled_plugins` and restart.
- Windows Steam doesn't expose the webpack module cache (`req.c`); use the factories (`req.m`) carefully.

## Status at hand-over (0.11.2)
- Windows: working in Big Picture and in games (no box). Settings apply live.
- Deck: 0.11.2 built but NOT yet confirmed. Last state: Daisywheel and TabMaster switched off in Decky.
  Next test: install 0.11.2, switch Daisywheel on from Decky settings (no reboot), open the keyboard,
  press each d-pad direction and the left stick, then read the plugin log for `input message:` lines
  to see whether the d-pad arrives as DPAD (4-7) or LEFTSTICK (20-23) actions while the keyboard is open.
  Only then test a restart with it on.
- Right stick: never seen to send anything (analog actions 47/49); hold RB + left stick is the workaround.

## 0.17.0 (12 Dec)
- Function layer (both triggers): F1-F12, Esc, Ins/Home/PgUp/Del/End/PgDn, Menu (Shift+F10), Tab,
  Cut/Copy/Paste/Clips/Undo/Redo as icons, arrow keys in the centre; Ctrl/Shift/Alt/Win are held
  until the next key. Keys go through `SteamClient.Input.ControllerKeyboardSetKeyState` (USB HID codes).
- Letter order (capture four buttons), separate Letter size, corrections for the word the cursor is in
  (PC: the watcher reads the text around the caret with UI Automation), messages in the Close label's
  place, Reset to defaults (hold A 5 s), coloured face-button icons.
- Holding B: Steam's "Keyboard" action set (controller_base/basicui*.vdf) binds B with a `release`
  activator, so B arrives only when let go. Switching action set while the keyboard is open kills
  keyboard input. Fix: change that activator to `Full_Press` (main.py `_repair_steam_b`, at plugin
  load). Steam checks the SIZE of controller_base files at every start and restores changed ones, so the
  edit must keep the file size (3 tabs of indentation are dropped). A first attempt that wrote stray
  backslashes corrupted the file and stopped all input on the Deck. The PC watcher's version
  (`Repair-SteamB`) is switched off and still changes the size; not yet confirmed working on the Deck.
- Deck: all other Decky plugins were switched off while testing (old list in
  ~/homebrew/settings/loader.json.before-daisywheel-only).
