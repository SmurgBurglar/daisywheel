/**
 * Config.tsx — on-screen settings, opened with Select (View ⧉) while the wheel is up.
 *
 * Wheel page (the controls are drawn inside the wheel, which shows the look
 * being edited, live):
 *   up / down ....... previous / next setting (Size, Horizontal position,
 *                     Vertical position, Transparency)
 *   left / right .... change it: tap one point; hold: faster and faster
 *                     (on the Deck the d-pad reaches Steam as the left stick)
 *   LT / RT ......... edit the "in use" / "idle" look
 *   A ............... reset this setting
 * Menu page (the remaining settings):
 *   up / down ............. choose a setting
 *   left / right or A ..... change it
 * Colour page (X): one colour per part of the wheel
 *   top row .............. left / right: step through the theme's colours or the basic colours
 *   up / down ............. choose a part
 *   left / right .......... step through that list ("default" first)
 *   A ..................... open the colour selector (A picks, B cancels, X favourite, Y next page):
 *     Grid: d-pad moves.  Ring: left / right hue, up / down light, LT / RT strength.
 *     Code: the petals type 0-9 A-F, LB / RB move between digits, LT goes to the saved colours.
 *     Recent and Favourites (saved): up from the top of Grid or Ring, or LT on Code;
 *     there the stick / d-pad moves, and down from Favourites goes back.
 * Y: wheel page <-> menu page (from the colour page: the menu page), X opens / leaves the colour page, Select or B closes the settings.
 */
import { ReactNode } from "react";
import { COLOUR_LIST_MAX, ColourKey, DEFAULTS, FONTS, getSettings, LETTER_SIZE_MAX, LETTER_SIZE_MIN, Look, Profile, Settings, updateSettings, WORD_SIZE_MAX, WORD_SIZE_MIN } from "../settings";
import type { Palette } from "./theme";
import { Face, faceAt, faceGlyph, facePos, Pad, Pos, Shoulder, shoulderGlyph, useCurrentPad } from "./pad";

export type Target = "active" | "idle";
export type ConfigPage = "wheel" | "menu" | "colours";
export type ColourSource = "theme" | "basic";
export interface ConfigState {
  page: ConfigPage; target: Target; setting: number; item: number;
  colour: number;                       // colour page row: 0 = "Colours from", then COLOUR_ELEMENTS
  source: ColourSource;
  picker: Picker | null;                // the colour selector, when open
  capture: Pos[] | null;                // "Letter order": the buttons pressed so far, while choosing
}

export type PickerMode = "grid" | "ring" | "code";
export const PICKER_MODES: [PickerMode, string][] = [["grid", "Grid"], ["ring", "Ring"], ["code", "Code"]];
/** The colour selector: which page, where the cursor is on each, and whether a saved row is chosen. */
export interface Picker {
  mode: PickerMode;
  row: "main" | "recent" | "fav";
  ri: number;                    // position in the Recent / Favourites row
  x: number; y: number;          // grid
  hue: number; sat: number; light: number; // ring
  hex: string; hi: number;       // code: six digits, and the one being typed
}

export const WHEEL_SETTINGS = ["Size", "Horizontal position", "Vertical position", "Transparency"] as const;
export const SIZE_MIN = 20, SIZE_MAX = 100, OPACITY_MIN = 10;

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(v)));

export function newConfig(): ConfigState {
  return { page: "wheel", target: "active", setting: 0, item: 0, colour: 0, source: "theme", picker: null, capture: null };
}

/**
 * Change the chosen setting of a look by n points; dir is +1 (right) or -1 (left).
 * Right = bigger / further right / further down / more transparent.
 */
export function nudgeLook(target: Target, setting: number, dir: number, n: number): void {
  const s = getSettings();
  const look: Look = { ...s[target] };
  const amount = Math.sign(dir) * n;
  if (setting === 0) look.size = clamp(look.size + amount, SIZE_MIN, SIZE_MAX);
  else if (setting === 1) look.posX = clamp(look.posX + amount, -100, 100);
  else if (setting === 2) look.posY = clamp(look.posY + amount, -100, 100);
  else look.opacity = clamp(look.opacity - amount, OPACITY_MIN, 100); // more transparent = less opaque
  const old = s[target];
  if (look.size === old.size && look.posX === old.posX && look.posY === old.posY && look.opacity === old.opacity) return;
  updateSettings({ [target]: look } as Partial<Settings>);
}

/** Put one setting of a look back to its default. */
export function resetLookSetting(target: Target, setting: number): void {
  const s = getSettings();
  const d = DEFAULTS[target];
  const look: Look = { ...s[target] };
  if (setting === 0) look.size = d.size;
  else if (setting === 1) look.posX = d.posX;
  else if (setting === 2) look.posY = d.posY;
  else look.opacity = d.opacity;
  updateSettings({ [target]: look } as Partial<Settings>);
}

export function lookValue(look: Look, setting: number): string {
  if (setting === 0) return `${look.size}%`;
  if (setting === 1) return look.posX === 0 ? "centre" : `${Math.abs(look.posX)} ${look.posX < 0 ? "left" : "right"}`;
  if (setting === 2) return look.posY === 0 ? "centre" : `${Math.abs(look.posY)} ${look.posY < 0 ? "up" : "down"}`;
  return `${100 - look.opacity}%`;
}

// ---- the menu page

