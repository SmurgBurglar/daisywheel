/**
 * settings.ts — appearance settings shared by the Deck plugin and the PC build.
 * Deck: saved by the plugin backend (main.py). PC: read from
 * daisywheel-settings.json by inject.ps1 and sent in whenever the file changes.
 */
import { useEffect, useState } from "react";

export type Profile = "match" | "classic" | "custom";
export type ColourKey =
  | "ring" | "flower" | "petal" | "selected" | "text" | "x" | "y" | "b" | "a"
  | "band" | "labelRing" | "word" | "pressed";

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
  monoButtons: boolean;
  outlineButtons: boolean;
  /** Where each petal's 1st, 2nd, 3rd and 4th key go: screen positions (top / left / right / bottom). */
  keyOrder: KeyPos[];
  censor: boolean;                               // never suggest swear words, slurs or explicit words                       // A/B/X/Y circles as outlines instead of filled                          // A/B/X/Y circles in grey instead of green/red/blue/yellow
  desktopFloat: boolean;                         // outside Big Picture: draw in a see-through window
  showPreview: boolean;                          // show the wheel while the plugin menu is open
  wordSize: number;                              // px, suggested words around the ring (the ring grows with it)
  letterSize: number;                            // px, the letters on the petals
  font: FontKey;                                 // typeface for everything on the wheel
  perGame: Record<string, GameFont>;             // per-game font overrides, by Steam app id
  skinTone: number;                              // emoji skin tone: 0 default (Steam's own choice per emoji), 1 light .. 5 dark
  recentColours: string[];                       // colour selector: last colours used, newest first
  favColours: string[];                          // colour selector: favourites
}

/** Font settings that can differ per game. */
export interface GameFont { name?: string; wordSize?: number; font?: FontKey }

export type FontKey =
  | "steam" | "noto" | "dejavu" | "cantarell" | "adwaita" | "serif" | "dejavuserif" | "hack" | "robotomono";
/**
 * Typefaces. Each one is installed on the Steam Deck (SteamOS) or loaded by
 * Steam itself, so every choice really looks different there; the names after
 * it are look-alikes for Windows.
 */
export const FONTS: { key: FontKey; label: string; css: string }[] = [
  { key: "steam", label: "Steam (Motiva Sans)", css: '"Motiva Sans", "Montserrat", Arial, sans-serif' },
  { key: "noto", label: "Noto Sans", css: '"Noto Sans", "Segoe UI", sans-serif' },
  { key: "dejavu", label: "DejaVu Sans (wide)", css: '"DejaVu Sans", Verdana, sans-serif' },
  { key: "cantarell", label: "Cantarell (rounded)", css: 'Cantarell, "Trebuchet MS", sans-serif' },
  { key: "adwaita", label: "Adwaita Sans", css: '"Adwaita Sans", Arial, sans-serif' },
  { key: "serif", label: "Noto Serif", css: '"Noto Serif", Georgia, serif' },
  { key: "dejavuserif", label: "DejaVu Serif", css: '"DejaVu Serif", "Times New Roman", serif' },
  { key: "hack", label: "Hack (monospace)", css: 'Hack, "DejaVu Sans Mono", Consolas, monospace' },
  { key: "robotomono", label: "Roboto Mono (monospace)", css: '"Roboto-Mono", "Roboto Mono", "Courier New", monospace' },
];
/** Fonts from older versions (not installed on the Deck) -> the nearest one that is. */
const OLD_FONTS: Record<string, FontKey> = {
  arial: "adwaita", verdana: "dejavu", tahoma: "dejavu", trebuchet: "cantarell",
  georgia: "serif", courier: "hack", comic: "cantarell", impact: "noto",
};
export const WORD_SIZE_MIN = 12, WORD_SIZE_MAX = 40;
export const LETTER_SIZE_MIN = 14, LETTER_SIZE_MAX = 38;

