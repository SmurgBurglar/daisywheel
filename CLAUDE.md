# Notes for Claude Code

Daisywheel replaces Steam's controller on-screen keyboard. Read README.md first, then
docs/HISTORY.md (what was built, what broke, and the current status / next test).

## How it hooks Steam
- Steam's keyboard React class (in `virtualkeyboard.js`; has `OnGamepadButtonDown` and
  `StartControllerInputWatchdogTimer` on its prototype) gets its `prototype.render` patched
  to render `WheelSurface` (`decky/src/steamHooks.ts`). Found via the jsx runtime or by
  walking React fibers down from the element with id `virtual keyboard`.
- Typing: `VirtualKeyboardManager.HandleVirtualKeyDown(key)` (text, "Backspace", "Enter", "ArrowUp"...).
- Buttons: the `Focusable` anchor's `onButtonDown/Up` (GamepadButton ids). Directions and
  releases: `SteamClient.Input.RegisterForControllerInputMessages` (action ids: DPAD 4-7,
  LEFTSTICK 20-23).
- Windows: `windows/inject.ps1` injects `daisywheel-pc.js` into Steam's SharedJSContext
  through the CEF debugger (Steam started with `-cef-enable-debugging`, port 8080);
  `pcShim.ts` provides SP_REACT / SP_JSX / DFL there. The watcher re-injects when the
  bundle changes and applies `daisywheel-settings.json` live; it logs to `daisywheel-watcher.log`.

## Do NOT
- Use `useControllerAxesFeed`, `StartControllerStateFlow` or `SetCalibratingIndex`:
  they froze ALL controller input on the Deck until a reboot.
- Load (require) Steam webpack modules Steam hasn't loaded itself, or scan-and-require
  every module that mentions `jsxs`: that froze Steam's UI at boot on the Deck (0.11.1).
  Only use the module cache (`req.c`), or require one module identified precisely.
- Assume a freeze is the wheel: TabMaster (another Decky plugin) also froze this Deck.
  Decky can switch plugins off in `~/homebrew/settings/loader.json` -> `disabled_plugins`.

## Open items
- Right-stick word picking: analog messages (actions 47/49) don't seem to arrive;
  hold RB + left stick works instead.
- On the Deck the d-pad arrives as left-stick actions (20-23) while the keyboard is open:
  confirmed 11 Dec with a probe (no DPAD 4-7 messages, navigator.getGamepads() sees no pads).
  Steam's own action->button map only has LEFTSTICK -> DIR_*. Arrow keys are on the LT layer instead.
- Desktop (outside Big Picture) uses its own see-through window (`floatWindow.ts`); untested.