export interface MenuItem { label: string; value: ReactNode; change: (dir: number) => void; capture?: boolean; hold?: boolean }
/** How long A is held on "Reset to defaults" before it resets. */
export const RESET_HOLD_MS = 5000;
/** Every setting back to its default; the Recent and Favourite colours are kept. */
export function resetToDefaults(): void {
  const s = getSettings();
  updateSettings({ ...DEFAULTS, recentColours: s.recentColours, favColours: s.favColours });
}

const PROFILE_LABELS: [Profile, string][] = [["match", "Steam Home"], ["classic", "Classic"], ["custom", "Custom"]];

function cycle<T>(list: T[], current: T, dir: number): T {
  const i = Math.max(0, list.indexOf(current));
  return list[(i + (dir < 0 ? list.length - 1 : 1)) % list.length];
}

/** The settings on the menu page. Word size and font change this game's own ones if it has them. */
export function menuItems(s: Settings, game: { appid: string; name: string } | null, capture: Pos[] | null = null, resetLeft: number | null = null): MenuItem[] {
  const own = game ? s.perGame[game.appid] : undefined;
  const ownSize = own?.wordSize !== undefined, ownFont = own?.font !== undefined;
  const setGame = (patch: { wordSize?: number; font?: any }) => {
    if (!game) return;
    updateSettings({ perGame: { ...s.perGame, [game.appid]: { ...own, ...patch, name: game.name } } });
  };
  const wordSize = ownSize ? own!.wordSize! : s.wordSize;
  const font = ownFont ? own!.font! : s.font;
  return [
    { label: "Idle look", value: s.idleEnabled ? "On" : "Off", change: () => updateSettings({ idleEnabled: !s.idleEnabled }) },
    { label: "Go idle after", value: `${s.idleAfter} s`, change: (d) => updateSettings({ idleAfter: clamp(s.idleAfter + d, 1, 30) }) },
    {
      label: "Colours",
      value: PROFILE_LABELS.find(([p]) => p === s.profile)?.[1] ?? s.profile,
      change: (d) => updateSettings({ profile: cycle(PROFILE_LABELS.map(([p]) => p), s.profile, d) }),
    },
    { label: "Button labels", value: s.showHints ? "Shown" : "Hidden", change: () => updateSettings({ showHints: !s.showHints }) },
    { label: "Button colours", value: s.monoButtons ? "Monochrome" : "Colour", change: () => updateSettings({ monoButtons: !s.monoButtons }) },
    { label: "Button style", value: s.outlineButtons ? "Outline" : "Filled", change: () => updateSettings({ outlineButtons: !s.outlineButtons }) },
    {
      // A starts choosing: press the four face buttons in the order the letters go (a, b, c, d).
      label: "Letter order",
      value: capture
        ? <span className="dw-c-order">Press {[0, 1, 2, 3].map((i) => capture[i] ? <PosChip key={i} pos={capture[i]} /> : <span key={i} className="dw-c-chip">{i + 1}</span>)}</span>
        : <span className="dw-c-order">{s.keyOrder.map((p) => <PosChip key={p} pos={p} />)}</span>,
      change: () => {},
      capture: true,
    },
    { label: "Censor suggestions", value: s.censor ? "On" : "Off", change: () => updateSettings({ censor: !s.censor }) },
    {
      label: ownSize ? `Text size (${game!.name})` : "Text size",
      value: `${wordSize} px`,
      change: (d) => { const v = clamp(wordSize + d, WORD_SIZE_MIN, WORD_SIZE_MAX); if (ownSize) setGame({ wordSize: v }); else updateSettings({ wordSize: v }); },
    },
    { label: "Letter size", value: `${s.letterSize} px`, change: (d) => updateSettings({ letterSize: clamp(s.letterSize + d, LETTER_SIZE_MIN, LETTER_SIZE_MAX) }) },
    {
      label: ownFont ? `Font (${game!.name})` : "Font",
      value: (FONTS.find((f) => f.key === font) ?? FONTS[0]).label,
      change: (d) => { const v = cycle(FONTS.map((f) => f.key), font, d); if (ownFont) setGame({ font: v }); else updateSettings({ font: v }); },
    },
    {
      // Hold A for 5 seconds (letting go early cancels it).
      label: "Reset to defaults",
      value: resetLeft === null
        ? <span className="dw-c-order">Hold <Chip>A</Chip></span>
        : <span className="dw-c-reset"><span style={{ width: `${Math.round((1 - resetLeft / RESET_HOLD_MS) * 100)}%` }} />{Math.ceil(resetLeft / 1000)} s</span>,
      change: () => {},
      hold: true,
    },
  ];
}

// ---- the colour page

/** Parts of the wheel you can colour, from the outside in. */
export const COLOUR_ELEMENTS: [ColourKey, string, keyof Palette][] = [
  ["labelRing", "Label ring", "labelRing"], ["ring", "Word ring", "ring"], ["band", "Word band", "band"],
  ["flower", "Flower", "flower"], ["petal", "Petals & centre", "petal"], ["selected", "Highlighted petal", "selected"],
  ["pressed", "Pressed button", "pressed"], ["text", "Letters & icons", "text"], ["word", "Highlighted word", "wordSel"],
  ["x", "X button", "x"], ["y", "Y button", "y"], ["b", "B button", "b"], ["a", "A button", "a"],
];