/** The font settings in effect for a game (its own, else the general ones). */
export function fontFor(s: Settings, appid: string | null): { wordSize: number; font: FontKey } {
  const g = appid ? s.perGame[appid] : undefined;
  return { wordSize: g?.wordSize ?? s.wordSize, font: g?.font ?? s.font };
}
export function fontCss(key: FontKey): string { return (FONTS.find((f) => f.key === key) ?? FONTS[0]).css; }
const clampSize = (n: unknown, d: number) => (typeof n === "number" && isFinite(n) ? Math.max(WORD_SIZE_MIN, Math.min(WORD_SIZE_MAX, Math.round(n))) : d);
const fontKey = (f: unknown, d: FontKey): FontKey =>
  FONTS.some((x) => x.key === f) ? (f as FontKey) : typeof f === "string" && OLD_FONTS[f] ? OLD_FONTS[f] : d;

export const DEFAULT_LOOK: Look = { size: 100, posX: 0, posY: 0, opacity: 100 };
export type KeyPos = "top" | "left" | "right" | "bottom";
const KEY_POSITIONS: KeyPos[] = ["top", "left", "right", "bottom"];
/** A key order: all four positions, each once; anything else is the default. */
function keyOrderOf(v: unknown): KeyPos[] {
  return Array.isArray(v) && v.length === 4 && KEY_POSITIONS.every((p) => v.includes(p)) ? [...v] as KeyPos[] : [...KEY_POSITIONS];
}

export const DEFAULTS: Settings = {
  // Kate's Deck settings (12 Dec 2026).
  profile: "custom", colours: {},
  active: { size: 60, posX: 0, posY: 100, opacity: 60 },
  idleEnabled: true, idleAfter: 5,
  idle: { size: 40, posX: 0, posY: 100, opacity: 40 },
  showHints: true,
  monoButtons: false,
  outlineButtons: false,
  keyOrder: ["top", "left", "right", "bottom"],
  censor: false,
  desktopFloat: true,
  showPreview: true,
  wordSize: 24,
  letterSize: 24,
  font: "steam",
  perGame: {},
  skinTone: 5,
  recentColours: [],
  favColours: [],
};
export const COLOUR_LIST_MAX = 12;
const hexList = (v: unknown): string[] =>
  Array.isArray(v) ? [...new Set(v.filter((c) => typeof c === "string" && /^#[0-9a-f]{6}$/i.test(c)).map((c: string) => c.toLowerCase()))].slice(0, COLOUR_LIST_MAX) : [];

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
    monoButtons: typeof src.monoButtons === "boolean" ? src.monoButtons : DEFAULTS.monoButtons,
    outlineButtons: typeof src.outlineButtons === "boolean" ? src.outlineButtons : DEFAULTS.outlineButtons,
    keyOrder: keyOrderOf(src.keyOrder),
    censor: typeof src.censor === "boolean" ? src.censor : DEFAULTS.censor,
    desktopFloat: typeof src.desktopFloat === "boolean" ? src.desktopFloat : DEFAULTS.desktopFloat,
    showPreview: typeof src.showPreview === "boolean" ? src.showPreview : DEFAULTS.showPreview,
    wordSize: clampSize(src.wordSize, DEFAULTS.wordSize),
    letterSize: typeof src.letterSize === "number" && isFinite(src.letterSize) ? Math.max(LETTER_SIZE_MIN, Math.min(LETTER_SIZE_MAX, Math.round(src.letterSize)))
      // Before letter size had its own setting it followed the text size: keep that size.
      : Math.max(LETTER_SIZE_MIN, Math.min(LETTER_SIZE_MAX, Math.round((22 * clampSize(src.wordSize, DEFAULTS.wordSize)) / 19))),
    font: fontKey(src.font, DEFAULTS.font),
    skinTone: typeof src.skinTone === "number" && src.skinTone >= 0 && src.skinTone <= 5 ? Math.round(src.skinTone) : DEFAULTS.skinTone,
    recentColours: hexList(src.recentColours),
    favColours: hexList(src.favColours),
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
