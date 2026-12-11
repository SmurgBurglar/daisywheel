/**
 * pad.ts — which kind of controller is in use, so the wheel can show its button
 * icons (A B X Y, ✕ ○ □ △, Nintendo's A B X Y) and colours.
 *
 * Steam keeps the connected controllers in `window.ControllerStore`
 * (m_controllerList, GetConsolidatedControllerType -> "Xbox" | "PlayStation" |
 * "NintendoSwitch" | "Steam" | "Generic") and reports which one is active through
 * SteamClient.Input.RegisterForActiveControllerChanges ({ nActiveController }).
 *
 * Steam sends the face buttons as "OK / Cancel / Secondary / Options" by position
 * (bottom / right / left / top), except for a Nintendo controller with Steam's
 * "Nintendo button layout" on: then they go by label, so OK is the right-hand button.
 */
import { createContext, useContext, useEffect, useState } from "react";

export type PadKind = "xbox" | "playstation" | "nintendo";
export interface Pad { kind: PadKind; nintendoLayout: boolean }
export type Face = "ok" | "cancel" | "secondary" | "options";
export type Pos = "left" | "top" | "right" | "bottom";
export type Shoulder = "lb" | "rb" | "lt" | "rt";

export const XBOX: Pad = { kind: "xbox", nintendoLayout: false };

let activeIndex: number | null = null;

/** The controller in use now (Xbox-style if it can't be told). */
export function readPad(): Pad {
  try {
    const cs = (window as any).ControllerStore;
    const list: any[] = cs?.m_controllerList ?? [];
    if (!list.length) return XBOX;
    const idx = activeIndex ?? cs.m_nLastValidActiveControllerIndex;
    const c = list.find((x) => x?.nControllerIndex === idx) ?? list[0];
    const t = cs.GetConsolidatedControllerType?.(c.eControllerType);
    const kind: PadKind = t === "PlayStation" ? "playstation" : t === "NintendoSwitch" ? "nintendo" : "xbox";
    return { kind, nintendoLayout: kind === "nintendo" && !!c.bNintendoLayout };
  } catch {
    return XBOX;
  }
}

const same = (a: Pad, b: Pad) => a.kind === b.kind && a.nintendoLayout === b.nintendoLayout;

/** The controller in use, kept up to date while the component is shown. */
export function usePad(): Pad {
  const [pad, setPad] = useState<Pad>(readPad);
  useEffect(() => {
    const check = () => setPad((p) => { const n = readPad(); return same(p, n) ? p : n; });
    let reg: any = null;
    try {
      reg = (window as any).SteamClient?.Input?.RegisterForActiveControllerChanges?.((m: any) => {
        if (typeof m?.nActiveController === "number") activeIndex = m.nActiveController;
        check();
      });
    } catch { /* ignore */ }
    // Controllers plugged in / out, or Steam's layout setting changed.
    const t = window.setInterval(check, 2000);
    return () => { window.clearInterval(t); try { reg?.unregister?.(); } catch { /* ignore */ } };
  }, []);
  return pad;
}

/** For the settings panels (drawn inside the wheel). */
export const PadContext = createContext<Pad | null>(null);
export const useCurrentPad = (): Pad => useContext(PadContext) ?? XBOX;

/** Where each face button is on the controller (and so on the wheel). */
export function facePos(pad: Pad, f: Face): Pos {
  if (pad.kind === "nintendo" && pad.nintendoLayout) return ({ ok: "right", cancel: "bottom", secondary: "top", options: "left" } as const)[f];
  return ({ ok: "bottom", cancel: "right", secondary: "left", options: "top" } as const)[f];
}
/** The button Steam sends for a position on the controller. */
export function faceAt(pad: Pad, p: Pos): Face {
  return (["ok", "cancel", "secondary", "options"] as Face[]).find((f) => facePos(pad, f) === p)!;
}
/** The default wheel was laid out for an Xbox pad: where a thing drawn at `p` there goes now. */
export function movePos(pad: Pad, p: Pos): Pos { return facePos(pad, faceAt(XBOX, p)); }

/** What's printed on a button. */
export function faceGlyph(pad: Pad, f: Face): string {
  if (pad.kind === "playstation") return ({ ok: "✕", cancel: "○", secondary: "□", options: "△" } as const)[f];
  if (pad.kind === "nintendo") {
    // Nintendo prints A on the right, B at the bottom, X at the top, Y on the left.
    return ({ right: "A", bottom: "B", top: "X", left: "Y" } as const)[facePos(pad, f)];
  }
  return ({ ok: "A", cancel: "B", secondary: "X", options: "Y" } as const)[f];
}
export function shoulderGlyph(pad: Pad, s: Shoulder): string {
  if (pad.kind === "playstation") return ({ lb: "L1", rb: "R1", lt: "L2", rt: "R2" } as const)[s];
  if (pad.kind === "nintendo") return ({ lb: "L", rb: "R", lt: "ZL", rt: "ZR" } as const)[s];
  return ({ lb: "LB", rb: "RB", lt: "LT", rt: "RT" } as const)[s];
}
/** View / Menu buttons (Create / Options on PlayStation, − / + on Nintendo). */
export function menuGlyph(pad: Pad, which: "select" | "start"): string {
  if (pad.kind === "nintendo") return which === "select" ? "−" : "+";
  return which === "select" ? "⧉" : "☰";
}

/** PlayStation button colours, by position on the pad. */
export const PS_COLOURS: Record<Pos, string> = { bottom: "#6e9ce8", right: "#e35a5a", left: "#d77fc6", top: "#3fc9a5" };