/** One of each colour, for the "Basic" list. */
export const BASIC_COLOURS: [string, string][] = [
  ["Red", "#e53935"], ["Orange", "#fb8c00"], ["Yellow", "#fdd835"], ["Lime", "#9ccc3c"], ["Green", "#43a047"],
  ["Teal", "#00a693"], ["Cyan", "#26c6da"], ["Blue", "#1e88e5"], ["Indigo", "#3949ab"], ["Purple", "#8e24aa"],
  ["Pink", "#ec407a"], ["Brown", "#795548"], ["White", "#ffffff"], ["Grey", "#808080"], ["Black", "#000000"],
];

/** The colour selector: 12 columns (11 hues, then greys) by 7 rows (light to dark). */
export const PICKER_COLS = 12, PICKER_ROWS = 7;
const PICKER_HUES = [0, 25, 45, 60, 90, 130, 170, 195, 215, 250, 280, 325];
function hsl(h: number, s: number, l: number): string {
  s /= 100; l /= 100;
  const f = (n: number) => { const k = (n + h / 30) % 12; const a = s * Math.min(l, 1 - l); return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); };
  return "#" + [f(0), f(8), f(4)].map((v) => Math.round(v * 255).toString(16).padStart(2, "0")).join("");
}
export function pickerColour(x: number, y: number): string {
  if (x === PICKER_COLS - 1) return hsl(0, 0, 100 - (y * 100) / (PICKER_ROWS - 1)); // white .. black
  return hsl(PICKER_HUES[x], y === 0 ? 70 : 85, [88, 75, 62, 50, 40, 28, 16][y]);
}
/** Where a colour is in the grid, if it is there. */
export function pickerSpot(colour: string | undefined): { x: number; y: number } {
  for (let y = 0; y < PICKER_ROWS; y++) for (let x = 0; x < PICKER_COLS; x++) if (pickerColour(x, y) === colour) return { x, y };
  return { x: 0, y: 3 };
}
function toHsl(c: string): { hue: number; sat: number; light: number } | null {
  const m = /^#([0-9a-f]{6})$/i.exec(c ?? "");
  if (!m) return null;
  const n = parseInt(m[1], 16);
  const [r, g, b] = [n >> 16, (n >> 8) & 255, n & 255].map((v) => v / 255);
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn, l = (mx + mn) / 2;
  let h = 0;
  if (d) h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  const sat = d ? d / (1 - Math.abs(2 * l - 1)) : 0;
  const step = (v: number, k: number) => Math.round(v / k) * k;
  return { hue: (step(h * 60, 15) + 360) % 360, sat: step(sat * 100, 10), light: step(l * 100, 5) };
}
/** Ring and Code start from `colour`; the grid from your own colour if it is in the grid. */
export function openPicker(own: string | undefined, colour: string): Picker {
  const start = /^#[0-9a-f]{6}$/i.test(own ?? "") ? own! : /^#[0-9a-f]{6}$/i.test(colour) ? colour : "#e53935";
  return { mode: "grid", row: "main", ri: 0, ...pickerSpot(own), ...(toHsl(start) ?? { hue: 0, sat: 85, light: 50 }), hex: start.slice(1).toLowerCase(), hi: 0 };
}
const savedRow = (p: Picker, s: Settings) => (p.row === "fav" ? s.favColours : p.row === "recent" ? s.recentColours : []);
/** The colour under the selector's cursor. */
export function pickerCurrent(p: Picker, s: Settings): string {
  if (p.row !== "main") { const l = savedRow(p, s); return l[Math.min(p.ri, l.length - 1)] ?? "#000000"; }
  if (p.mode === "grid") return pickerColour(p.x, p.y);
  if (p.mode === "ring") return hsl(p.hue, p.sat, p.light);
  return "#" + p.hex;
}
/** Y in the selector: the next page, starting from the colour shown now. */
export function nextPickerMode(p: Picker, s: Settings): Picker {
  const c = pickerCurrent(p, s);
  const mode = PICKER_MODES[(PICKER_MODES.findIndex(([m]) => m === p.mode) + 1) % PICKER_MODES.length][0];
  const grid = pickerSpot(c);
  return { ...p, mode, row: "main", ...(pickerColour(grid.x, grid.y) === c ? grid : {}), ...(toHsl(c) ?? {}), hex: c.slice(1), hi: 0 };
}
const clampN = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
/** D-pad in the selector. */
export function pickerStep(p: Picker, dx: number, dy: number, s: Settings): Picker {
  const rec = s.recentColours, fav = s.favColours;
  if (p.row !== "main") {
    let row: Picker["row"] = p.row;
    if (dy < 0 && row === "fav" && rec.length) row = "recent";
    else if (dy > 0) row = row === "recent" && fav.length ? "fav" : "main";
    // Back on the Code page: the saved colour is loaded into the code, to adjust.
    if (row === "main") return p.mode === "code" ? { ...p, row, hex: pickerCurrent(p, s).slice(1), hi: 0 } : { ...p, row };
    const len = (row === "fav" ? fav : rec).length;
    return { ...p, row, ri: clampN(dx ? (p.ri + dx + len) % len : p.ri, 0, len - 1) };
  }
  // Up from the top of the page: the saved rows (Favourites first, nearest).
  const up = (): Picker | null => (fav.length ? { ...p, row: "fav", ri: clampN(p.ri, 0, fav.length - 1) } : rec.length ? { ...p, row: "recent", ri: clampN(p.ri, 0, rec.length - 1) } : null);
  if (p.mode === "grid") {
    if (dy < 0 && p.y === 0) return up() ?? p;
    const x = (p.x + dx + PICKER_COLS) % PICKER_COLS;
    return { ...p, x, y: clampN(p.y + dy, 0, PICKER_ROWS - 1), ri: x };
  }
  if (p.mode === "ring") {
    if (dy < 0 && p.light >= 100) return up() ?? p;
    return { ...p, hue: (p.hue + dx * 15 + 360) % 360, light: clampN(p.light - dy * 5, 0, 100) };
  }
  // Code: left / right move between digits, up / down change the digit.
  if (dx) return { ...p, hi: clampN(p.hi + dx, 0, 5) };
  if (dy) { const d = (parseInt(p.hex[p.hi], 16) - dy + 16) % 16; return { ...p, hex: p.hex.slice(0, p.hi) + d.toString(16) + p.hex.slice(p.hi + 1) }; }
  return p;
}
/** LT on the Code page: to the saved colours (Favourites, else Recent), or back to the code. */
export function pickerSavedToggle(p: Picker, s: Settings): Picker {
  if (p.row !== "main") return { ...p, row: "main", hex: pickerCurrent(p, s).slice(1), hi: 0 };
  if (s.favColours.length) return { ...p, row: "fav", ri: 0 };
  if (s.recentColours.length) return { ...p, row: "recent", ri: 0 };
  return p;
}
/** Code page: type one hex digit and move on. */
export function pickerType(p: Picker, ch: string): Picker {
  return { ...p, row: "main", hex: p.hex.slice(0, p.hi) + ch.toLowerCase() + p.hex.slice(p.hi + 1), hi: Math.min(5, p.hi + 1) };
}
/** Ring page, LT / RT: weaker / stronger colour. */
export function pickerStrength(p: Picker, d: number): Picker { return { ...p, sat: clampN(p.sat + d * 10, 0, 100) }; }
/** The petals on the Code page: 0-9 A-F on the first four petals. */
export const HEX_PETALS = ["0123", "4567", "89ab", "cdef"];

