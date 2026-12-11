/**
 * floatWindow.ts — outside Big Picture, Steam + X shows its keyboard in a small
 * separate window that Windows draws with a tinted box, border and ×, which a
 * page can't remove. Instead we open our own see-through, always-on-top,
 * unfocusable window (the same kind Steam uses for its notifications) and draw
 * the wheel there, and move Steam's keyboard window off the screen. Steam's
 * keyboard window stays open (it still owns the text field and the controller
 * input); it just isn't visible.
 */

// Steam popup creation flags (EPopupCreationFlags in Steam's own code).
const F = {
  NoTaskbarIcon: 8, Composited: 256, NotFocusable: 512, AlwaysOnTop: 8192,
  NoWindowShadow: 16384, IgnoreSavedSize: 131072, NoRoundedCorners: 262144,
  TransparentParentWindow: 4194304, ForceBrowserVisible: 16777216,
};
const FLAGS = F.NoTaskbarIcon | F.Composited | F.NotFocusable | F.AlwaysOnTop | F.NoWindowShadow
  | F.IgnoreSavedSize | F.NoRoundedCorners | F.TransparentParentWindow | F.ForceBrowserVisible;

export interface Rect { left: number; top: number; width: number; height: number }

/** Opens the see-through window (or returns null if Steam/CEF won't). */
export function openFloat(_owner: Window, r: Rect): Window | null {
  try {
    const url = `about:blank?createflags=${FLAGS}`;
    const feats = `width=${r.width},height=${r.height},left=${r.left},top=${r.top},resizeable,status=0,toolbar=0,menubar=0,location=0`;
    // Opened from Steam's main context (where this code runs): Steam blocks
    // window.open from its keyboard window (it returns null there).
    const w = window.open(url, "DaisywheelFloat", feats);
    if (!w) return null;
    const d = w.document;
    d.open();
    d.write('<!DOCTYPE html><html style="background:transparent"><head><title>Daisywheel</title></head><body style="margin:0;background:transparent;overflow:hidden"></body></html>');
    d.close();
    return w;
  } catch (e) {
    console.debug("[daisywheel] couldn't open the floating window", e);
    return null;
  }
}

export function moveWindow(win: any, r: Rect): void {
  const sw = win?.SteamClient?.Window;
  try {
    if (sw?.ResizeTo && sw?.MoveTo) { sw.ResizeTo(r.width, r.height, true); sw.MoveTo(r.left, r.top, true); return; }
  } catch { /* fall through */ }
  try { win.resizeTo(r.width, r.height); win.moveTo(r.left, r.top); } catch { /* ignore */ }
}

/** Moves Steam's keyboard window off every screen. */
export function hideOffscreen(win: any): void {
  try { win?.SteamClient?.Window?.MoveTo?.(-32000, -32000, true); } catch { /* ignore */ }
}
