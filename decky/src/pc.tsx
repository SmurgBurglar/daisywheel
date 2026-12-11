/**
 * pc.tsx — Windows Steam Big Picture entry. Injected into Steam's
 * SharedJSContext over the CEF debugger by inject.ps1. Same wheel and hook as
 * the Deck plugin, without Decky.
 *
 * Control from the injector (or the CEF console):
 *   window.__daisywheelPC.setEnabled(false|true)   // Steam's keyboard / wheel
 *   window.__daisywheelPC.uninstall()              // remove completely
 */
import "./pcShim";
import { hookStatus, installHooks, setWheelEnabled, uninstallHooks } from "./steamHooks";
import { lastErrors } from "./errors";
import { wheelDiag } from "./diag";
import { currentGame } from "./currentGame";
import { getSettings, loadSettings, Settings } from "./settings";

const w = window as any;
const KEY = "daisywheel.enabled";

if (w.__daisywheelPC) {
  try { w.__daisywheelPC.uninstall(); } catch { /* ignore */ }
}
installHooks();
let on = true;
try { on = localStorage.getItem(KEY) !== "false"; } catch { /* ignore */ }
setWheelEnabled(on);
if (w.__daisywheelPCSettings) loadSettings(w.__daisywheelPCSettings);

w.__daisywheelPC = {
  version: "0.10.0-pc",
  /** What is drawn behind the wheel (only while it is open). */
  diag() { return wheelDiag(); },
  /** The running game (its app id is the key for per-game fonts in the settings file). */
  game() { return currentGame(); },
  setEnabled(v: boolean) {
    setWheelEnabled(v);
    try { localStorage.setItem(KEY, String(v)); } catch { /* ignore */ }
    return v;
  },
  /** Settings from daisywheel-settings.json (sent by inject.ps1). */
  applySettings(s: Partial<Settings>) {
    loadSettings(s);
    return getSettings();
  },
  status() {
    return { ...hookStatus, enabled: on, errors: [...lastErrors] };
  },
  uninstall() {
    uninstallHooks();
    delete w.__daisywheelPC;
  },
};
console.log("[daisywheel] PC build injected");