export function setColour(key: ColourKey, colour: string): void {
  const s = getSettings();
  updateSettings({
    colours: { [key]: colour },
    recentColours: [colour, ...s.recentColours.filter((c) => c !== colour)].slice(0, COLOUR_LIST_MAX),
    ...(s.profile === "classic" ? { profile: "custom" as Profile } : {}),
  });
}
/** X in the selector: add the colour to the favourites, or take it off. */
export function toggleFavourite(colour: string): void {
  const s = getSettings();
  const fav = s.favColours.includes(colour) ? s.favColours.filter((c) => c !== colour) : [...s.favColours, colour].slice(-COLOUR_LIST_MAX);
  updateSettings({ favColours: fav });
}

/** Left / right on the colour page: the next / previous theme colour ("" = the default colour). */
export function cycleColour(key: ColourKey, themeList: string[], dir: number): void {
  const s = getSettings();
  const options = ["", ...themeList];
  const i = Math.max(0, options.indexOf(s.colours[key] ?? ""));
  const next = options[(i + dir + options.length) % options.length];
  updateSettings({ colours: { [key]: next }, ...(s.profile === "classic" ? { profile: "custom" as Profile } : {}) });
}
export function resetColour(key: ColourKey): void { updateSettings({ colours: { [key]: "" } }); }

// ---- drawing

