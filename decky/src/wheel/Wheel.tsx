/**
 * Wheel.tsx — the daisywheel, drawn with the original DaisywheelJS markup and
 * stylesheet (same ids/classes as the previous build), driven by Steam's own
 * controller events and typing through Steam's keyboard manager.
 *
 * Controls (same as DaisywheelJS):
 *   left stick / d-pad .. pick a petal (8 directions)
 *   X / Y / B / A ....... type the left / top / right / bottom symbol
 *   LB .................. backspace          RB ... space
 *   LT (hold) ........... numbers & symbols  RT (hold) ... capitals
 * Added for Steam:
 *   Menu (☰) ........... Enter              View (⧉) ... close the keyboard
 *   Centre circle (stick centred): A space, B exit, X Steam's keyboard, Y emoji
 * Emoji menu (Steam's emoji list and monochrome category icons):
 *   Categories: the 8 petals are Steam's 8 emoji categories; point + any face
 *   button opens one. Inside a category / Most used / Recently used, each
 *   flower holds 32 emoji; LT / RT go to the previous / next flower.
 *   Centre: A space, B back to the letters, Y Categories > Most used >
 *   Recently used > Skin tone > Categories, X Enter.
 *   Skin tone: the petals show the 6 tones; point + any face button picks one.
 */
