/**
 * keys.ts — real keyboard keys through Steam Input (the layer shown while both
 * triggers are held): F1-F12, Insert / Home / Page Up / Delete / End / Page Down,
 * and Ctrl / Shift / Alt / Win, which stay held down until the next key.
 *
 * Steam's on-screen keyboard only types text; Steam Input's virtual keyboard can
 * press keys: SteamClient.Input.ControllerKeyboardSetKeyState(key, down). Steam
 * uses it itself for "paste" (Ctrl down, V down, V up, Ctrl up). The key numbers
 * are USB HID usages, except the modifiers, which are Steam's own
 * (LAlt 100, LShift 101, LWin 102, LControl 103) — read from Steam's key list.
 */

export const KEY_CODES: Record<string, number> = {
  F1: 58, F2: 59, F3: 60, F4: 61, F5: 62, F6: 63, F7: 64, F8: 65, F9: 66, F10: 67, F11: 68, F12: 69,
  Ins: 73, Home: 74, PgUp: 75, Del: 76, End: 77, PgDn: 78, Tab: 43, Esc: 41,
  Left: 80, Up: 82, Right: 79, Down: 81, // the centre of the layer (arrow keys)
};
const CTRL = 103, WIN = 102;
/** Shortcuts on the layer: [modifier, key]. Clipboard history is Windows' Win + V. */
export const COMBOS: Record<string, [number, number]> = {
  Cut: [CTRL, 27], Copy: [CTRL, 6], Paste: [CTRL, 25],
  Clips: [WIN, 25], Undo: [CTRL, 29], Redo: [CTRL, 28],
  // Steam Input has no Menu (context-menu) key; Shift + F10 does the same in Windows.
  Menu: [101, 67],
};
export const MOD_CODES: Record<string, number> = { Ctrl: 103, Shift: 101, Alt: 100, Win: 102 };

/** The layer for both triggers: petals from the top, clockwise; each petal top, left, right, bottom. */
export const FN_LAYER: string[] = [
  "F1", "F2", "F3", "F4",
  "F5", "F6", "F7", "F8",
  "F9", "F10", "F11", "F12",
  "Ins", "Home", "PgUp", "Esc",
  "Del", "End", "PgDn", "Menu",
  "Ctrl", "Shift", "Alt", "Win", // held until the next key; Win on its own (pressed twice) opens Start
  "Cut", "Copy", "Paste", "Clips",
  "Undo", "Redo", "Tab", "", // Undo always left, Redo right; Tab on top
];

function setKey(code: number, down: boolean): void {
  try { (window as any).SteamClient?.Input?.ControllerKeyboardSetKeyState?.(code, down); }
  catch (e) { console.error("[daisywheel] ControllerKeyboardSetKeyState failed", e); }
}
/** Press and let go of a key. */
export function tapKey(code: number): void { setKey(code, true); setKey(code, false); }
/** Press a shortcut; a modifier already held (Ctrl / Shift / Alt on the wheel) stays held. */
export function pressCombo([mod, key]: [number, number], held: number[]): void {
  const hold = !held.includes(mod);
  if (hold) setKey(mod, true);
  tapKey(key);
  if (hold) setKey(mod, false);
}
/** Hold a modifier down, or let it go. */
export function holdKey(code: number, down: boolean): void { setKey(code, down); }

/**
 * With Ctrl / Shift / Alt held, typed letters, digits and editing keys are sent as
 * keys (so Ctrl+C etc. work) instead of as text. Returns the key number, or null.
 */
export function keyForText(t: string): number | null {
  if (/^[a-z]$/i.test(t)) return 4 + t.toLowerCase().charCodeAt(0) - 97;
  if (/^[1-9]$/.test(t)) return 30 + Number(t) - 1;
  if (t === "0") return 39;
  return ({ Enter: 40, Escape: 41, Backspace: 42, Tab: 43, " ": 44, ArrowRight: 79, ArrowLeft: 80, ArrowDown: 81, ArrowUp: 82 } as Record<string, number>)[t] ?? null;
}