export const CONFIG_CSS = `
#daisywheel-js #dw-config { position: absolute; top: 50%; transform: translateY(-50%); width: 340px; padding: 18px 20px; border-radius: 10px;
  background: rgba(14, 20, 27, 0.94); color: #dcdedf; box-shadow: 0 6px 30px rgba(0,0,0,0.6); font-size: 17px; line-height: 1.35; z-index: 5; }
#daisywheel-js #dw-config * { box-sizing: border-box; }
#daisywheel-js #dw-config .dw-c-head { display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 12px; }
#daisywheel-js #dw-config .dw-c-title { font-size: 22px; font-weight: bold; color: #fff; }
#daisywheel-js #dw-config .dw-c-switch { font-size: 14px; opacity: 0.75; }
#daisywheel-js #dw-config .dw-c-reset { position: relative; display: inline-block; min-width: 90px; padding: 0 8px; border-radius: 6px; overflow: hidden; background: rgba(255,255,255,0.12); text-align: center; isolation: isolate; }
#daisywheel-js #dw-config .dw-c-reset > span { position: absolute; left: 0; top: 0; bottom: 0; background: #c4372f; z-index: -1; }
#daisywheel-js #dw-config .dw-c-chip { display: inline-block; min-width: 26px; padding: 0 5px; margin-right: 6px; border: 2px solid currentColor; border-radius: 6px;
  font-size: 12px; font-weight: bold; line-height: 18px; text-align: center; opacity: 0.85; }
#daisywheel-js #dw-config .dw-c-targets { display: flex; gap: 8px; margin-bottom: 12px; }
#daisywheel-js #dw-config .dw-c-target { flex: 1; padding: 6px 8px; border-radius: 6px; background: rgba(255,255,255,0.06); text-align: center; opacity: 0.6; }
#daisywheel-js #dw-config .dw-c-target.on { background: #1a9fff; color: #fff; opacity: 1; font-weight: bold; }
#daisywheel-js #dw-config .dw-c-row { display: flex; justify-content: space-between; align-items: center; padding: 8px 10px; margin: 3px 0; border-radius: 6px; }
#daisywheel-js #dw-config .dw-c-row.on { background: rgba(26, 159, 255, 0.25); outline: 2px solid #1a9fff; color: #fff; }
#daisywheel-js #dw-config .dw-c-value { font-weight: bold; white-space: nowrap; }
#daisywheel-js #dw-config .dw-c-row.on .dw-c-value:before { content: "\\25C2  "; opacity: 0.7; }
#daisywheel-js #dw-config .dw-c-row.on .dw-c-value:after { content: "  \\25B8"; opacity: 0.7; }
#daisywheel-js #dw-config .dw-c-swatch { display: inline-block; width: 74px; height: 24px; border-radius: 5px; border: 2px solid rgba(255,255,255,0.55); vertical-align: middle; }
#daisywheel-js #dw-config .dw-c-grid { display: grid; grid-template-columns: repeat(12, 1fr); gap: 4px; margin: 4px 0 10px; }
#daisywheel-js #dw-config .dw-c-cell { height: 26px; border-radius: 4px; border: 1px solid rgba(255,255,255,0.15); }
#daisywheel-js #dw-config .dw-c-cell.on { outline: 3px solid #fff; outline-offset: 1px; box-shadow: 0 0 0 5px #1a9fff; position: relative; z-index: 1; }
#daisywheel-js #dw-config .dw-c-tabs { display: flex; gap: 6px; margin-bottom: 10px; }
#daisywheel-js #dw-config .dw-c-tab { flex: 1; text-align: center; padding: 4px 0; border-radius: 6px; background: rgba(255,255,255,0.06); opacity: 0.6; font-size: 15px; }
#daisywheel-js #dw-config .dw-c-tab.on { background: #1a9fff; color: #fff; opacity: 1; font-weight: bold; }
#daisywheel-js #dw-config .dw-c-label { font-size: 12px; opacity: 0.7; margin: 2px 0 2px; }
#daisywheel-js #dw-config .dw-c-saved { display: grid; grid-template-columns: repeat(12, 1fr); gap: 4px; padding: 3px; border-radius: 6px; margin-bottom: 6px; }
#daisywheel-js #dw-config .dw-c-saved.on { outline: 2px solid #1a9fff; background: rgba(26,159,255,0.15); }
#daisywheel-js #dw-config .dw-c-saved .dw-c-cell { height: 22px; }
#daisywheel-js #dw-config .dw-c-empty { height: 22px; border-radius: 4px; border: 1px dashed rgba(255,255,255,0.18); }
#daisywheel-js #dw-config .dw-c-star { color: #e5b143; margin-left: 6px; }
#daisywheel-js #dw-config .dw-c-ringwrap { display: flex; gap: 16px; align-items: center; margin: 4px 0 10px; }
#daisywheel-js #dw-config .dw-c-ring { position: relative; width: 170px; height: 170px; border-radius: 50%; flex: none;
  background: conic-gradient(hsl(0,85%,50%), hsl(60,85%,50%), hsl(120,85%,50%), hsl(180,85%,50%), hsl(240,85%,50%), hsl(300,85%,50%), hsl(360,85%,50%)); }
#daisywheel-js #dw-config .dw-c-hole { position: absolute; inset: 30px; border-radius: 50%; background: #0e141b; display: flex; align-items: center; justify-content: center; }
#daisywheel-js #dw-config .dw-c-hole span { width: 80px; height: 80px; border-radius: 50%; border: 2px solid rgba(255,255,255,0.5); }
#daisywheel-js #dw-config .dw-c-dot { position: absolute; width: 24px; height: 24px; margin: -12px 0 0 -12px; border-radius: 50%; border: 3px solid #fff; box-shadow: 0 0 0 3px #1a9fff, 0 0 6px #000; }
#daisywheel-js #dw-config .dw-c-sliders { flex: 1; display: flex; flex-direction: column; gap: 10px; }
#daisywheel-js #dw-config .dw-c-sl { font-size: 13px; }
#daisywheel-js #dw-config .dw-c-sl div:first-child { display: flex; justify-content: space-between; }
#daisywheel-js #dw-config .dw-c-bar { position: relative; height: 12px; border-radius: 6px; margin-top: 4px; }
#daisywheel-js #dw-config .dw-c-knob { position: absolute; top: -4px; width: 8px; height: 20px; margin-left: -4px; border-radius: 3px; background: #fff; box-shadow: 0 0 3px #000; }
#daisywheel-js #dw-config .dw-c-hex { display: flex; justify-content: center; gap: 6px; margin: 16px 0 14px; font-family: monospace; font-size: 32px; }
#daisywheel-js #dw-config .dw-c-hex span { width: 36px; text-align: center; padding: 3px 0; border-radius: 6px; background: rgba(255,255,255,0.06); }
#daisywheel-js #dw-config .dw-c-hex span.on { background: rgba(26,159,255,0.3); outline: 3px solid #1a9fff; color: #fff; }
#daisywheel-js #dw-config .dw-c-hex span.hash { background: none; opacity: 0.6; }
#daisywheel-js #dw-config .dw-c-default { font-size: 12px; opacity: 0.7; margin-right: 8px; }
#daisywheel-js #dw-config .dw-c-row.compact { padding: 4px 10px; margin: 2px 0; }
#daisywheel-js #dw-config .dw-c-note { margin-top: 10px; font-size: 14px; color: #e5b143; }
/* Wheel settings, drawn inside the ring instead of the petals (640px circle). */
#daisywheel-js #dw-inner { position: absolute; left: 0; top: 0; width: 640px; height: 640px; border-radius: 50%; display: flex; flex-direction: column;
  align-items: center; justify-content: center; color: #fff; text-align: center; z-index: 2; }
#daisywheel-js #dw-inner * { box-sizing: border-box; }
#daisywheel-js #dw-inner .dw-i-title { font-size: 30px; font-weight: bold; margin-bottom: 18px; text-shadow: 0 0 5px #000; }
#daisywheel-js #dw-inner .dw-i-targets { display: flex; gap: 12px; margin-bottom: 18px; }
#daisywheel-js #dw-inner .dw-i-target { width: 170px; padding: 8px 0; border-radius: 10px; font-size: 22px; background: rgba(255,255,255,0.08); opacity: 0.6; }
#daisywheel-js #dw-inner .dw-i-target.on { background: #1a9fff; opacity: 1; font-weight: bold; }
#daisywheel-js #dw-inner .dw-i-row { display: flex; justify-content: space-between; align-items: center; width: 430px; padding: 10px 18px; margin: 4px 0;
  border-radius: 12px; font-size: 26px; background: rgba(0,0,0,0.18); }
#daisywheel-js #dw-inner .dw-i-row.on { background: rgba(26,159,255,0.3); outline: 3px solid #1a9fff; font-weight: bold; }
#daisywheel-js #dw-inner .dw-i-row.on .dw-c-value:before { content: "\\25C2  "; opacity: 0.7; }
#daisywheel-js #dw-inner .dw-i-row.on .dw-c-value:after { content: "  \\25B8"; opacity: 0.7; }
#daisywheel-js #dw-inner .dw-i-note { width: 420px; margin-top: 10px; font-size: 18px; color: #e5b143; }
#daisywheel-js #dw-inner .dw-i-hints { margin-top: 16px; font-size: 20px; line-height: 1.55; opacity: 0.8; }
#daisywheel-js #dw-inner .dw-c-chip, #daisywheel-js #dw-config .dw-c-chip { display: inline-block; min-width: 26px; padding: 0 5px; margin-right: 6px;
  border: 2px solid currentColor; border-radius: 6px; font-size: 0.7em; font-weight: bold; line-height: 1.5; text-align: center; vertical-align: middle; opacity: 0.85; }
#daisywheel-js #dw-inner .dw-c-chip.dw-c-face, #daisywheel-js #dw-config .dw-c-chip.dw-c-face { min-width: 0; width: 1.45em; height: 1.45em; padding: 0; border: none;
  border-radius: 50%; background: #dcdedf; color: #0e141b; line-height: 1.6em; font-size: 0.95em; width: 1.6em; height: 1.6em; opacity: 1; }
/* Face buttons in the wheel's own button colours (the same as the petals'). */
#daisywheel-js #dw-inner .dw-c-face.dw-at-left, #daisywheel-js #dw-config .dw-c-face.dw-at-left { background: var(--dw-face-left, #19417F); }
#daisywheel-js #dw-inner .dw-c-face.dw-at-top, #daisywheel-js #dw-config .dw-c-face.dw-at-top { background: var(--dw-face-top, #BD8F1A); }
#daisywheel-js #dw-inner .dw-c-face.dw-at-right, #daisywheel-js #dw-config .dw-c-face.dw-at-right { background: var(--dw-face-right, #A01B10); }
#daisywheel-js #dw-inner .dw-c-face.dw-at-bottom, #daisywheel-js #dw-config .dw-c-face.dw-at-bottom { background: var(--dw-face-bottom, #5E8D00); }
#daisywheel-js #dw-inner .dw-c-face[class*=dw-at-], #daisywheel-js #dw-config .dw-c-face[class*=dw-at-] { color: #fff; text-shadow: 0 0 2px #000; }
/* PlayStation: a dark button with the symbol in its colour, like the controller. */
#daisywheel-js #dw-inner .dw-c-chip.dw-c-ps, #daisywheel-js #dw-config .dw-c-chip.dw-c-ps { background: #2a2e36; box-shadow: inset 0 0 0 1.5px #dcdedf; text-shadow: none; }
#daisywheel-js .dw-c-ps.dw-at-left { color: var(--dw-face-left) !important; } #daisywheel-js .dw-c-ps.dw-at-top { color: var(--dw-face-top) !important; }
#daisywheel-js .dw-c-ps.dw-at-right { color: var(--dw-face-right) !important; } #daisywheel-js .dw-c-ps.dw-at-bottom { color: var(--dw-face-bottom) !important; }
#daisywheel-js #dw-config .dw-c-hints { margin-top: 14px; padding-top: 10px; border-top: 1px solid rgba(255,255,255,0.12); font-size: 13px; opacity: 0.75; line-height: 1.6; }
`;

