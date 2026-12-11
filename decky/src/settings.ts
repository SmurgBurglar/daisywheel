/**
 * settings.ts — appearance settings shared by the Deck plugin and the PC build.
 * Deck: saved by the plugin backend (main.py). PC: read from
 * daisywheel-settings.json by inject.ps1 and sent in whenever the file changes.
 */
import { useEffect, useState } from "react";

export type Profile = "match" | "classic" | "custom";
export type ColourKey = "ring" | "flower" | "petal" | "selected" | "text" | "x" | "y" | "b" | "a";

/** Size, position and transparency for one state (in use, or idle). */
export interface Look {
  size: number;     // % of the largest size that fits the screen (30..100)
  posX: number;     // -100 (left) .. 0 (centre) .. 100 (right)
  posY: number;     // -100 (top) .. 0 (centre) .. 100 (bottom)
  opacity: number;  // % opaque (10..100)
}

export interface Settings {
  profile: Profile;                              // colour profile
  colours: Partial<Record<ColourKey, string>>;   // custom overrides (hex), used by "custom"
  active: Look;                                  // while you're using it
  idleEnabled: boolean;                          // use a different look when idle
  idleAfter: number;                             // seconds without input before going idle
  idle: Look;                                    // while idle
  showHints: boolean;                            // LB/RB/LT/RT labels around the flower
  desktopFloat: boolean;                         // outside Big Picture: draw in a see-through window
  showPreview: boolean;                          // show the wheel while the plugin menu is open
  wordSize: number;                              // px, suggested words around the ring (the ring grows with it)
  font: FontKey;                                 // typeface for everything on the wheel
  perGame: Record<string, GameFont>;             // per-game font overrides, by Steam app id
}

/** Font settings that can differ per game. */
export interface GameFont { name?: string; wordSize?: number; font?: FontKey }

export type FontKey = "steam" | "arial" | "verdana" | "tahoma" | "trebuchet" | "georgia" | "courier" | "comic" | "impact";
export const FONTS: { key: FontKey; label: string; css: string }[] = [
  { key: "steam", label: "Steam (Motiva Sans)", css: '"Motiva Sans", "Montserrat", Arial, sans-serif' },
  { key: "arial", label: "Arial", css: 'Arial, "Liberation Sans", sans-serif' },
  { key: "verdana", label: "Verdana", css: 'Verdana, "DejaVu Sans", sans-serif' },
  { key: "tahoma", label: "Tahoma", css: 'Tahoma, "DejaVu Sans", sans-serif' },
  { key: "trebuchet", label: "Trebuchet", css: '"Trebuchet MS", "DejaVu Sans", sans-serif' },
  { key: "georgia", label: "Georgia (serif)", css: 'Georgia, "DejaVu Serif", serif' },
  { key: "courier", label: "Courier (monospace)", css: '"Courier New", "DejaVu Sans Mono", monospace' },
  { key: "comic", label: "Comic Sans", css: '"Comic Sans MS", "Comic Neue", cursive' },
  { key: "impact", label: "Impact", css: 'Impact, "Anton", sans-serif' },
];
export const WORD_SIZE_MIN = 12, WORD_SIZE_MAX = 40;

/** The font settings in effect for a game (its own, else the general ones). */
export function fontFor(s: Settings, appid: string | null): { wordSize: number; font: FontKey } {
  const g = appid ? s.perGame[appid] : undefined;
  return { wordSize: g?.wordSize ?? s.wordSize, font: g?.font ?? s.font };
}
export function fontCss(key: FontKey): string { return (FONTS.find((f) => f.key === key) ?? FONTS[0]).css; }
const clampSize = (n: unknown, d: number) => (typeof n === "number" && isFinite(n) ? Math.max(WORD_SIZE_MIN, Math.min(WORD_SIZE_MAX, Math.round(n))) : d);
const fontKey = (f: unknown, d: FontKey): FontKey => (FONTS.some((x) => x.key === f) ? (f as FontKey) : d);

export const DEFAULT_LOOK: Look = { size: 100, posX: 0, posY: 0, opacity: 100 };
export const DEFAULTS: Settings = {
  profile: "match", colours: {},
  active: { ...DEFAULT_LOOK },
  idleEnabled: true, idleAfter: 3,
  idle: { size: 60, posX: 0, posY: 100, opacity: 40 },
  showHints: true,
  desktopFloat: true,
  showPreview: true,
  wordSize: 19,
  font: "steam",
  perGame: {},
};

/** Accepts current and older settings (older ones had size/posX/... at the top level). */
export function normalise(s: any): Settings {
  const src = s && typeof s === "object" ? s : {};
  const legacy: Partial<Look> = {};
  for (const k of ["size", "posX", "posY", "opacity"] as const) if (typeof src[k] === "number") legacy[k] = src[k];
  return {
    ...DEFAULTS,
    profile: src.profile ?? DEFAULTS.profile,
    colours: { ...(src.colours ?? {}) },
    active: { ...DEFAULTS.active, ...legacy, ...(src.active ?? {}) },
    idleEnabled: typeof src.idleEnabled === "boolean" ? src.idleEnabled : DEFAULTS.idleEnabled,
    idleAfter: typeof src.idleAfter === "number" ? src.idleAfter : DEFAULTS.idleAfter,
    idle: { ...DEFAULTS.idle, ...(src.idle ?? {}) },
    showHints: typeof src.showHints === "boolean" ? src.showHints : DEFAULTS.showHints,
    desktopFloat: typeof src.desktopFloat === "boolean" ? src.desktopFloat : DEFAULTS.desktopFloat,
    showPreview: typeof src.showPreview === "boolean" ? src.showPreview : DEFAULTS.showPreview,
    wordSize: clampSize(src.wordSize, DEFAULTS.wordSize),
    font: fontKey(src.font, DEFAULTS.font),
    perGame: Object.fromEntries(Object.entries(src.perGame && typeof src.perGame === "object" ? src.perGame : {}).map(([id, g]: [string, any]) => [
      String(id),
      {
        ...(typeof g?.name === "string" ? { name: g.name } : {}),
        ...(g?.wordSize !== undefined ? { wordSize: clampSize(g.wordSize, DEFAULTS.wordSize) } : {}),
        ...(g?.font !== undefined ? { font: fontKey(g.font, DEFAULTS.font) } : {}),
      },
    ])),
  };
}

let current: Settings = normalise(null);
const listeners = new Set<(s: Settings) => void>();
let saver: (s: Settings) => void = () => {};

export function getSettings(): Settings { return current; }

/** Where changes are saved (Deck: backend call). */
export function setSettingsSaver(fn: (s: Settings) => void): void { saver = fn; }

/** Replace settings (e.g. loaded from disk) without saving them again. */
export function loadSettings(s: unknown): void {
  current = normalise(s);
  listeners.forEach((l) => l(current));
}

export function updateSettings(patch: Partial<Settings>): void {
  current = normalise({ ...current, ...patch, colours: { ...current.colours, ...(patch.colours ?? {}) } });
  listeners.forEach((l) => l(current));
  try { saver(current); } catch { /* ignore */ }
}

export function useSettings(): Settings {
  const [s, set] = useState(current);
  useEffect(() => { listeners.add(set); set(current); return () => { listeners.delete(set); }; }, []);
  return s;
}