import { Focusable } from "@decky/ui";
import { createPortal } from "react-dom";
import { findSP } from "@decky/ui";
import { createElement, ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { DAISYWHEEL_CSS, flowerCss, STEAM_OVERRIDES } from "./css";
import { Dir, isAvailable as stickMsgsAvailable, RAW, setWheelOpen, subscribeButtons, subscribeDirections, subscribeRightStick } from "../stickMessages";
import { fontCss, fontFor, getSettings, Look, updateSettings, useSettings } from "../settings";
import { currentGame } from "../currentGame";
import { diagSoon } from "../diag";
import { hideOffscreen, moveWindow, openFloat, Rect } from "./floatWindow";
import { measureSteamTheme, paletteCss, paletteFor, Palette, themeColours } from "./theme";
import { COMBOS, FN_LAYER, holdKey, KEY_CODES, keyForText, MOD_CODES, pressCombo, tapKey } from "./keys";
import { Face, facePos, menuGlyph, movePos, Pad, PadContext, Pos, shoulderGlyph, useCurrentPad, usePad } from "./pad";
import { playSound } from "./sounds";
import { externalCaret } from "./caret";
import { correct, isKnown, learnNext, learnWord, predictNext, predictTop, setCensor } from "./predict";
import { categoryIndices, emojiAvailable, emojiText, getCategories, installEmojiFont, mostUsedIndices, noteUsed, recentIndices, SKIN_TONES, steamIcon } from "./emoji";
import { BASIC_COLOURS, COLOUR_ELEMENTS, ColoursPanel, HEX_PETALS, nextPickerMode, RESET_HOLD_MS, resetToDefaults, openPicker, pickerCurrent, pickerSavedToggle, pickerStep, pickerStrength, pickerType, setColour, toggleFavourite, CONFIG_CSS, ConfigPanel, ConfigWheelInner, ConfigState, cycleColour, menuItems, MenuItem, newConfig, nudgeLook, resetLookSetting, WHEEL_SETTINGS } from "./Config";

// Steam's GamepadButton values (same as @decky/ui's GamepadButton enum).
const B = {
  OK: 1, CANCEL: 2, SECONDARY: 3, OPTIONS: 4,
  BUMPER_LEFT: 5, BUMPER_RIGHT: 6, TRIGGER_LEFT: 7, TRIGGER_RIGHT: 8,
  DIR_UP: 9, DIR_DOWN: 10, DIR_LEFT: 11, DIR_RIGHT: 12,
  SELECT: 13, START: 14, RSTICK_CLICK: 16,
} as const;

const NUM_PETALS = 8;
/**
 * Each layer is written in reading order, four keys per petal. orderKeys puts each
 * petal's 1st-4th key where the "Letter order" setting says (by default a top,
 * b left, c right, d bottom), in the petals' button order (left, top, right, bottom).
 */
function orderKeys(keys: string[], order: Pos[]): string[] {
  const out = keys.map(() => "");
  keys.forEach((k, i) => { out[i - (i % 4) + POS_INDEX[order[i % 4]]] = k; });
  // Undo is always on the left and Redo on the right, whatever the letter order.
  for (let p = 0; p < out.length; p += 4) {
    const group = keys.slice(p, p + 4);
    if (!group.includes("Undo")) continue;
    const rest = group.filter((k) => k && k !== "Undo" && k !== "Redo"); // the others go top, then bottom
    out.splice(p, 4, "Undo", rest[0] ?? "", "Redo", rest[1] ?? "");
  }
  return out;
}
const SYMBOL_SETS: string[][] = [
  "abcdefghijklmnopqrstuvwxyz?!;\\&-".split(""),
  "ABCDEFGHIJKLMNOPQRSTUVWXYZ+.@#$%".split(""),
  [..."0123456789*,_=\"'()[]{}:~^<>|".split(""), "", "", "", ""],
  FN_LAYER, // both triggers held: F1-F12, Ins / Home / PgUp / Del / End / PgDn, Ctrl / Shift / Alt
];
/** The function layer's centre: arrow keys, each on the button in its direction. */
const centreArrows = (): CentreButton[] => [
  ["left", svg("M28 18H8m8-8-8 8 8 8")], ["top", svg("M18 28V8m-8 8 8-8 8 8")],
  ["right", svg("M8 18h20m-8-8 8 8-8 8")], ["bottom", svg("M18 8v20m-8-8 8 8 8-8")],
];
const ARROW_AT: Record<string, string> = { left: "Left", top: "Up", right: "Right", bottom: "Down" };
// Petal button order is left, top, right, bottom = X, Y, B, A.
/** Last 200 button events, for diagnosing (window.__dwBtnLog). */
function btnLog(...a: any[]): void {
  const w = window as any, l = (w.__dwBtnLog ??= []);
  l.push([Date.now() % 100000, ...a]);
  if (l.length > 200) l.shift();
}
const FACE_TO_SLOT: Record<number, number> = { [B.SECONDARY]: 0, [B.OPTIONS]: 1, [B.CANCEL]: 2, [B.OK]: 3 };
/** Steam's face-button ids as the buttons they stand for (see pad.ts). */
const FACE_OF: Record<number, Face> = { [B.OK]: "ok", [B.CANCEL]: "cancel", [B.SECONDARY]: "secondary", [B.OPTIONS]: "options" };
const POS_INDEX: Record<Pos, number> = { left: 0, top: 1, right: 2, bottom: 3 };
/** The petal button (0 left, 1 top, 2 right, 3 bottom) a face button presses on this controller. */
const slotFor = (pad: Pad, btn: number) => POS_INDEX[facePos(pad, FACE_OF[btn])];
/** The centre's buttons, placed where their controller buttons are. */
const placeCentre = (pad: Pad, list: CentreButton[]): CentreButton[] => list.map(([pos, icon]) => [movePos(pad, pos as Pos), icon]);
// Centre circle, used while the stick is centred: [position, label, extra class].
// left = X, top = Y, right = B, bottom = A (same colours as the petals).
// Centre circle buttons: [position, icon]. left = X, top = Y, right = B, bottom = A.
type CentreButton = [string, ReactNode];

/** Monochrome icons in the style of Steam's own (white, currentColor). */
const svg = (d: string) => (
  <svg viewBox="0 0 36 36" fill="none" stroke="currentColor" strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>
);
/** Keys on the function layer drawn as icons instead of their names. */
const KEY_ICONS: Record<string, ReactNode> = {
  Cut: svg("M6 26a4 4 0 1 0 8 0a4 4 0 1 0-8 0M22 26a4 4 0 1 0 8 0a4 4 0 1 0-8 0M12.5 23 26 6M23.5 23 10 6"),
  Copy: svg("M11 8H8v22h16V8h-3M12 5h8v6h-8zM16 19h17m-5-5 5 5-5 5"), // clipboard, arrow out
  Paste: svg("M11 8H8v22h16V8h-3M12 5h8v6h-8zM33 19H16m5-5-5 5 5 5"), // clipboard, arrow in
  Clips: svg("M12 8H9v22h18V8h-3M13 5h10v6H13zM14 18h8M14 24h8"),
  Undo: svg("M12 8 6 14l6 6M6 14h15a7.5 7.5 0 0 1 0 15h-6"),
  Redo: svg("M24 8l6 6-6 6M30 14H15a7.5 7.5 0 0 0 0 15h6"),
};
const ICON_ENTER = svg("M28 8v11a3 3 0 0 1-3 3H9m6-7-7 7 7 7");
const ICON_SPACE = svg("M6 15v7h24v-7");
const ICON_CLOSE = svg("M10 10l16 16M26 10 10 26");
const ICON_BACK = svg("M15 10 7 18l8 8M8 18h21");
const ICON_CYCLE = svg("M27 14a10 10 0 0 0-17.5-4M9 22a10 10 0 0 0 17.5 4M9.5 4v6h6M26.5 32v-6h-6");

/** Steam's icon if this Steam has it, else our drawn one. */
function iconOr(name: string, fallback: ReactNode): ReactNode {
  const C = steamIcon(name);
  return C ? createElement(C, {}) : fallback;
}

function centreMain(): CentreButton[] {
  return [["left", ICON_ENTER], ["top", iconOr("Emoji", svg("M18 31a13 13 0 1 0 0-26 13 13 0 0 0 0 26zM12 21s2 4 6 4 6-4 6-4M13 14h.01M23 14h.01"))], ["right", iconOr("Close", ICON_CLOSE)], ["bottom", ICON_SPACE]];
}
function centreEmoji(): CentreButton[] {
  return [["left", ICON_ENTER], ["top", ICON_CYCLE], ["right", iconOr("Keyboard", ICON_BACK)], ["bottom", ICON_SPACE]];
}
/** Shoulder-button labels around the flower: [button, label]. */
type ControlLabels = { lb: string; rb: string; lt: string; rt: string };
const CONTROLS_MAIN: ControlLabels = { lb: "Backspace", rb: "Space", lt: "Numbers", rt: "Caps" };
/** With either trigger held, pressing the other one too gives the function keys: both triggers say so. */
const withFnLabels = (c: ControlLabels, set: number): ControlLabels => (set ? { ...c, lt: "Function", rt: "Function" } : c);
const CONTROLS_WORDS: ControlLabels = { lb: "Backspace", rb: "Word (hold: 2nd)", lt: "Numbers", rt: "Caps" };
const CONTROLS_EMOJI: ControlLabels = { lb: "Backspace", rb: "Space", lt: "Prev page", rt: "Next page" };
const CONTROLS_CONFIG: ControlLabels = { lb: "", rb: "", lt: "In use", rt: "Idle" }; // bumpers unused in settings
const CONTROLS_PICKER: ControlLabels = { lb: "", rb: "", lt: "", rt: "" };
const CONTROLS_RING: ControlLabels = { lb: "", rb: "", lt: "Weaker", rt: "Stronger" };
const CONTROLS_CODE: ControlLabels = { lb: "Prev digit", rb: "Next digit", lt: "Saved colours", rt: "" };
const CONTROLS_CODE_SAVED: ControlLabels = { lb: "", rb: "", lt: "Back to code", rt: "" };
/** The centre while the colour selector is open: A use, B cancel, X favourite, Y next page. */
const CENTRE_PICKER: CentreButton[] = [["left", "★"], ["top", "⇄"], ["right", "✕"], ["bottom", "✓"]];
/** The Code page's petals: 0-9 A-F. */
const HEX_PETAL_CONTENT: { items: string[] }[] = Array.from({ length: 8 }, (_, i) => ({ items: [...(HEX_PETALS[i] ?? "    ")].map((c) => c.trim().toUpperCase()) }));

// Geometry of the labels: they follow the outer ring of the flower.
// The ring (48px by default) grows and shrinks with the word size.
const BASE_RING = 48;
const BASE_WORD = 19;
const flowerD = (ring: number) => 640 + 2 * ring; // flower incl. its outer ring
/** Width of the outer ring: two rows of words (tap and hold), sized by the word size. */
export function ringFor(wordSize: number): number { return Math.max(36, Math.round((BASE_RING * 1.25 * wordSize) / BASE_WORD)); }
/** Petal letters follow the text size: 22px at the default 19px, kept inside the 48px button circles. */
const ARC_MARGIN = 46;         // room above/below the ring for the labels
const LABEL_RING = 34;         // width of the outer ring the labels sit in
const ARC_SPAN = 40;           // degrees each label's arc covers
const ARC_CENTRE = 45;         // degrees from straight up/down to each label's middle: lined up with the diagonal petals

/** SVG arc path around (c,c), from angle a1 to a2 (degrees clockwise from 12 o'clock). */
function arcPath(c: number, r: number, a1: number, a2: number): string {
  const pt = (a: number) => {
    const rad = ((a - 90) * Math.PI) / 180;
    return `${(c + r * Math.cos(rad)).toFixed(1)} ${(c + r * Math.sin(rad)).toFixed(1)}`;
  };
  const sweep = a2 > a1 ? 1 : 0; // 1 = clockwise
  return `M ${pt(a1)} A ${r} ${r} 0 0 ${sweep} ${pt(a2)}`;
}

/** Most suggested words: two per stick direction, tap row and hold row (the Deck's stick reports 8 directions). */
const NUM_WORDS = NUM_PETALS * 2;
/** The ring's spots straight left and right (both rows) stay empty. */
const isSideSpot = (i: number) => i % NUM_PETALS === 2 || i % NUM_PETALS === 6;
const WORD_SPOTS = Array.from({ length: NUM_WORDS }, (_, i) => i).filter((i) => !isSideSpot(i));
/** Lay words out on the ring, most likely first, skipping the side spots. */
function onRing(list: string[]): string[] {
  if (!list.length) return [];
  const out: string[] = Array(NUM_WORDS).fill("");
  list.slice(0, WORD_SPOTS.length).forEach((w, k) => { out[WORD_SPOTS[k]] = w; });
  while (out.length && !out[out.length - 1]) out.pop();
  return out;
}
const RB_HOLD_MS = 500; // hold RB this long to take the second word in the direction

/**
 * Suggested words written along the flower's outer ring, in two rows. Word i
 * (0 = most likely) is in direction i % 8 (0 = top, clockwise): words 0-7 on
 * the inner row (tap RB), words 8-15 on the outer row (hold RB). Bottom ones
 * run the other way so they read upright.
 */
function RingWords({ words, chosen, ring, fontSize }: { words: string[]; chosen: number; ring: number; fontSize: number }) {
  const D = flowerD(ring);
  const size = D + 2 * ARC_MARGIN, c = size / 2;
  const rTap = D / 2 - ring * 0.75, rHold = D / 2 - ring * 0.27; // inner and outer row
  const sector = 360 / NUM_PETALS;
  const half = sector / 2 - 3;
  return (
    <svg id="daisywheel-words" width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      <defs>
        {words.map((_, i) => {
          const a = (i % NUM_PETALS) * sector;
          const r = i < NUM_PETALS ? rTap : rHold;
          const flip = a > 90 && a < 270;
          return <path key={i} id={`dw-word-${i}`} d={flip ? arcPath(c, r, a + half, a - half) : arcPath(c, r, a - half, a + half)} />;
        })}
      </defs>
      {/* The inner (tap) row sits on a band a tone between the flower and the ring. */}
      <circle cx={c} cy={c} r={D / 2 - ring * 0.75 - 1.5} fill="none" strokeWidth={ring / 2 + 3} style={{ stroke: "var(--dw-word-band)" }} />
      {words.map((w, i) => (
        <text key={i} className={"dw-word" + (i >= NUM_PETALS ? " hold" : "") + (i === chosen ? " chosen" : "")} dominantBaseline="central" style={{ fontSize: i === chosen ? fontSize + 2 : fontSize }}>
          <textPath href={`#dw-word-${i}`} startOffset="50%" textAnchor="middle">{w}</textPath>
        </text>
      ))}
    </svg>
  );
}

/** LB/RB above the ring and LT/RT below it, written along the ring. */
function ShoulderLabels({ controls, ring, selectHint = false, message = "" }: { controls: ControlLabels; ring: number; selectHint?: boolean; message?: string }) {
  const D = flowerD(ring);
  const size = D + 2 * ARC_MARGIN, c = size / 2;
  const rTop = D / 2 + 9;       // baseline just outside the ring (text grows outwards)
  const rBottom = D / 2 + 27;   // baseline further out (text grows inwards, towards the ring)
  const h = ARC_SPAN / 2;
  // Top arcs run clockwise (left to right over the top); bottom arcs run
  // anticlockwise (left to right under the bottom) so the text stays upright.
  const pad = useCurrentPad();
  const arcs: [string, string, string][] = [
    ["lb", shoulderGlyph(pad, "lb"), arcPath(c, rTop, -ARC_CENTRE - h, -ARC_CENTRE + h)],
    ["rb", shoulderGlyph(pad, "rb"), arcPath(c, rTop, ARC_CENTRE - h, ARC_CENTRE + h)],
    ["lt", shoulderGlyph(pad, "lt"), arcPath(c, rBottom, 180 + ARC_CENTRE + h, 180 + ARC_CENTRE - h)],
    ["rt", shoulderGlyph(pad, "rt"), arcPath(c, rBottom, 180 - ARC_CENTRE + h, 180 - ARC_CENTRE - h)],
  ];
  return (
    <svg id="daisywheel-shoulders" width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      <defs>
        {arcs.map(([id, , d]) => <path key={id} id={`dw-arc-${id}`} d={d} />)}
      </defs>
      {/* Outer ring that holds the button labels. */}
      {/* Starts 3px inside the middle ring so no seam shows where they meet. */}
      <circle cx={c} cy={c} r={D / 2 + (LABEL_RING - 3) / 2} fill="none" strokeWidth={LABEL_RING + 3} style={{ stroke: "var(--dw-label-ring)" }} />
      {selectHint ? (
        <>
          <path id="dw-arc-select" d={arcPath(c, rBottom, 180 + 22, 180 - 22)} fill="none" />
          <text className="dw-shoulder dw-select-hint">
            <textPath href="#dw-arc-select" startOffset="50%" textAnchor="middle">
              <tspan className="dw-big-chip" dy="4">{menuGlyph(pad, "select")}</tspan>
              <tspan dx="8" dy="-4">Options</tspan>
            </textPath>
          </text>
          {message ? null : (
            <>
              <path id="dw-arc-start" d={arcPath(c, rTop, -22, 22)} fill="none" />
              <text className="dw-shoulder dw-start-hint">
                <textPath href="#dw-arc-start" startOffset="50%" textAnchor="middle">
                  <tspan className="dw-big-chip">{menuGlyph(pad, "start")}</tspan>
                  <tspan dx="8">Close</tspan>
                </textPath>
              </text>
            </>
          )}
        </>
      ) : null}
      {message ? (() => {
        // A message (held keys, function keys, emoji page) takes the Close label's place at the top.
        const span = 24, len = (rTop * 2 * span * Math.PI) / 180;
        const tooLong = message.length * 22 * 0.56 > len; // roughly: squeeze it to fit between LB and RB
        return (
          <>
            <path id="dw-arc-message" d={arcPath(c, rTop, -span, span)} fill="none" />
            <text className="dw-shoulder dw-message">
              <textPath href="#dw-arc-message" startOffset="50%" textAnchor="middle" {...(tooLong ? { textLength: len, lengthAdjust: "spacingAndGlyphs" } : {})}>{message}</textPath>
            </text>
          </>
        );
      })() : null}
      {arcs.filter(([id]) => controls[id as keyof ControlLabels]).map(([id, chip]) => (
        <text key={id} className="dw-shoulder">
          <textPath href={`#dw-arc-${id}`} startOffset="50%" textAnchor="middle">
            <tspan className="dw-shoulder-chip">{chip}</tspan>
            <tspan dx="10">{controls[id as keyof ControlLabels]}</tspan>
          </textPath>
        </text>
      ))}
    </svg>
  );
}

const PAGE = NUM_PETALS * 4; // emoji per flower
/** User-perceived characters (an emoji with a skin tone counts as one). */
function graphemes(s: string): string[] {
  try {
    const Seg = (Intl as any).Segmenter;
    if (Seg) return Array.from(new Seg(undefined, { granularity: "grapheme" }).segment(s), (x: any) => x.segment as string);
  } catch { /* ignore */ }
  return Array.from(s);
}
/** The skin tone screen: one tone per petal from the top, clockwise; the rest empty. */
const TONE_PETALS: PetalContent[] = Array.from({ length: NUM_PETALS }, (_, i) => ({
  icon: SKIN_TONES[i] ? <span className="dw-emoji dw-tone-petal">{SKIN_TONES[i][1]}</span> : "",
}));
const SAMPLE_WORDS = onRing(["the", "to", "and", "you", "is", "it"]); // shown in settings mode, for the word size

type EmojiView = "picker" | "category" | "most" | "recent" | "tone";
interface EmojiState { view: EmojiView; cat: number; page: number }
/** What one petal shows: four symbols, or one category icon. */
type PetalContent = { items: string[] } | { icon: ReactNode };
const STYLE_ID = "daisywheel-style";

/**
 * Add the wheel's stylesheet, or bring it up to date: Steam's page outlives a
 * plugin reload, so a stylesheet left by an older version must be replaced.
 */
function ensureStyles(doc: Document) {
  const css = DAISYWHEEL_CSS + "\n" + flowerCss(NUM_PETALS) + "\n" + STEAM_OVERRIDES + "\n" + CONFIG_CSS +
    "\n#daisywheel-js .petal-container.selected .petal { transform: scale(1.1); }";
  let style = doc.getElementById(STYLE_ID) as HTMLStyleElement | null;
  if (!style) {
    style = doc.createElement("style");
    style.id = STYLE_ID;
    doc.head.appendChild(style);
  }
  if (style.textContent !== css) style.textContent = css;
  installEmojiFont(doc);
}

/** Held directions -> petal 1..8 (1 = north, clockwise), or 0 for none. */
function petalFromDirs(dirs: Set<number>): number {
  const x = (dirs.has(B.DIR_RIGHT) ? 1 : 0) - (dirs.has(B.DIR_LEFT) ? 1 : 0);
  const y = (dirs.has(B.DIR_DOWN) ? 1 : 0) - (dirs.has(B.DIR_UP) ? 1 : 0);
  if (x === 0 && y === 0) return 0;
  const deg = (Math.atan2(x, -y) * 180) / Math.PI; // 0 = north, clockwise
  return (Math.round(((deg + 360) % 360) / (360 / NUM_PETALS)) % NUM_PETALS) + 1;
}

/** Held directions from controller messages -> petal 1..8, or 0. */
function petalFromHeld(held: Set<Dir>): number {
  const x = (held.has("right") ? 1 : 0) - (held.has("left") ? 1 : 0);
  const y = (held.has("down") ? 1 : 0) - (held.has("up") ? 1 : 0);
  if (x === 0 && y === 0) return 0;
  const deg = (Math.atan2(x, -y) * 180) / Math.PI;
  return (Math.round(((deg + 360) % 360) / (360 / NUM_PETALS)) % NUM_PETALS) + 1;
}

// Unscaled size of the whole wheel (title + flower + control labels), for a given ring width.
const wheelW = (ring: number) => flowerD(ring);
const wheelH = (ring: number) => 880 + 2 * (ring - BASE_RING);
/** The outer label ring sticks out this far on each side of the flower (plus a little for its shadow). */
const SIDE_PAD = LABEL_RING + 4;
/** Width needed for the whole wheel, label ring included. */
const fullW = (ring: number) => wheelW(ring) + 2 * SIDE_PAD;

interface Layout { s: number; left: number; top: number }

/** Size and place the wheel in a window: fit, then apply the Size and Position settings. */
function layoutFor(w: number, h: number, st: Look, standalone: boolean, ring: number): Layout {
  const WHEEL_W = fullW(ring), WHEEL_H = wheelH(ring);
  const fit = Math.min(w / WHEEL_W, h / WHEEL_H);
  // In the separate keyboard window the window itself is sized and moved instead.
  const s = standalone ? fit : fit * Math.max(0.2, Math.min(1, st.size / 100));
  const freeX = w - WHEEL_W * s, freeY = h - WHEEL_H * s;
  const px = standalone ? 0 : st.posX, py = standalone ? 0 : st.posY;
  // The flower starts SIDE_PAD in from the left of the space it needs.
  return { s, left: (freeX / 2) * (1 + px / 100) + SIDE_PAD * s, top: (freeY / 2) * (1 + py / 100) };
}

/**
 * Outside Big Picture, Steam + X opens a separate small "standalone keyboard"
 * window, sized and placed for Steam's keyboard (a wide strip at the bottom).
 * Resize it to fit the wheel and centre it near the bottom of the screen.
 * Steam does the same for its own keyboard with SteamClient.Window.ResizeTo/MoveTo.
 */
/** Width of a settings panel (More settings / Colours) beside the wheel, in a window `h` px high. */
const panelScale = (h: number) => Math.max(0.6, Math.min(1.6, h / 800));
const panelSpace = (h: number) => Math.ceil(488 * panelScale(h)); // widest panel (400 + 40 padding) + 24 px each side
/**
 * The window for the wheel. With a settings panel open it is made wider so the
 * panel sits beside the wheel (right, or left if there's no room on the right);
 * the wheel itself stays where it was.
 */
function standaloneRect(win: any, st: Look, ring: number, panel = false): Rect & { panelLeft: boolean } {
  const WHEEL_W = fullW(ring), WHEEL_H = wheelH(ring);
  const scr = win.screen;
  const availW = scr.availWidth, availH = scr.availHeight;
  const sl = scr.availLeft ?? 0, top = scr.availTop ?? 0;
  const size = Math.max(0.2, Math.min(1, st.size / 100));
  const s = Math.min((availH * 0.9) / WHEEL_H, (availW * 0.9) / WHEEL_W) * size;
  const w = Math.ceil(WHEEL_W * s), h = Math.ceil(WHEEL_H * s);
  const left = Math.round(sl + ((availW - w) / 2) * (1 + st.posX / 100));
  const extra = panel ? panelSpace(h) : 0;
  const panelLeft = extra > 0 && left + w + extra > sl + availW;
  return {
    width: w + extra, height: h,
    left: panelLeft ? left - extra : left,
    top: Math.round(top + ((availH - h) / 2) * (1 + st.posY / 100)),
    panelLeft,
  };
}

function fitStandaloneWindow(win: any, st: Look, ring: number, panel = false): void {
  if (!win) return;
  try { moveWindow(win, standaloneRect(win, st, ring, panel)); } catch (e) { console.debug("[daisywheel] resizing the keyboard window failed", e); }
}

interface Props {
  manager: any; // Steam's VirtualKeyboardManager
  onUseNative?: () => void; // switch this keyboard back to Steam's own
  windowInstance?: any;
}

/** Emoji indices shown in the current emoji view (empty for the category picker). */
function emojiList(st: EmojiState): number[] {
  if (st.view === "category") { const c = getCategories()[st.cat]; return c ? categoryIndices(c) : []; }
  if (st.view === "most") return mostUsedIndices();
  if (st.view === "recent") return recentIndices();
  return [];
}

export function WheelSurface({ manager, windowInstance }: Props) {
  const [emoji, setEmoji] = useState<EmojiState | null>(null);
  const [centrePressed, setCentrePressed] = useState<string | null>(null);
  const anchor = useRef<HTMLDivElement>(null);
  const [doc, setDoc] = useState<Document | null>(null);
  const [dirs, setDirs] = useState<Set<number>>(new Set());
  const [setIndex, setSetIndex] = useState(0);
  // Ctrl / Shift / Alt held down: pressed once on the both-triggers layer, they stay down
  // until the next other key (so Ctrl, then C is Ctrl + C), or until pressed again.
  const [mods, setMods] = useState<string[]>([]);
  const modsRef = useRef<string[]>([]);
  modsRef.current = mods;
  const toggleMod = (m: string) => {
    const on = !modsRef.current.includes(m);
    holdKey(MOD_CODES[m], on);
    const next = on ? [...modsRef.current, m] : modsRef.current.filter((x) => x !== m);
    modsRef.current = next;
    setMods(next);
  };
  const releaseMods = () => {
    if (!modsRef.current.length) return;
    for (const m of modsRef.current) holdKey(MOD_CODES[m], false);
    modsRef.current = [];
    setMods([]);
  };
  // Never leave a key held down when the keyboard closes. Steam can keep the keyboard
  // (and so the wheel) around while it's hidden, e.g. after Alt + Tab switches window,
  // so held keys are also let go as soon as it's hidden.
  useEffect(() => {
    const shown = (): boolean | undefined => {
      const o = manager?.IsShowingVirtualKeyboard;
      const v = o && typeof o === "object" ? (o.Value ?? o.value ?? o.m_currentValue) : o;
      return typeof v === "boolean" ? v : undefined;
    };
    // Only on a change from shown to hidden: in desktop mode the wheel draws in its own
    // window and Steam may report its keyboard as hidden the whole time.
    let was = shown();
    const id = window.setInterval(() => {
      const now = shown();
      if (was === true && now === false && modsRef.current.length) releaseMods();
      if (now !== undefined) was = now;
    }, 250);
    return () => { window.clearInterval(id); for (const m of modsRef.current) holdKey(MOD_CODES[m], false); };
  }, []);
  const [pressed, setPressed] = useState<string | null>(null); // "petal-slot"
  const [win, setWin] = useState({ w: 1280, h: 800 });
  const settings = useSettings();
  // Font settings: this game's own, if it has any, else the general ones.
  const game = useMemo(() => currentGame(windowInstance), [windowInstance]);
  const fontPrefs = fontFor(settings, game?.appid ?? null);
  const ring = ringFor(fontPrefs.wordSize);
  const ringRef = useRef(ring);
  ringRef.current = ring;
  const [word, setWord] = useState(""); // the word being typed, for prediction
  const [prevWord, setPrevWord] = useState(""); // the last finished word, for next-word prediction
  const [sentenceStart, setSentenceStart] = useState(true);
  const rbHeldRef = useRef(false);
  const acceptRef = useRef<() => boolean>(() => false);
  const releaseRbRef = useRef<() => void>(() => {});
  useEffect(() => { setWheelOpen(true); return () => setWheelOpen(false); }, []);
  const [rsDeg, setRsDeg] = useState<number | null>(null); // right stick direction, for picking a word
  useEffect(() => subscribeRightStick(setRsDeg), []);
  const activityRef = useRef<() => void>(() => {});
  const [measured, setMeasured] = useState<Partial<Palette> | null>(null);
  const standaloneRef = useRef(false);
  const triggers = useRef({ lt: false, rt: false });

  useEffect(() => {
    const d = anchor.current?.ownerDocument ?? null;
    if (!d) return;
    ensureStyles(d);
    setDoc(d);
    const w = d.defaultView!;
    let drawsElsewhere = false; // true when the wheel is in the floating window
    const resize = () => { if (!drawsElsewhere) setWin({ w: w.innerWidth, h: w.innerHeight }); };
    resize();
    w.addEventListener("resize", resize);
    // "Match" colours: the Deck Home screen look.
    try { setMeasured(measureSteamTheme(d)); } catch { /* ignore */ }
    // Separate keyboard window (Steam + X outside Big Picture): make it fit the wheel.
    // Steam sizes that window to its keyboard when it appears, so do it again shortly after.
    const timers: number[] = [];
    let standalone = false;
    try { standalone = !!windowInstance?.IsStandaloneKeyboardWindow?.(); } catch { /* ignore */ }
    standaloneRef.current = standalone;
    let float: Window | null = null;
    let stopFloat = () => {};
    if (standalone && settings.desktopFloat) {
      // Draw in our own see-through window and move Steam's boxed one off screen.
      float = openFloat(w, standaloneRect(w, settings.active, ringRef.current));
      if (float) {
        drawsElsewhere = true;
        const fd = float.document;
        ensureStyles(fd);
        try { (fd.documentElement as HTMLElement).style.colorScheme = "dark"; } catch { /* ignore */ }
        setDoc(fd);
        const fw = float;
        const fresize = () => setWin({ w: fw.innerWidth, h: fw.innerHeight });
        fresize();
        fw.addEventListener("resize", fresize);
        // Steam re-places its keyboard window when it appears and when it changes size.
        const hide = () => hideOffscreen(w);
        [0, 150, 500, 1500].forEach((ms) => timers.push(window.setTimeout(hide, ms)));
        w.addEventListener("resize", hide);
        stopFloat = () => {
          fw.removeEventListener("resize", fresize);
          w.removeEventListener("resize", hide);
          try { fw.close(); } catch { /* ignore */ }
        };
      }
    }
    if (standalone && !float) [0, 150, 500].forEach((ms) => timers.push(window.setTimeout(() => fitStandaloneWindow(w, settings.active, ringRef.current), ms)));
    return () => { w.removeEventListener("resize", resize); timers.forEach((t) => window.clearTimeout(t)); stopFloat(); };
  }, []);

  // Steam's keyboard area (its box, border and blur) still sits behind the wheel:
  // make it see-through while the wheel is shown, and put it back afterwards.
  useEffect(() => {
    anchor.current?.setAttribute("data-daisywheel-anchor", "1");
    diagSoon();
    const start = anchor.current?.parentElement;
    if (!start) return;
    const chain: HTMLElement[] = [];
    for (let el: HTMLElement | null = start; el && el.tagName !== "BODY" && chain.length < 14; el = el.parentElement) chain.push(el);
    // Only up to the outermost element that belongs to Steam's keyboard.
    let top = -1;
    chain.forEach((el, i) => { if (/virtual ?keyboard|VirtualKeyboard|Keyboard/i.test(`${el.id} ${typeof el.className === "string" ? el.className : ""}`)) top = i; });
    const targets = top >= 0 ? chain.slice(0, top + 1) : chain.slice(0, 3);
    const saved = targets.map((el) => el.getAttribute("style"));
    for (const el of targets) {
      for (const [k, v] of [["background", "transparent"], ["border-color", "transparent"], ["box-shadow", "none"], ["backdrop-filter", "none"], ["-webkit-backdrop-filter", "none"], ["filter", "none"]]) {
        el.style.setProperty(k, v, "important");
      }
    }
    return () => targets.forEach((el, i) => { if (saved[i] === null) el.removeAttribute("style"); else el.setAttribute("style", saved[i]!); });
  }, [doc]);

  // ---- in use / idle: after `idleAfter` seconds without input, switch to the idle look.
  const [idle, setIdle] = useState(false);
  const idleTimer = useRef<number | undefined>(undefined);
  const activity = () => {
    setIdle(false);
    window.clearTimeout(idleTimer.current);
    const st = settingsRef.current;
    if (st.idleEnabled) idleTimer.current = window.setTimeout(goIdle, Math.max(1, st.idleAfter) * 1000);
  };
  // Don't go idle while a button or the stick is held: check again later.
  const heldBtns = useRef(new Set<number>());
  const petalRef = useRef(0);
  const goIdle = () => {
    if (heldBtns.current.size || petalRef.current) { activity(); return; }
    setIdle(true);
  };
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  useEffect(() => { activity(); return () => window.clearTimeout(idleTimer.current); }, [settings.idleEnabled, settings.idleAfter]);
  activityRef.current = activity;
  // ---- settings mode (Select): the wheel shows the look being edited.
  const [config, setConfig] = useState<ConfigState | null>(null);
  const configRef = useRef(config);
  configRef.current = config;

  // Apply colour settings to the wheel's document. While the colour selector
  // is open, the part being coloured shows the colour under the cursor.
  const pickerKey = config?.page === "colours" && config.picker && config.colour > 0 ? COLOUR_ELEMENTS[config.colour - 1][0] : null;
  const pickerHex = pickerKey && config?.picker ? pickerCurrent(config.picker, settings) : null;
  const codeMode = config?.page === "colours" && config.picker?.mode === "code";
  // Typing on the Code page (not while on the saved colours, where the stick moves instead).
  const codeTyping = codeMode && config?.picker?.row === "main";
  const shown = useMemo(() => (pickerKey && pickerHex
    ? { ...settings, colours: { ...settings.colours, [pickerKey]: pickerHex }, profile: settings.profile === "classic" ? "custom" as const : settings.profile }
    : settings), [settings, pickerKey, pickerHex]);
  const pad = usePad();
  const palette = useMemo(() => paletteFor(shown, measured, pad.kind), [shown, measured, pad.kind]);
  const basePalette = useMemo(() => (shown === settings ? palette : paletteFor(settings, measured, pad.kind)), [shown, settings, palette, measured, pad.kind]);
  // The colour page's chosen part, so the wheel can show it (a pressed button, a highlighted word).
  const rowKey = config?.page === "colours" && config.colour > 0 ? COLOUR_ELEMENTS[config.colour - 1][0] : null;
  useEffect(() => {
    if (!doc) return;
    let el = doc.getElementById("daisywheel-theme") as HTMLStyleElement | null;
    if (!el) { el = doc.createElement("style"); el.id = "daisywheel-theme"; doc.head.appendChild(el); }
    el.textContent = paletteCss(palette, settings.outlineButtons);
  }, [doc, palette, settings.outlineButtons]);

  const capture = config?.capture ?? null;
  // "Reset to defaults": when A went down on it (null when not held), and a tick to redraw the countdown.
  const [resetAt, setResetAt] = useState<number | null>(null);
  const [, setResetTick] = useState(0);
  const resetLeft = resetAt === null ? null : Math.max(0, RESET_HOLD_MS - (Date.now() - resetAt));
  useEffect(() => {
    if (resetAt === null) return;
    const id = window.setInterval(() => {
      if (Date.now() - resetAt >= RESET_HOLD_MS) { window.clearInterval(id); setResetAt(null); resetToDefaults(); playSound("nav"); }
      else setResetTick((t) => t + 1);
    }, 100);
    return () => window.clearInterval(id);
  }, [resetAt]);
  const cancelReset = () => setResetAt(null);
  const cancelResetRef = useRef(cancelReset);
  cancelResetRef.current = cancelReset;
  const items = useMemo(() => menuItems(settings, game, capture, resetLeft), [settings, game, capture, resetLeft]);
  const itemsRef = useRef<MenuItem[]>(items);
  itemsRef.current = items;
  /** Menu page: up/down chooses a setting, left/right changes it. */
  const menuStep = (dx: number, dy: number) => {
    const c = configRef.current;
    if (!c) return;
    const n = itemsRef.current.length;
    if (c.capture) return; // choosing the letter order: only the face buttons count
    cancelReset(); // moving away stops "Reset to defaults"
    if (dy) setConfig({ ...c, item: (c.item + dy + n) % n });
    else if (dx) itemsRef.current[c.item]?.change(dx);
  };
  const look = config ? settings[config.target] : settings.idleEnabled && idle ? settings.idle : settings.active;

  // The separate keyboard window is sized for the "in use" look.
  const a = settings.active;
  // A settings panel open: the window grows sideways to make room for it beside the wheel.
  const panelOpen = !!config && (config.page === "menu" || config.page === "colours");
  useEffect(() => {
    if (doc && standaloneRef.current) fitStandaloneWindow(doc.defaultView, a, ring, panelOpen);
  }, [doc, a.size, a.posX, a.posY, ring, panelOpen]);
  // The window grows / shrinks a moment after the panel opens / closes: until it
  // has, keep the wheel where it is and don't draw the panel (it would land on the wheel).
  const [panelLate, setPanelLate] = useState(false); // fallback if the size never matches
  useEffect(() => {
    setPanelLate(false);
    if (!panelOpen) return;
    const t = window.setTimeout(() => setPanelLate(true), 700);
    return () => window.clearTimeout(t);
  }, [panelOpen]);
  let wheelArea = win.w, wheelOffset = 0, panelReady = true;
  if (standaloneRef.current && doc?.defaultView) {
    const normal = standaloneRect(doc.defaultView, a, ring, false).width;
    const wide = standaloneRect(doc.defaultView, a, ring, true);
    if (panelOpen) panelReady = panelLate || win.w >= wide.width - 2;
    if (panelOpen && panelReady) wheelArea = Math.max(1, win.w - panelSpace(win.h));
    else if (win.w > normal + 2) wheelArea = normal; // still wide from a panel: wheel stays put
    if (wide.panelLeft) wheelOffset = win.w - wheelArea;
  }
  // In that window, an idle look shrinks/fades the wheel inside the window instead.
  const base = standaloneRef.current && look !== a
    ? layoutFor(wheelArea, win.h, { ...look, posX: look.posX, posY: look.posY, size: Math.min(100, (look.size / Math.max(1, a.size)) * 100) }, false, ring)
    : layoutFor(wheelArea, win.h, look, standaloneRef.current, ring);
  const layout = wheelOffset ? { ...base, left: base.left + wheelOffset } : base;

  // Directions come from Steam's controller messages (press + release for each
  // direction, so diagonals work). If those aren't available, fall back to
  // menu-navigation events, which only report presses: the last direction is
  // kept until no direction event has arrived for a moment.
  const useMsgs = useRef(stickMsgsAvailable()).current;
  const [heldDirs, setHeldDirs] = useState<Set<Dir>>(new Set());
  // D-pad = arrow keys (with repeat while held); left stick = petals.
  const dpadRef = useRef<(dir: Dir, down: boolean) => void>(() => {});
  useEffect(() => (useMsgs ? subscribeDirections(
    (h) => { setHeldDirs(new Set(h)); activityRef.current(); },
    (dir, down) => dpadRef.current(dir, down),
  ) : undefined), []);
  const navTimer = useRef<number | undefined>(undefined);
  const petal = useMemo(() => (useMsgs ? petalFromHeld(heldDirs) : petalFromDirs(dirs)), [heldDirs, dirs]);
  petalRef.current = petal;
  // Steam keyboard's "focus moved" sound when the stick picks another petal.
  const lastPetal = useRef(petal);
  useEffect(() => {
    if (lastPetal.current !== petal) playSound("nav");
    lastPetal.current = petal;
  }, [petal]);
  const symbols = useMemo(() => orderKeys(SYMBOL_SETS[setIndex], settings.keyOrder), [setIndex, settings.keyOrder]);

  /** Colour page: up / down picks a part of the wheel, left / right steps through the theme's colours. */
  const themeListRef = useRef<string[]>([]);
  const colourList = (c: ConfigState) => (c.source === "basic" ? BASIC_COLOURS.map(([, v]) => v) : themeListRef.current);
  const colourStep = (dx: number, dy: number) => {
    const c = configRef.current;
    if (!c) return;
    if (c.picker) { setConfig({ ...c, picker: pickerStep(c.picker, dx, dy, settingsRef.current) }); return; }
    const n = COLOUR_ELEMENTS.length + 1;
    if (dy) setConfig({ ...c, colour: (c.colour + dy + n) % n });
    else if (dx && c.colour === 0) setConfig({ ...c, source: c.source === "basic" ? "theme" : "basic" });
    else if (dx) cycleColour(COLOUR_ELEMENTS[c.colour - 1][0], colourList(c), dx);
  };
  /** Wheel page: up / down moves to the previous / next setting. */
  const wheelStep = (d: number) => {
    const c = configRef.current;
    if (!c) return;
    const n = WHEEL_SETTINGS.length;
    setConfig({ ...c, setting: (c.setting + d + n) % n });
  };
  // Settings mode, left stick (= d-pad on the Deck) held.
  //  - Up / down: next setting (wheel page) or item (menu page), repeating while held.
  //  - Left / right: menu page: change the item, repeating; wheel page: see below.
  const heldKey = [...heldDirs].sort().join(",");
  const heldDx = (heldDirs.has("right") ? 1 : 0) - (heldDirs.has("left") ? 1 : 0);
  const heldDy = (heldDirs.has("down") ? 1 : 0) - (heldDirs.has("up") ? 1 : 0);
  useEffect(() => {
    const c = configRef.current;
    if (!c || !heldKey) return;
    const dx = heldDx, dy = heldDx ? 0 : heldDy; // diagonals count as left / right
    if (!dx && !dy) return;
    if (c.page === "wheel" && dx) return; // handled by the effect below
    if (c.picker?.mode === "code" && c.picker.row === "main") return; // the stick picks a petal to type with
    const act = c.page === "menu" ? () => menuStep(dx, dy) : c.page === "colours" ? () => colourStep(dx, dy) : () => wheelStep(dy);
    act();
    let every: number | undefined;
    const delay = window.setTimeout(() => { every = window.setInterval(act, 160); }, 420);
    return () => { window.clearTimeout(delay); window.clearInterval(every); };
  }, [heldKey, config?.page, !!config]);
  // Wheel page, left / right: one point now, then faster and faster while held.
  useEffect(() => {
    const c = configRef.current;
    if (!c || c.page !== "wheel" || !heldDx) return;
    const dx = heldDx;
    nudgeLook(c.target, c.setting, dx, 1);
    const start = Date.now();
    let last = start, acc = 0;
    const timer = window.setInterval(() => {
      const now = Date.now(), held = now - start, dt = (now - last) / 1000;
      last = now;
      if (held < 300) return;
      if (held > 20000) { window.clearInterval(timer); return; } // safety net
      const speed = 12 + Math.min(1, (held - 300) / 1500) * 70; // points per second
      acc += speed * dt;
      const n = Math.floor(acc);
      const cc = configRef.current;
      if (n && cc && cc.page === "wheel") { acc -= n; nudgeLook(cc.target, cc.setting, dx, n); }
    }, 30);
    return () => window.clearInterval(timer);
  }, [heldDx, config?.page, config?.setting, config?.target, !!config]);

  // ---- what the flower shows
  const list = useMemo(() => (emoji ? emojiList(emoji) : []), [emoji]);
  const pages = Math.max(1, Math.ceil(list.length / PAGE));
  const cats = useMemo(() => getCategories(), []);
  const petals: PetalContent[] = useMemo(() => {
    if (codeMode) return HEX_PETAL_CONTENT;
    if (!emoji) return Array.from({ length: NUM_PETALS }, (_, i) => ({ items: symbols.slice(i * 4, i * 4 + 4) }));
    if (emoji.view === "picker") {
      return cats.slice(0, NUM_PETALS).map((c) => ({ icon: c.icon ? createElement(c.icon, {}) : c.fallback }));
    }
    if (emoji.view === "tone") return TONE_PETALS;
    const start = emoji.page * PAGE;
    return Array.from({ length: NUM_PETALS }, (_, i) => ({
      items: [0, 1, 2, 3].map((j) => { const idx = list[start + i * 4 + j]; return idx === undefined ? "" : emojiText(idx, settings.skinTone); }),
    }));
  }, [emoji, symbols, list, cats, settings.skinTone, codeMode]);
  const title = useMemo((): string => {
    if (!emoji) return mods.length ? `${mods.join(" + ")} held` : setIndex === 3 ? "Function keys" : "";
    if (!emojiAvailable()) return "Emoji aren't available in this Steam version";
    const tone = SKIN_TONES[settings.skinTone] ?? SKIN_TONES[0];
    const pg = pages > 1 ? `  ${emoji.page + 1}/${pages}` : "";
    if (emoji.view === "tone") return `Skin tone: ${tone[0]} ${tone[1]}`;
    const name = emoji.view === "picker" ? "Categories"
      : emoji.view === "category" ? `${cats[emoji.cat]?.name ?? ""}${pg}`
      : emoji.view === "most" ? (list.length ? `Most used${pg}` : "Most used (none yet)")
      : list.length ? `Recently used${pg}` : "Recently used (none yet)";
    return name;
  }, [emoji, pages, list, cats, settings.skinTone, mods, setIndex]);

  // What the wheel has typed since it opened (for deleting a word where the
  // text field can't be read, e.g. in games). Cleared when the cursor moves.
  const typedRef = useRef("");
  const send = (key: string) => {
    // Ctrl / Shift / Alt held: letters, digits and editing keys go as keys, so shortcuts work.
    const code = modsRef.current.length ? keyForText(key) : null;
    if (code !== null) { tapKey(code); typedRef.current = ""; releaseMods(); return; }
    if (modsRef.current.length) releaseMods(); // held keys are let go after the next key
    try {
      manager?.HandleVirtualKeyDown?.(key);
    } catch (e) {
      console.error("[daisywheel] HandleVirtualKeyDown failed", e);
    }
    const t = typedRef.current;
    if (key === "Backspace") { const g = graphemes(t); typedRef.current = g.slice(0, -1).join(""); }
    else if (key === "Enter") typedRef.current = t + "\n";
    else if (key.startsWith("Arrow")) typedRef.current = "";
    else typedRef.current = (t + key).slice(-400);
  };
  /** Text before the cursor in the focused field, if it's one of Steam's own (readable) fields. */
  const fieldTextBeforeCursor = (): string | null => fieldAround()?.before ?? null;
  /** Text before and after the cursor in a readable field (null if there's none, or text is selected). */
  const fieldAround = (): { before: string; after: string } | null => {
    const docs: (Document | null | undefined)[] = [];
    try { docs.push(findSP()?.document); } catch { /* ignore */ }
    docs.push(anchor.current?.ownerDocument);
    for (const d of docs) {
      const el = d?.activeElement as HTMLInputElement | HTMLTextAreaElement | null | undefined;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA") && typeof el.selectionStart === "number") {
        if (el.selectionEnd !== el.selectionStart) return null;
        return { before: el.value.slice(0, el.selectionStart), after: el.value.slice(el.selectionStart) };
      }
    }
    return null;
  };
  // The word the cursor is in, in a readable field: letters just before and just after it.
  const [inWord, setInWord] = useState<{ before: string; after: string } | null>(null);
  useEffect(() => {
    const look = () => {
      // Steam's own field if it can be read, else what the watcher read from the focused program.
      const f = fieldAround() ?? externalCaret();
      const before = f?.before.match(/[A-Za-z']+$/)?.[0] ?? "", after = f?.after.match(/^[A-Za-z']+/)?.[0] ?? "";
      setInWord((old) => (!before && !after ? null : old && old.before === before && old.after === after ? old : { before, after }));
    };
    look();
    const id = window.setInterval(look, 300);
    return () => window.clearInterval(id);
  }, []);
  /** RB + LB: delete the word before the cursor (and the spaces after it), like Ctrl+Backspace. */
  const deleteWord = () => {
    const field = fieldTextBeforeCursor();
    const text = field ?? typedRef.current;
    const tail = text.match(/\S*\s*$/)?.[0] ?? "";
    if (!tail) { if (field === null) send("Backspace"); return; } // nothing known: one character
    for (let i = graphemes(tail).length; i > 0; i--) send("Backspace");
    setWord(""); setPrevWord(""); setSentenceStart(false);
  };
  // ---- word prediction: track the word being typed (state is declared above).
  /** A word was finished (by a space, punctuation, Enter, or picking a suggestion). */
  const finishWord = (w: string, endsSentence: boolean) => {
    if (w) {
      if (w.length > 1) learnWord(w);
      learnNext(sentenceStart ? "" : prevWord, w);
      setPrevWord(w);
    }
    setSentenceStart(endsSentence || (!w && sentenceStart));
    setWord("");
  };
  const typeText = (t: string) => {
    if (COMBOS[t]) { pressCombo(COMBOS[t], modsRef.current.map((m) => MOD_CODES[m])); releaseMods(); typedRef.current = ""; setWord(""); setPrevWord(""); setSentenceStart(false); return; }
    if (KEY_CODES[t]) { tapKey(KEY_CODES[t]); releaseMods(); typedRef.current = ""; setWord(""); setPrevWord(""); setSentenceStart(false); return; }
    if (modsRef.current.length && keyForText(t) !== null) { send(t); setWord(""); return; }
    send(t);
    if (/^[A-Za-z0-9']$/.test(t)) setWord((w) => (w + t).slice(-40));
    else finishWord(word, t === "Enter" || /^[.!?]$/.test(t));
  };
  const backspace = () => { send("Backspace"); setWord((w) => w.slice(0, -1)); };
  // Up to 12 suggestions, most likely first, from the top clockwise (not straight left or right).
  // Typing a word we don't know: corrections first, then completions. Cursor in a word
  // (not being typed, in a readable field): corrections of that whole word, which replace it.
  const inWordText = !word && inWord ? inWord.before + inWord.after : "";
  const { suggestions, corrections } = useMemo(() => {
    setCensor(settings.censor);
    if (emoji) return { suggestions: [] as string[], corrections: new Set<string>() };
    if (inWordText) { const c = correct(inWordText, WORD_SPOTS.length); return { suggestions: onRing(c), corrections: new Set(c) }; }
    if (word) {
      const c = isKnown(word) ? [] : correct(word, 4);
      const list = [...new Set([...c, ...predictTop(word, NUM_WORDS)])];
      return { suggestions: onRing(list), corrections: new Set(c) };
    }
    return { suggestions: onRing(predictNext(prevWord, sentenceStart, NUM_WORDS)), corrections: new Set<string>() };
  }, [word, emoji, prevWord, sentenceStart, settings.censor, inWordText]);
  // Which word is highlighted: the one in the direction the stick points (right
  // stick if Steam reports it, else the left stick, which also picks the petal),
  // or the top one when centred. Holding RB moves to the second word there.
  const [rbLong, setRbLong] = useState(false);
  const [rbDown, setRbDown] = useState(false); // RB held: LB deletes whole words
  const rbUsedRef = useRef(false); // LB was used while RB was held
  const rbTimer = useRef<number | undefined>(undefined);
  const rsSlot = rsDeg === null ? null : Math.round(rsDeg / (360 / NUM_PETALS)) % NUM_PETALS;
  // Stick centred: no word is highlighted (RB then types a space).
  const dirSlot = rsSlot ?? (petal ? petal - 1 : -1);
  const firstIdx = dirSlot >= 0 && dirSlot < suggestions.length ? dirSlot : -1;
  const secondIdx = dirSlot + NUM_PETALS;
  const chosen = !suggestions.length || dirSlot < 0 ? -1 : rbLong && secondIdx < suggestions.length ? secondIdx : firstIdx;
  /** RB released: type the highlighted word; with no suggestions RB is a space. */
  const acceptSuggestion = (): boolean => {
    const w = suggestions[chosen];
    if (!w) return false;
    if (inWordText && inWord) {
      // Replace the word the cursor is in: to its end, delete it, type the correction.
      for (let i = inWord.after.length; i > 0; i--) send("ArrowRight");
      for (let i = inWordText.length; i > 0; i--) send("Backspace");
      send(w);
      setInWord(null); setWord(""); setPrevWord(w); setSentenceStart(false);
      return true;
    }
    if (word && corrections.has(w)) {
      for (let i = word.length; i > 0; i--) send("Backspace");
      send(w + " ");
    } else send((word ? w.slice(word.length) : w) + " ");
    finishWord(w, false);
    return true;
  };
  acceptRef.current = acceptSuggestion;
  const cancelRb = () => {
    window.clearTimeout(rbTimer.current);
    rbHeldRef.current = false;
    rbUsedRef.current = false;
    setRbDown(false);
    setRbLong(false);
  };
  const releaseRb = () => {
    if (!rbHeldRef.current) return;
    window.clearTimeout(rbTimer.current);
    // RB used with LB to delete words: type nothing. Otherwise the highlighted
    // word (inner row, or outer after a long hold), or a space with no words.
    if (!rbUsedRef.current && !acceptRef.current()) typeText(" ");
    cancelRb();
  };
  releaseRbRef.current = releaseRb;

  // ---- key repeat: holding a typing button repeats it, like a keyboard key.
  const REPEAT_DELAY = 450, REPEAT_EVERY = 70, REPEAT_MAX_MS = 20000;
  const repeat = useRef<{ btn: number; delay?: number; every?: number; started: number } | null>(null);
  const stopRepeat = (btn?: number) => {
    const r = repeat.current;
    if (r) btnLog("stopRepeat", r.btn, btn ?? -1, new Error().stack?.split("\n")[2]?.trim() ?? "");
    if (!r || (btn !== undefined && r.btn !== btn)) return;
    window.clearTimeout(r.delay);
    window.clearInterval(r.every);
    repeat.current = null;
  };
  const startRepeat = (btn: number, action: () => void, everyMs = REPEAT_EVERY) => {
    stopRepeat();
    const r: { btn: number; delay?: number; every?: number; started: number } = { btn, started: Date.now() };
    r.delay = window.setTimeout(() => {
      r.every = window.setInterval(() => {
        if (Date.now() - r.started > REPEAT_MAX_MS) { stopRepeat(); return; } // safety net
        action();
      }, everyMs);
    }, REPEAT_DELAY);
    repeat.current = r;
  };
  const DPAD_KEY: Record<Dir, string> = { up: "ArrowUp", down: "ArrowDown", left: "ArrowLeft", right: "ArrowRight" };
  const DPAD_ID: Record<Dir, number> = { up: 101, down: 102, left: 103, right: 104 };
  dpadRef.current = (dir, down) => {
    activity();
    if (!down) { stopRepeat(DPAD_ID[dir]); return; }
    if (config) { configDpad(dir); return; }
    doAndRepeat(DPAD_ID[dir], () => { send(DPAD_KEY[dir]); setWord(""); setPrevWord(""); setSentenceStart(false); });
  };
  /** Settings mode, d-pad: one point (wheel page) or one step (menu page), repeating while held. */
  const configDpad = (dir: Dir, hold = true) => {
    const dx = dir === "right" ? 1 : dir === "left" ? -1 : 0;
    const dy = dir === "down" ? 1 : dir === "up" ? -1 : 0;
    const page = configRef.current?.page;
    const menu = page === "menu" || page === "colours";
    const act = page === "menu" ? () => menuStep(dx, dy) : page === "colours" ? () => colourStep(dx, dy)
      : dy ? () => wheelStep(dy) : () => { const c = configRef.current; if (c) nudgeLook(c.target, c.setting, dx, 1); };
    if (hold) doAndRepeat(DPAD_ID[dir], act, menu ? 160 : undefined); else act();
  };
  /** Do it now, and keep doing it while the button is held. */
  const doAndRepeat = (btn: number, action: () => void, everyMs?: number) => { action(); startRepeat(btn, action, everyMs); };
  // Releases come from Steam's raw controller messages as well as menu events,
  // so a repeat never gets stuck.
  const NAV_TO_RAW: Record<number, number> = { [B.OK]: RAW.A, [B.CANCEL]: RAW.B, [B.SECONDARY]: RAW.X, [B.OPTIONS]: RAW.Y, [B.BUMPER_LEFT]: RAW.LB, [B.BUMPER_RIGHT]: RAW.RB };
  useEffect(() => {
    const off = subscribeButtons((action, isDown) => {
      btnLog("raw", action, isDown);
      if (action === RAW.RB && !isDown) releaseRbRef.current();
      if (action === RAW.Y && isDown && configRef.current) configYRef.current();
      if (action === RAW.A && !isDown) cancelResetRef.current(); // letting go of A stops "Reset to defaults"
      const r = repeat.current;
      if (r && !isDown && NAV_TO_RAW[r.btn] === action) stopRepeat();
    });
    return () => { off(); stopRepeat(); };
  }, []);

  const updateSet = () => {
    const t = triggers.current;
    setSetIndex(t.lt && t.rt ? 3 : t.lt ? 2 : t.rt ? 1 : 0);
  };
  const turnPage = (delta: number) => {
    setEmoji((st) => (st && st.view !== "picker" ? { ...st, page: (st.page + delta + pages) % pages } : st));
  };
  const nextMode = (st: EmojiState): EmojiState => {
    if (st.view === "picker" || st.view === "category") return { view: "most", cat: st.cat, page: 0 };
    if (st.view === "most") return { view: "recent", cat: st.cat, page: 0 };
    if (st.view === "recent") return { view: "tone", cat: st.cat, page: 0 };
    return { view: "picker", cat: st.cat, page: 0 };
  };

  /** Y in settings mode: switch page. Arrives by menu event and/or raw message; act once. */
  const lastY = useRef(0);
  const configY = () => {
    const c = configRef.current;
    if (!c || Date.now() - lastY.current < 250) return;
    lastY.current = Date.now();
    if (c.capture) { captureButton(c, B.OPTIONS); return; } // choosing the letter order: Y is one of the four
    if (c.picker) {
      // Code page with a petal chosen: Y types; otherwise the selector's next page.
      if (c.picker.mode === "code" && c.picker.row === "main" && petalRef.current) typeHex(c, slotFor(pad, B.OPTIONS));
      else setConfig({ ...c, picker: nextPickerMode(c.picker, settingsRef.current) });
      return;
    }
    setConfig({ ...c, page: c.page === "menu" ? "wheel" : "menu", picker: null });
  };
  /** Code page: type the digit on the chosen petal's button. */
  const typeHex = (c: ConfigState, slot: number) => {
    const p = petalRef.current, ch = HEX_PETALS[p - 1]?.[slot];
    if (!c.picker || !ch) return;
    setConfig({ ...c, picker: pickerType(c.picker, ch) });
    setPressed(`${p}-${slot}`);
  };
  /** "Letter order": each face button pressed is where the next key of every petal goes. */
  const captureButton = (c: ConfigState, btn: number) => {
    if (!c.capture) return;
    const at = facePos(pad, FACE_OF[btn]);
    if (c.capture.includes(at)) return;
    const next = [...c.capture, at];
    const done = next.length === 4;
    if (done) updateSettings({ keyOrder: next });
    const nc = { ...c, capture: done ? null : next };
    configRef.current = nc; // so a second report of the same press sees it at once
    setConfig(nc);
  };
  const configYRef = useRef(configY);
  configYRef.current = configY;
  /** Buttons while the settings are open (and Select, which opens / closes them). */
  const onConfigButton = (btn: number) => {
    const c = configRef.current;
    if (c?.capture) {
      if (btn === B.OPTIONS) configY(); // Y also arrives as a raw press: configY takes it once
      else if (btn in FACE_TO_SLOT) captureButton(c, btn);
      else if (btn === B.SELECT) setConfig({ ...c, capture: null }); // cancel
      return;
    }
    if (c?.picker && c.page === "colours") {
      const p = c.picker, key = COLOUR_ELEMENTS[c.colour - 1]?.[0];
      if (p.mode === "code" && p.row === "main" && petal && btn in FACE_TO_SLOT) {
        if (btn === B.OPTIONS) configY(); else typeHex(c, slotFor(pad, btn));
        return;
      }
      if (btn === B.CANCEL) { setConfig({ ...c, picker: null }); return; } // B: leave the colour selector only
      if (btn === B.OK && key) { setColour(key, pickerCurrent(p, settings)); setConfig({ ...c, picker: null }); return; }
      if (btn === B.SECONDARY) {
        toggleFavourite(pickerCurrent(p, settings));
        const fav = getSettings().favColours;
        if (p.row === "fav") setConfig({ ...c, picker: fav.length ? { ...p, ri: Math.min(p.ri, fav.length - 1) } : { ...p, row: "main" } });
        return;
      }
      if (btn === B.OPTIONS) { configY(); return; }
      if (btn === B.TRIGGER_LEFT || btn === B.TRIGGER_RIGHT) {
        if (p.mode === "ring") setConfig({ ...c, picker: pickerStrength(p, btn === B.TRIGGER_RIGHT ? 1 : -1) });
        else if (p.mode === "code" && btn === B.TRIGGER_LEFT) setConfig({ ...c, picker: pickerSavedToggle(p, settingsRef.current) });
        return;
      }
      if (btn === B.BUMPER_LEFT || btn === B.BUMPER_RIGHT) {
        if (p.mode === "code") setConfig({ ...c, picker: { ...p, row: "main", hi: Math.max(0, Math.min(5, p.hi + (btn === B.BUMPER_RIGHT ? 1 : -1))) } });
        return;
      }
    }
    if (btn === B.SELECT || (c && btn === B.CANCEL)) {
      stopRepeat();
      cancelRb();
      setPressed(null); setCentrePressed(null);
      setConfig(c ? null : newConfig());
      activity();
      return;
    }
    if (!c) return;
    if (btn === B.OPTIONS) configY();
    else if (btn === B.SECONDARY) {
      // X: the colour page (and back). The theme's colours are read as it opens.
      if (c.page !== "colours") themeListRef.current = themeColours(doc);
      setConfig({ ...c, page: c.page === "colours" ? "wheel" : "colours", picker: null });
    }
    else if (btn === B.TRIGGER_LEFT) setConfig({ ...c, target: "active" });
    else if (btn === B.TRIGGER_RIGHT) setConfig({ ...c, target: "idle" });
    else if (btn === B.OK) {
      if (c.page === "wheel") resetLookSetting(c.target, c.setting);
      else if (c.page === "colours") {
        // A: top row switches the list; on a part it opens the colour selector, and in the selector it picks.
        if (c.colour === 0) setConfig({ ...c, source: c.source === "basic" ? "theme" : "basic" });
        else {
          const [key, , pkey] = COLOUR_ELEMENTS[c.colour - 1];
          setConfig({ ...c, picker: openPicker(settings.colours[key], basePalette[pkey] as string) });
        }
      }
      else if (itemsRef.current[c.item]?.capture) setConfig({ ...c, capture: [] });
      else if (itemsRef.current[c.item]?.hold) setResetAt(Date.now());
      else itemsRef.current[c.item]?.change(1);
    }
    else if (btn >= B.DIR_UP && btn <= B.DIR_RIGHT && !useMsgs) {
      // No controller messages: menu-navigation presses are the only directions.
      configDpad(({ [B.DIR_UP]: "up", [B.DIR_DOWN]: "down", [B.DIR_LEFT]: "left", [B.DIR_RIGHT]: "right" } as Record<number, Dir>)[btn], false);
    }
  };

  const onDown = (evt: any) => {
    const btn: number = evt?.detail?.button;
    btnLog("down", btn, !!evt?.detail?.is_repeat);
    if (typeof btn === "number") heldBtns.current.add(btn);
    activity();
    if (evt?.detail?.is_repeat && (btn in FACE_TO_SLOT || btn === B.BUMPER_LEFT || btn === B.BUMPER_RIGHT)) {
      // Steam's own repeats: we do our own, so just swallow these.
      evt.stopPropagation?.(); evt.preventDefault?.(); return;
    }
    // Steam keyboard's key-press sound for typing buttons; the "focus" sound for layer switches.
    if (btn in FACE_TO_SLOT || btn === B.BUMPER_LEFT || btn === B.BUMPER_RIGHT || btn === B.START || btn === B.SELECT) playSound("type");
    else if (btn === B.TRIGGER_LEFT || btn === B.TRIGGER_RIGHT) playSound("nav");
    // A new button stops the old repeat (but not Steam's repeats of a button already held, e.g. the triggers).
    if (repeat.current && repeat.current.btn !== btn && !evt?.detail?.is_repeat) stopRepeat();
    if (btn === B.SELECT || config) {
      if (!evt?.detail?.is_repeat) onConfigButton(btn);
      evt.stopPropagation?.(); evt.preventDefault?.(); return;
    }
    if (btn in FACE_TO_SLOT && !petal) {
      // Centre circle (stick centred): A space, B exit/back, X Enter, Y emoji/mode.
      // On the function layer (both triggers) it's the arrow keys instead.
      const at = facePos(pad, FACE_OF[btn]);
      if (setIndex === 3 && !emoji) {
        doAndRepeat(btn, () => typeText(ARROW_AT[at]));
        setCentrePressed(at);
      } else if (btn === B.OK) {
        doAndRepeat(btn, () => typeText(" "));
        setCentrePressed(facePos(pad, "ok"));
      } else if (btn === B.CANCEL) {
        if (emoji) setEmoji(null); // back to the letters
        else { try { manager?.SetVirtualKeyboardHidden?.(); } catch { /* ignore */ } }
        setCentrePressed(facePos(pad, "cancel"));
      } else if (btn === B.SECONDARY) {
        typeText("Enter");
        setCentrePressed(facePos(pad, "secondary"));
      } else if (btn === B.OPTIONS) {
        setEmoji((st) => (st ? nextMode(st) : { view: "picker", cat: 0, page: 0 }));
        setCentrePressed(facePos(pad, "options"));
      }
    } else if (btn in FACE_TO_SLOT) {
      const slot = slotFor(pad, btn);
      if (!emoji) {
        const sym = symbols[(petal - 1) * 4 + slot];
        if (sym && MOD_CODES[sym]) { toggleMod(sym); setPressed(`${petal}-${slot}`); }
        else if (sym) { doAndRepeat(btn, () => typeText(sym)); setPressed(`${petal}-${slot}`); }
      } else if (emoji.view === "picker") {
        if (petal - 1 < cats.length) setEmoji({ view: "category", cat: petal - 1, page: 0 });
      } else if (emoji.view === "tone") {
        if (petal - 1 < SKIN_TONES.length) updateSettings({ skinTone: petal - 1 });
      } else {
        const idx = list[emoji.page * PAGE + (petal - 1) * 4 + slot];
        if (idx !== undefined) {
          const text = emojiText(idx, settingsRef.current.skinTone);
          doAndRepeat(btn, () => typeText(text));
          noteUsed(idx);
          setPressed(`${petal}-${slot}`);
        }
      }
    } else if (btn >= B.DIR_UP && btn <= B.DIR_RIGHT) {
      if (!useMsgs) {
        setDirs(new Set([btn]));
        window.clearTimeout(navTimer.current);
        navTimer.current = window.setTimeout(() => setDirs(new Set()), 700);
      }
    } else if (btn === B.BUMPER_LEFT) {
      if (rbHeldRef.current) {
        // RB held: delete whole words; RB then types nothing when let go.
        rbUsedRef.current = true;
        window.clearTimeout(rbTimer.current);
        setRbLong(false);
        doAndRepeat(btn, deleteWord, 250);
      } else doAndRepeat(btn, backspace);
    } else if (btn === B.BUMPER_RIGHT) {
      // Tap RB for the highlighted word (a space with no words); hold it to move
      // to the outer-row word. Typed when RB is let go. RB held + LB deletes words.
      rbHeldRef.current = true;
      rbUsedRef.current = false;
      setRbDown(true);
      window.clearTimeout(rbTimer.current);
      if (suggestions.length) rbTimer.current = window.setTimeout(() => setRbLong(true), RB_HOLD_MS);
    } else if (btn === B.TRIGGER_LEFT) {
      if (emoji) turnPage(-1); else { triggers.current.lt = true; updateSet(); }
    } else if (btn === B.TRIGGER_RIGHT) {
      if (emoji) turnPage(1); else { triggers.current.rt = true; updateSet(); }
    } else if (btn === B.START) {
      // Start (☰) closes the keyboard. Enter is X, or the centre.
      try { manager?.SetVirtualKeyboardHidden?.(); } catch { /* ignore */ }
    } else {
      return; // let Steam handle everything else (Steam button, QAM, ...)
    }
    evt.stopPropagation?.();
    evt.preventDefault?.();
  };

  const onUp = (evt: any) => {
    const btn: number = evt?.detail?.button;
    btnLog("up", btn);
    heldBtns.current.delete(btn);
    activity();
    stopRepeat(btn);
    if (btn in FACE_TO_SLOT) { setPressed(null); setCentrePressed(null); if (btn === B.OK) cancelReset(); }
    else if (btn === B.BUMPER_RIGHT) releaseRb();
    else if (btn === B.BUMPER_LEFT) { /* repeat stopped above */ }
    else if (btn >= B.DIR_UP && btn <= B.DIR_RIGHT) { if (!useMsgs) setDirs((d) => { const n = new Set(d); n.delete(btn); return n; }); }
    else if (btn === B.TRIGGER_LEFT) { triggers.current.lt = false; updateSet(); }
    else if (btn === B.TRIGGER_RIGHT) { triggers.current.rt = false; updateSet(); }
    else return;
    evt.stopPropagation?.();
  };

  // B is a typing button here, so stop Steam treating it as "back".
  const swallow = (evt: any) => { btnLog("swallow", evt?.type ?? "", evt?.detail?.button ?? ""); return swallow2(evt); };
  const swallow2 = (evt: any) => { evt?.stopPropagation?.(); evt?.preventDefault?.(); return true; };
  // Steam's own radial menu blocks navigation by returning true from these.
  const stay = () => true;

  const view = (
    <WheelView
      ring={ring}
      wordSize={fontPrefs.wordSize}
      letterSize={settings.letterSize}
      fontFamily={fontCss(fontPrefs.font)}
      petal={codeTyping ? petal : config ? 0 : petal}
      petals={petals}
      pressed={pressed}
      layout={layout}
      opacity={look.opacity}
      centre={config?.picker ? placeCentre(pad, CENTRE_PICKER) : emoji ? placeCentre(pad, centreEmoji()) : setIndex === 3 ? centreArrows() : placeCentre(pad, centreMain())}
      centrePressed={rowKey === "pressed" ? facePos(pad, "ok") : centrePressed}
      controls={config?.picker ? (config.picker.mode === "ring" ? CONTROLS_RING : config.picker.mode === "code" ? (config.picker.row === "main" ? CONTROLS_CODE : CONTROLS_CODE_SAVED) : CONTROLS_PICKER) : config ? CONTROLS_CONFIG : emoji ? CONTROLS_EMOJI : withFnLabels(rbDown ? { ...(suggestions.length ? CONTROLS_WORDS : CONTROLS_MAIN), lb: "Delete word" } : suggestions.length ? CONTROLS_WORDS : CONTROLS_MAIN, setIndex)}
      showHints={settings.showHints}
      footer={!config}
      words={config && !suggestions.length ? SAMPLE_WORDS : suggestions}
      chosenWord={config ? 0 : chosen}
      title={config ? "" : title}
      emojiMode={!!emoji}
      latched={mods}
      inner={config?.page === "wheel" ? <ConfigWheelInner state={config} settings={settings} /> : null}
      overlay={!panelReady ? null : config?.page === "menu" ? (
        <ConfigPanel
          state={config}
          settings={settings}
          items={items}
          // Put the panel on the side of the screen away from the wheel.
          side={layout.left + (wheelW(ring) * layout.s) / 2 > win.w / 2 ? "left" : "right"}
          scale={Math.max(0.6, Math.min(1.6, win.h / 800))}
        />
      ) : config?.page === "colours" ? (
        <ColoursPanel
          state={config}
          settings={settings}
          palette={basePalette}
          list={colourList(config)}
          side={layout.left + (wheelW(ring) * layout.s) / 2 > win.w / 2 ? "left" : "right"}
          scale={Math.max(0.6, Math.min(1.6, win.h / 800))}
        />
      ) : null}
    />
  );

  return (
    <Focusable
      ref={anchor}
      {...({ focusable: true } as any)}
      autoFocus
      noFocusRing
      onButtonDown={onDown}
      onButtonUp={onUp}
      onCancelButton={swallow}
      onCancel={swallow}
      onOKButton={swallow}
      onSecondaryButton={swallow}
      onOptionsButton={swallow}
      {...({ onMoveUp: stay, onMoveDown: stay, onMoveLeft: stay, onMoveRight: stay } as any)}
      style={{ width: 1, height: 1, opacity: 0, outline: "none" }}
    >
      {doc ? createPortal(<PadContext.Provider value={pad}>{view}</PadContext.Provider>, doc.body) : null}
    </Focusable>
  );
}

export interface WheelViewProps {
  ring?: number;
  wordSize?: number;
  fontFamily?: string;
  petal: number;
  petals: PetalContent[];
  pressed: string | null;
  typed?: string; // no longer shown (text box removed)
  layout: Layout;
  opacity?: number;
  centre?: CentreButton[];
  centrePressed?: string | null;
  controls?: ControlLabels;
  showHints?: boolean;
  words?: string[];
  chosenWord?: number;
  title?: string;                         // a message, shown in the Close label's place
  emojiMode?: boolean;
  overlay?: ReactNode; // drawn over the screen, not scaled with the wheel (settings menu)
  inner?: ReactNode;   // drawn inside the ring instead of the petals (wheel settings)
  footer?: boolean;                       // "⧉ Options" at the bottom of the label ring
  latched?: string[];                     // keys held down (Ctrl / Shift / Alt): drawn with a ring
  letterSize?: number;                    // px, the letters on the petals
}

/** The original DaisywheelJS markup (View/Modal/Wheel/Input/Flower/Petal/Button/Controls) plus the centre circle. */
export function WheelView({ ring = BASE_RING, wordSize = BASE_WORD, fontFamily, petal, petals, pressed, layout, opacity = 100, centre = centreMain(), centrePressed = null, controls = CONTROLS_MAIN, showHints = true, words = [], chosenWord = -1, title = "", emojiMode = false, overlay = null, inner = null, footer = false, latched = [], letterSize = 22 }: WheelViewProps) {
  return (
    <div id="daisywheel-js" className={emojiMode ? "emoji-mode" : ""} style={{ visibility: "visible", opacity: 1, ...(fontFamily ? { fontFamily } : {}), ["--dw-letter-size" as any]: `${letterSize}px` }}>
      <div id="daisywheel-modal-overlay">
        <div id="daisywheel-modal-container">
          <div id="daisywheel-modal" style={{ left: layout.left, top: layout.top, width: wheelW(ring), transform: `scale(${layout.s})` }}>
            <div id="daisywheel" style={{ opacity: Math.max(0.1, Math.min(1, opacity / 100)) }}>
              <div id="daisywheel-input-container">
                <div id="daisywheel-mode-title">{"\u00a0"}</div>
              </div>
              <div id="daisywheel-flower-wrap" style={{ width: flowerD(ring) }}>
              {/* The outer ring is always drawn; "Button labels: Hidden" only leaves its labels out. */}
              <ShoulderLabels controls={showHints ? controls : {} as ControlLabels} ring={ring} selectHint={showHints && footer} message={title} />
              <RingWords words={words} chosen={chosenWord} ring={ring} fontSize={wordSize} />
              <div id="daisywheel-flower" style={{ borderWidth: ring }}>
                {inner ? <div id="dw-inner">{inner}</div> : null}
                {inner ? null : petals.map((content, i) => (
                  <div key={i} className={"petal-container " + (petal === i + 1 ? "selected" : "")}>
                    <div className="petal ">
                      <div className="petal-inner">
                        <div className="buttons">
                          {"icon" in content ? (
                            <div className="petal-icon">{content.icon}</div>
                          ) : (
                            ["left", "top", "right", "bottom"].map((pos, j) => {
                              const s = content.items[j] ?? "";
                              const isPressed = !!s && pressed === `${i + 1}-${j}`;
                              return (
                                <div key={pos} className={`button button-${pos} ${isPressed ? "pressed" : ""}${KEY_ICONS[s] ? " dw-icon" : /^[A-Za-z][A-Za-z0-9]+$/.test(s) ? " dw-long" : ""}${latched.includes(s) ? " dw-latched" : ""}`} style={{ opacity: s ? 1 : 0.5 }}>
                                  {KEY_ICONS[s] ?? s}
                                </div>
                              );
                            })
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
                {inner ? null : (
                  <div id="daisywheel-centre" className={petal === 0 ? "selected" : ""}>
                    <div className="buttons">
                      {centre.map(([pos, icon]) => (
                        <div key={pos} className={`button button-${pos} centre-icon ${centrePressed === pos ? "pressed" : ""}`}>{icon}</div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
              </div>
            </div>
          </div>
        </div>
      </div>
      {overlay}
    </div>
  );
}

/**
 * A look-only copy of the wheel, drawn on Steam's main screen while the plugin's
 * settings are open, so changes to size, position, transparency, colours, word
 * size and font can be seen straight away. It takes no input.
 */
export function WheelPreview({ which = "active" }: { which?: "active" | "idle" }) {
  const settings = useSettings();
  const [doc, setDoc] = useState<Document | null>(null);
  const [win, setWin] = useState({ w: 1280, h: 800 });
  const [measured, setMeasured] = useState<Partial<Palette> | null>(null);
  useEffect(() => {
    let d: Document | null = null;
    try { d = findSP()?.document ?? null; } catch { /* ignore */ }
    if (!d) return;
    ensureStyles(d);
    setDoc(d);
    const w = d.defaultView!;
    const resize = () => setWin({ w: w.innerWidth, h: w.innerHeight });
    resize();
    w.addEventListener("resize", resize);
    try { setMeasured(measureSteamTheme(d)); } catch { /* ignore */ }
    return () => w.removeEventListener("resize", resize);
  }, []);
  const pad = usePad();
  const palette = useMemo(() => paletteFor(settings, measured, pad.kind), [settings, measured, pad.kind]);
  useEffect(() => {
    if (!doc) return;
    let el = doc.getElementById("daisywheel-theme") as HTMLStyleElement | null;
    if (!el) { el = doc.createElement("style"); el.id = "daisywheel-theme"; doc.head.appendChild(el); }
    el.textContent = paletteCss(palette, settings.outlineButtons);
  }, [doc, palette, settings.outlineButtons]);
  if (!doc) return null;
  const game = currentGame();
  const fp = fontFor(settings, game?.appid ?? null);
  const ring = ringFor(fp.wordSize);
  const look = which === "idle" && settings.idleEnabled ? settings.idle : settings.active;
  const petals: PetalContent[] = Array.from({ length: NUM_PETALS }, (_, i) => ({ items: orderKeys(SYMBOL_SETS[0], settings.keyOrder).slice(i * 4, i * 4 + 4) }));
  return createPortal(
    <PadContext.Provider value={pad}><div style={{ pointerEvents: "none" }}>
      <WheelView
        ring={ring}
        wordSize={fp.wordSize}
        letterSize={settings.letterSize}
        fontFamily={fontCss(fp.font)}
        petal={1}
        petals={petals}
        pressed={null}
        layout={layoutFor(win.w, win.h, look, false, ring)}
        opacity={look.opacity}
        controls={CONTROLS_WORDS}
        showHints={settings.showHints}
        footer
        words={SAMPLE_WORDS}
        chosenWord={0}
        title={which === "idle" ? "Idle look (preview)" : "Preview"}
        centre={placeCentre(pad, centreMain())}
      />
    </div></PadContext.Provider>,
    doc.body,
  );
}

/** Internals for drawing the README pictures (docs/render.tsx); not used by the plugin. */
export const RENDER_PARTS = { SYMBOL_SETS, orderKeys, centreArrows, centreEmoji, centreMain, onRing, NUM_PETALS, CONTROLS_WORDS, CONTROLS_EMOJI, CONTROLS_CONFIG };