interface PanelProps {
  state: ConfigState;
  settings: Settings;
  items: MenuItem[];
  side: "left" | "right";
  scale: number;
}

/** A controller button: A B X Y as round buttons, the others (LT, RT, ...) as a labelled key. */
const FACE_NAMES: Record<string, Face> = { A: "ok", B: "cancel", X: "secondary", Y: "options" };
/** Children are Xbox names (A B X Y LB RB LT RT); shown as the controller in use labels them. */
const Chip = ({ children }: { children: string }) => {
  const pad = useCurrentPad();
  const face = FACE_NAMES[children];
  if (face) return <span className={"dw-c-chip dw-c-face dw-at-" + facePos(pad, face) + (pad.kind === "playstation" ? " dw-c-ps" : "")}>{faceGlyph(pad, face)}</span>;
  const sh = children.toLowerCase() as Shoulder;
  return <span className="dw-c-chip">{["lb", "rb", "lt", "rt"].includes(sh) ? shoulderGlyph(pad, sh) : children}</span>;
};
/** The button at a position on the controller, drawn as a button. */
const PosChip = ({ pos }: { pos: Pos }) => {
  const pad = useCurrentPad();
  return <span className={"dw-c-chip dw-c-face dw-at-" + pos + (pad.kind === "playstation" ? " dw-c-ps" : "")}>{faceGlyph(pad, faceAt(pad, pos))}</span>;
};
/** The name of the button at a position on the wheel ("X button", "□ button", ...). */
const POS_OF_KEY: Record<string, Pos> = { x: "left", y: "top", b: "right", a: "bottom" };
export function partLabel(pad: Pad, key: string, label: string): string {
  const pos = POS_OF_KEY[key];
  return pos ? `${faceGlyph(pad, faceAt(pad, pos))} button` : label;
}

export function ConfigPanel({ state, items, side, scale }: PanelProps) {
  const pos = { [side]: 24 * scale, transform: `translateY(-50%) scale(${scale})`, transformOrigin: `${side} center` } as any;
  if (state.page === "menu") {
    return (
      <div id="dw-config" style={pos}>
        <div className="dw-c-head">
          <span className="dw-c-title">More settings</span>
          <span className="dw-c-switch"><Chip>Y</Chip>Wheel</span>
        </div>
        {items.map((it, i) => (
          <div key={it.label} className={"dw-c-row" + (i === state.item ? " on" : "")}>
            <span>{it.label}</span>
            <span className="dw-c-value">{it.value}</span>
          </div>
        ))}
        <div className="dw-c-hints">
          {state.capture ? <>Press the four buttons in the order<br />the letters go: first, second, third, fourth.<br />Select: cancel</> : <>
          Up / Down: choose<br />
          Left / Right or <Chip>A</Chip>change<br />
          Select or <Chip>B</Chip>done</>}
        </div>
      </div>
    );
  }
  return null;
}

/** The colour page: each part of the wheel with a swatch of its colour, or the colour selector. */
export function ColoursPanel({ state, settings, palette, list, side, scale }:
  { state: ConfigState; settings: Settings; palette: Palette; list: string[]; side: "left" | "right"; scale: number }) {
  const pos = { [side]: 24 * scale, transform: `translateY(-50%) scale(${scale})`, transformOrigin: `${side} center`, width: 400 } as any;
  const pad = useCurrentPad();
  const el = state.colour > 0 ? COLOUR_ELEMENTS[state.colour - 1] : null;
  if (state.picker && el) {
    const p = state.picker;
    const pick = pickerCurrent(p, settings);
    const main = p.row === "main";
    const saved = (row: "recent" | "fav", label: ReactNode, list: string[]) => (
      <>
        <div className="dw-c-label">{label}</div>
        <div className={"dw-c-saved" + (p.row === row ? " on" : "")}>
          {Array.from({ length: COLOUR_LIST_MAX }, (_, i) => list[i]
            ? <span key={i} className={"dw-c-cell" + (p.row === row && i === p.ri ? " on" : "")} style={{ background: list[i] }} />
            : <span key={i} className="dw-c-empty" />)}
        </div>
      </>
    );
    const bar = (name: ReactNode, value: string, grad: string, pos: number) => (
      <div className="dw-c-sl">
        <div><span>{name}</span><b>{value}</b></div>
        <div className="dw-c-bar" style={{ background: grad }}><span className="dw-c-knob" style={{ left: `${pos}%` }} /></div>
      </div>
    );
    const a = ((p.hue - 90) * Math.PI) / 180, r = 70;
    return (
      <div id="dw-config" style={pos}>
        <div className="dw-c-head">
          <span className="dw-c-title">{partLabel(pad, el[0], el[1])}</span>
          <span className="dw-c-switch"><Chip>B</Chip>Cancel</span>
        </div>
        <div className="dw-c-tabs">
          {PICKER_MODES.map(([m, name]) => <span key={m} className={"dw-c-tab" + (m === p.mode ? " on" : "")}>{name}</span>)}
        </div>
        {saved("recent", "Recent", settings.recentColours)}
        {saved("fav", <>Favourites (<Chip>X</Chip>add / remove)</>, settings.favColours)}
        {p.mode === "grid" ? (
          <div className="dw-c-grid">
            {Array.from({ length: PICKER_ROWS * PICKER_COLS }, (_, n) => {
              const x = n % PICKER_COLS, y = Math.floor(n / PICKER_COLS);
              return <span key={n} className={"dw-c-cell" + (main && x === p.x && y === p.y ? " on" : "")} style={{ background: pickerColour(x, y) }} />;
            })}
          </div>
        ) : p.mode === "ring" ? (
          <div className="dw-c-ringwrap">
            <div className="dw-c-ring">
              <div className="dw-c-hole"><span style={{ background: pick }} /></div>
              <span className="dw-c-dot" style={{ left: 85 + r * Math.cos(a), top: 85 + r * Math.sin(a), background: hsl(p.hue, 85, 50) }} />
            </div>
            <div className="dw-c-sliders">
              {bar("Hue ◂▸", `${p.hue}°`, "linear-gradient(90deg,#f00,#ff0,#0f0,#0ff,#00f,#f0f,#f00)", (p.hue / 360) * 100)}
              {bar("Light ▴▾", `${p.light}%`, `linear-gradient(90deg,#000,${hsl(p.hue, p.sat, 50)},#fff)`, p.light)}
              {bar(<>Strength <Chip>LT</Chip><Chip>RT</Chip></>, `${p.sat}%`, `linear-gradient(90deg,${hsl(p.hue, 0, p.light)},${hsl(p.hue, 100, p.light)})`, p.sat)}
            </div>
          </div>
        ) : (
          <div className="dw-c-hex">
            <span className="hash">#</span>
            {[...p.hex].map((d, i) => <span key={i} className={main && i === p.hi ? "on" : ""}>{d.toUpperCase()}</span>)}
          </div>
        )}
        <div className="dw-c-row">
          <span><span className="dw-c-swatch" style={{ background: settings.colours[el[0]] || (palette[el[2]] as string) }} /> now</span>
          <span className="dw-c-value" style={{ fontFamily: "monospace" }}>
            {pick}{settings.favColours.includes(pick) ? <span className="dw-c-star">★</span> : null} <span className="dw-c-swatch" style={{ background: pick }} />
          </span>
        </div>
        <div className="dw-c-hints">
          {p.mode === "grid" ? "D-pad: move · ▲ from the top row: saved colours"
            : p.mode === "ring" ? <>◂▸ hue · ▴▾ light · <Chip>LT</Chip><Chip>RT</Chip>strength · ▲ at full light: saved colours</>
            : main ? <>Stick + <Chip>A</Chip><Chip>B</Chip><Chip>X</Chip><Chip>Y</Chip>on a petal: type 0-9 A-F · <Chip>LB</Chip><Chip>RB</Chip>previous / next digit · <Chip>LT</Chip>saved colours</>
            : <>Stick: move · ▼ from Favourites or <Chip>LT</Chip>back to the code</>}<br />
          <Chip>A</Chip>use · <Chip>X</Chip>favourite · <Chip>Y</Chip>next page · <Chip>B</Chip>cancel
        </div>
      </div>
    );
  }
  const basic = state.source === "basic";
  return (
    <div id="dw-config" style={pos}>
      <div className="dw-c-head">
        <span className="dw-c-title">Colours</span>
        <span className="dw-c-switch"><Chip>X</Chip>Back</span>
      </div>
      <div className={"dw-c-row compact" + (state.colour === 0 ? " on" : "")}>
        <span>Colours from</span>
        <span className="dw-c-value">{basic ? "Basic colours" : "Theme"} ({list.length})</span>
      </div>
      {COLOUR_ELEMENTS.map(([key, label, pkey], i) => {
        const own = settings.colours[key];
        const n = own ? list.indexOf(own) + 1 : 0;
        const name = basic && n > 0 ? BASIC_COLOURS[n - 1][0] : n > 0 ? `${n}/${list.length}` : "";
        return (
          <div key={key} className={"dw-c-row compact" + (i + 1 === state.colour ? " on" : "")}>
            <span>{partLabel(pad, key, label)}</span>
            <span className="dw-c-value">
              <span className="dw-c-default">{own ? name : "default"}</span>
              <span className="dw-c-swatch" style={{ background: own || (palette[pkey] as string) }} />
            </span>
          </div>
        );
      })}
      {list.length ? null : <div className="dw-c-note">No CSS Loader theme colours found: turn a theme on, or switch to Basic colours.</div>}
      <div className="dw-c-hints">
        Up / Down: choose · Left / Right: next colour<br />
        <Chip>A</Chip>colour selector · <Chip>X</Chip>back · <Chip>Y</Chip>more settings · Select or <Chip>B</Chip>done
      </div>
    </div>
  );
}

/** Wheel settings, drawn inside the ring (the petals are hidden meanwhile). */
export function ConfigWheelInner({ state, settings }: { state: ConfigState; settings: Settings }) {
  const look = settings[state.target];
  return (
    <>
      <div className="dw-i-title">Wheel settings</div>
      <div className="dw-i-targets">
        <div className={"dw-i-target" + (state.target === "active" ? " on" : "")}><Chip>LT</Chip>In use</div>
        <div className={"dw-i-target" + (state.target === "idle" ? " on" : "")}><Chip>RT</Chip>Idle</div>
      </div>
      {WHEEL_SETTINGS.map((name, i) => (
        <div key={name} className={"dw-i-row" + (i === state.setting ? " on" : "")}>
          <span>{name}</span>
          <span className="dw-c-value">{lookValue(look, i)}</span>
        </div>
      ))}
      {state.target === "idle" && !settings.idleEnabled ? (
        <div className="dw-i-note">The idle look is off: turn it on in More settings (Y).</div>
      ) : null}
      <div className="dw-i-hints">
        ▲▼ setting · ◀▶ change (hold: faster)<br />
        <Chip>A</Chip>reset · <Chip>Y</Chip>more settings · <Chip>X</Chip>colours · <Chip>B</Chip>done
      </div>
    </>
  );
}
