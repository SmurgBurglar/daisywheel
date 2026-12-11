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
 *   Recently used > Categories, X Steam's keyboard.
 */
import { Focusable } from "@decky/ui";
import { createPortal } from "react-dom";
import { findSP } from "@decky/ui";
import { createElement, ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { DAISYWHEEL_CSS, flowerCss, STEAM_OVERRIDES } from "./css";
import { Dir, isAvailable as stickMsgsAvailable, RAW, subscribeButtons, subscribeDirections, subscribeRightStick } from "../stickMessages";
import { fontCss, fontFor, Look, useSettings } from "../settings";
import { currentGame } from "../currentGame";
import { diagSoon } from "../diag";
import { hideOffscreen, moveWindow, openFloat, Rect } from "./floatWindow";
import { measureSteamTheme, paletteCss, paletteFor, Palette } from "./theme";
import { learnNext, learnWord, predictNext, predictTop } from "./predict";
import { categoryIndices, emojiAvailable, emojiText, getCategories, mostUsedIndices, noteUsed, recentIndices, steamIcon } from "./emoji";

// Steam's GamepadButton values (same as @decky/ui's GamepadButton enum).
const B = {
  OK: 1, CANCEL: 2, SECONDARY: 3, OPTIONS: 4,
  BUMPER_LEFT: 5, BUMPER_RIGHT: 6, TRIGGER_LEFT: 7, TRIGGER_RIGHT: 8,
  DIR_UP: 9, DIR_DOWN: 10, DIR_LEFT: 11, DIR_RIGHT: 12,
  SELECT: 13, START: 14, RSTICK_CLICK: 16,
} as const;

const NUM_PETALS = 8;
const SYMBOL_SETS: string[][] = [
  "abcdefghijklmnopqrstuvwxyz?!;\\&-".split(""),
  "ABCDEFGHIJKLMNOPQRSTUVWXYZ+.@#$%".split(""),
  "0123456789*,_=\"'()[]{}:~^<>|".split(""),
];
// Petal button order is left, top, right, bottom = X, Y, B, A.
const FACE_TO_SLOT: Record<number, number> = { [B.SECONDARY]: 0, [B.OPTIONS]: 1, [B.CANCEL]: 2, [B.OK]: 3 };
// Centre circle, used while the stick is centred: [position, label, extra class].
// left = X, top = Y, right = B, bottom = A (same colours as the petals).
// Centre circle buttons: [position, icon]. left = X, top = Y, right = B, bottom = A.
type CentreButton = [string, ReactNode];

/** Monochrome icons in the style of Steam's own (white, currentColor). */
const svg = (d: string) => (
  <svg viewBox="0 0 36 36" fill="none" stroke="currentColor" strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>
);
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
const CONTROLS_WORDS: ControlLabels = { lb: "Backspace", rb: "Pick word", lt: "Numbers", rt: "Caps" };
const CONTROLS_EMOJI: ControlLabels = { lb: "Backspace", rb: "Space", lt: "Prev page", rt: "Next page" };

// Geometry of the labels: they follow the outer ring of the flower.
// The ring (48px by default) grows and shrinks with the word size.
const BASE_RING = 48;
const BASE_WORD = 19;
const flowerD = (ring: number) => 640 + 2 * ring; // flower incl. its outer ring
export function ringFor(wordSize: number): number { return Math.max(30, Math.round((BASE_RING * wordSize) / BASE_WORD)); }
const ARC_MARGIN = 46;         // room above/below the ring for the labels
const ARC_SPAN = 34;           // degrees each label's arc covers
const ARC_CENTRE = 38;         // degrees from straight up/down to each label's middle

/** SVG arc path around (c,c), from angle a1 to a2 (degrees clockwise from 12 o'clock). */
function arcPath(c: number, r: number, a1: number, a2: number): string {
  const pt = (a: number) => {
    const rad = ((a - 90) * Math.PI) / 180;
    return `${(c + r * Math.cos(rad)).toFixed(1)} ${(c + r * Math.sin(rad)).toFixed(1)}`;
  };
  const sweep = a2 > a1 ? 1 : 0; // 1 = clockwise
  return `M ${pt(a1)} A ${r} ${r} 0 0 ${sweep} ${pt(a2)}`;
}

/**
 * Suggested words written along the flower's outer ring, one per petal
 * direction (0 = top, clockwise). Bottom ones run the other way so they read upright.
 */
function RingWords({ words, chosen, ring, fontSize }: { words: string[]; chosen: number; ring: number; fontSize: number }) {
  const D = flowerD(ring);
  const size = D + 2 * ARC_MARGIN, c = size / 2;
  const r = D / 2 - ring / 2; // middle of the ring
  const half = 360 / NUM_PETALS / 2 - 3;
  return (
    <svg id="daisywheel-words" width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      <defs>
        {words.map((_, i) => {
          const a = i * (360 / NUM_PETALS);
          const flip = a > 90 && a < 270;
          return <path key={i} id={`dw-word-${i}`} d={flip ? arcPath(c, r, a + half, a - half) : arcPath(c, r, a - half, a + half)} />;
        })}
      </defs>
      {words.map((w, i) => (
        <text key={i} className={"dw-word" + (i === chosen ? " chosen" : "")} dominantBaseline="central" style={{ fontSize: i === chosen ? fontSize + 2 : fontSize }}>
          <textPath href={`#dw-word-${i}`} startOffset="50%" textAnchor="middle">{w}</textPath>
        </text>
      ))}
    </svg>
  );
}

/** LB/RB above the ring and LT/RT below it, written along the ring. */
function ShoulderLabels({ controls, ring }: { controls: ControlLabels; ring: number }) {
  const D = flowerD(ring);
  const size = D + 2 * ARC_MARGIN, c = size / 2;
  const rTop = D / 2 + 12;      // baseline just outside the ring (text grows outwards)
  const rBottom = D / 2 + 34;   // baseline further out (text grows inwards, towards the ring)
  const h = ARC_SPAN / 2;
  // Top arcs run clockwise (left to right over the top); bottom arcs run
  // anticlockwise (left to right under the bottom) so the text stays upright.
  const arcs: [string, string, string][] = [
    ["lb", "LB", arcPath(c, rTop, -ARC_CENTRE - h, -ARC_CENTRE + h)],
    ["rb", "RB", arcPath(c, rTop, ARC_CENTRE - h, ARC_CENTRE + h)],
    ["lt", "LT", arcPath(c, rBottom, 180 + ARC_CENTRE + h, 180 + ARC_CENTRE - h)],
    ["rt", "RT", arcPath(c, rBottom, 180 - ARC_CENTRE + h, 180 - ARC_CENTRE - h)],
  ];
  return (
    <svg id="daisywheel-shoulders" width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      <defs>
        {arcs.map(([id, , d]) => <path key={id} id={`dw-arc-${id}`} d={d} />)}
      </defs>
      {arcs.map(([id, chip]) => (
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

type EmojiView = "picker" | "category" | "most" | "recent";
interface EmojiState { view: EmojiView; cat: number; page: number }
/** What one petal shows: four symbols, or one category icon. */
type PetalContent = { items: string[] } | { icon: ReactNode };
const STYLE_ID = "daisywheel-style";

function ensureStyles(doc: Document) {
  if (doc.getElementById(STYLE_ID)) return;
  const style = doc.createElement("style");
  style.id = STYLE_ID;
  style.textContent = DAISYWHEEL_CSS + "\n" + flowerCss(NUM_PETALS) + "\n" + STEAM_OVERRIDES;
  doc.head.appendChild(style);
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

interface Layout { s: number; left: number; top: number }

/** Size and place the wheel in a window: fit, then apply the Size and Position settings. */
function layoutFor(w: number, h: number, st: Look, standalone: boolean, ring: number): Layout {
  const WHEEL_W = wheelW(ring), WHEEL_H = wheelH(ring);
  const fit = Math.min(w / WHEEL_W, h / WHEEL_H);
  // In the separate keyboard window the window itself is sized and moved instead.
  const s = standalone ? fit : fit * Math.max(0.2, Math.min(1, st.size / 100));
  const freeX = w - WHEEL_W * s, freeY = h - WHEEL_H * s;
  const px = standalone ? 0 : st.posX, py = standalone ? 0 : st.posY;
  return { s, left: (freeX / 2) * (1 + px / 100), top: (freeY / 2) * (1 + py / 100) };
}

/**
 * Outside Big Picture, Steam + X opens a separate small "standalone keyboard"
 * window, sized and placed for Steam's keyboard (a wide strip at the bottom).
 * Resize it to fit the wheel and centre it near the bottom of the screen.
 * Steam does the same for its own keyboard with SteamClient.Window.ResizeTo/MoveTo.
 */
function standaloneRect(win: any, st: Look, ring: number): Rect {
  const WHEEL_W = wheelW(ring), WHEEL_H = wheelH(ring);
  const scr = win.screen;
  const availW = scr.availWidth, availH = scr.availHeight;
  const left = scr.availLeft ?? 0, top = scr.availTop ?? 0;
  const size = Math.max(0.2, Math.min(1, st.size / 100));
  const s = Math.min((availH * 0.9) / WHEEL_H, (availW * 0.9) / WHEEL_W) * size;
  const w = Math.ceil(WHEEL_W * s), h = Math.ceil(WHEEL_H * s);
  return {
    width: w, height: h,
    left: Math.round(left + ((availW - w) / 2) * (1 + st.posX / 100)),
    top: Math.round(top + ((availH - h) / 2) * (1 + st.posY / 100)),
  };
}

function fitStandaloneWindow(win: any, st: Look, ring: number): void {
  if (!win) return;
  try { moveWindow(win, standaloneRect(win, st, ring)); } catch (e) { console.debug("[daisywheel] resizing the keyboard window failed", e); }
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
  const [rbHeld, setRbHeld] = useState(false); // RB held: left stick picks a word
  const rbHeldRef = useRef(false);
  const acceptRef = useRef<() => boolean>(() => false);
  const releaseRbRef = useRef<() => void>(() => {});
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
    // Colours of Steam's keyboard as currently themed (skins / CSS Loader themes).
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

  // Apply colour settings to the wheel's document.
  const palette = useMemo(() => paletteFor(settings, measured), [settings, measured]);
  useEffect(() => {
    if (!doc) return;
    let el = doc.getElementById("daisywheel-theme") as HTMLStyleElement | null;
    if (!el) { el = doc.createElement("style"); el.id = "daisywheel-theme"; doc.head.appendChild(el); }
    el.textContent = paletteCss(palette);
  }, [doc, palette]);

  // ---- in use / idle: after `idleAfter` seconds without input, switch to the idle look.
  const [idle, setIdle] = useState(false);
  const idleTimer = useRef<number | undefined>(undefined);
  const activity = () => {
    setIdle(false);
    window.clearTimeout(idleTimer.current);
    const st = settingsRef.current;
    if (st.idleEnabled) idleTimer.current = window.setTimeout(() => setIdle(true), Math.max(1, st.idleAfter) * 1000);
  };
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  useEffect(() => { activity(); return () => window.clearTimeout(idleTimer.current); }, [settings.idleEnabled, settings.idleAfter]);
  activityRef.current = activity;
  const look = settings.idleEnabled && idle ? settings.idle : settings.active;

  // The separate keyboard window is sized for the "in use" look.
  const a = settings.active;
  useEffect(() => {
    if (doc && standaloneRef.current) fitStandaloneWindow(doc.defaultView, a, ring);
  }, [doc, a.size, a.posX, a.posY, ring]);
  // In that window, an idle look shrinks/fades the wheel inside the window instead.
  const layout = standaloneRef.current && look !== a
    ? layoutFor(win.w, win.h, { ...look, posX: look.posX, posY: look.posY, size: Math.min(100, (look.size / Math.max(1, a.size)) * 100) }, false, ring)
    : layoutFor(win.w, win.h, look, standaloneRef.current, ring);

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
  const symbols = SYMBOL_SETS[setIndex];

  // ---- what the flower shows
  const list = useMemo(() => (emoji ? emojiList(emoji) : []), [emoji]);
  const pages = Math.max(1, Math.ceil(list.length / PAGE));
  const cats = useMemo(() => getCategories(), []);
  const petals: PetalContent[] = useMemo(() => {
    if (!emoji) return Array.from({ length: NUM_PETALS }, (_, i) => ({ items: symbols.slice(i * 4, i * 4 + 4) }));
    if (emoji.view === "picker") {
      return cats.slice(0, NUM_PETALS).map((c) => ({ icon: c.icon ? createElement(c.icon, {}) : c.fallback }));
    }
    const start = emoji.page * PAGE;
    return Array.from({ length: NUM_PETALS }, (_, i) => ({
      items: [0, 1, 2, 3].map((j) => { const idx = list[start + i * 4 + j]; return idx === undefined ? "" : emojiText(idx); }),
    }));
  }, [emoji, symbols, list, cats]);
  const title = useMemo((): ReactNode => {
    if (!emoji) return "";
    if (!emojiAvailable()) return "Emoji aren't available in this Steam version";
    const pg = pages > 1 ? `  ${emoji.page + 1}/${pages}` : "";
    if (emoji.view === "picker") return "Emoji · Categories";
    if (emoji.view === "category") return `Emoji · ${cats[emoji.cat]?.name ?? ""}${pg}`;
    if (emoji.view === "most") return list.length ? `Emoji · Most used${pg}` : "Emoji · Most used (none yet)";
    return list.length ? `Emoji · Recently used${pg}` : "Emoji · Recently used (none yet)";
  }, [emoji, pages, list, cats]);

  const send = (key: string) => {
    try {
      manager?.HandleVirtualKeyDown?.(key);
    } catch (e) {
      console.error("[daisywheel] HandleVirtualKeyDown failed", e);
    }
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
    send(t);
    if (/^[A-Za-z0-9']$/.test(t)) setWord((w) => (w + t).slice(-40));
    else finishWord(word, t === "Enter" || /^[.!?]$/.test(t));
  };
  const backspace = () => { send("Backspace"); setWord((w) => w.slice(0, -1)); };
  // Up to 8 suggestions, one per petal direction (most likely at the top, then clockwise).
  const suggestions = useMemo(
    () => (emoji ? [] : word ? predictTop(word, NUM_PETALS) : predictNext(prevWord, sentenceStart, NUM_PETALS)),
    [word, emoji, prevWord, sentenceStart],
  );
  // Which word is picked: right stick if Steam reports it; otherwise the left
  // stick while RB is held; otherwise the top (most likely) one.
  const rsSlot = rsDeg === null ? null : Math.round(rsDeg / (360 / NUM_PETALS)) % NUM_PETALS;
  const pointSlot = rsSlot ?? (rbHeld && petal ? petal - 1 : null);
  const chosen = suggestions.length ? (pointSlot !== null && pointSlot < suggestions.length ? pointSlot : 0) : -1;
  /** RB: take the word the right stick points at (or the top one); with no suggestions, a space. */
  const acceptSuggestion = (): boolean => {
    const w = suggestions[chosen];
    if (!w) return false;
    send((word ? w.slice(word.length) : w) + " ");
    finishWord(w, false);
    return true;
  };
  acceptRef.current = acceptSuggestion;
  const releaseRb = () => {
    if (!rbHeldRef.current) return;
    rbHeldRef.current = false;
    setRbHeld(false);
    acceptRef.current();
  };
  releaseRbRef.current = releaseRb;

  // ---- key repeat: holding a typing button repeats it, like a keyboard key.
  const REPEAT_DELAY = 450, REPEAT_EVERY = 70, REPEAT_MAX_MS = 20000;
  const repeat = useRef<{ btn: number; delay?: number; every?: number; started: number } | null>(null);
  const stopRepeat = (btn?: number) => {
    const r = repeat.current;
    if (!r || (btn !== undefined && r.btn !== btn)) return;
    window.clearTimeout(r.delay);
    window.clearInterval(r.every);
    repeat.current = null;
  };
  const startRepeat = (btn: number, action: () => void) => {
    stopRepeat();
    const r: { btn: number; delay?: number; every?: number; started: number } = { btn, started: Date.now() };
    r.delay = window.setTimeout(() => {
      r.every = window.setInterval(() => {
        if (Date.now() - r.started > REPEAT_MAX_MS) { stopRepeat(); return; } // safety net
        action();
      }, REPEAT_EVERY);
    }, REPEAT_DELAY);
    repeat.current = r;
  };
  const DPAD_KEY: Record<Dir, string> = { up: "ArrowUp", down: "ArrowDown", left: "ArrowLeft", right: "ArrowRight" };
  const DPAD_ID: Record<Dir, number> = { up: 101, down: 102, left: 103, right: 104 };
  dpadRef.current = (dir, down) => {
    activity();
    if (down) { doAndRepeat(DPAD_ID[dir], () => { send(DPAD_KEY[dir]); setWord(""); setPrevWord(""); setSentenceStart(false); }); }
    else stopRepeat(DPAD_ID[dir]);
  };
  /** Do it now, and keep doing it while the button is held. */
  const doAndRepeat = (btn: number, action: () => void) => { action(); startRepeat(btn, action); };
  // Releases come from Steam's raw controller messages as well as menu events,
  // so a repeat never gets stuck.
  const NAV_TO_RAW: Record<number, number> = { [B.OK]: RAW.A, [B.CANCEL]: RAW.B, [B.SECONDARY]: RAW.X, [B.OPTIONS]: RAW.Y, [B.BUMPER_LEFT]: RAW.LB, [B.BUMPER_RIGHT]: RAW.RB };
  useEffect(() => {
    const off = subscribeButtons((action, isDown) => {
      if (action === RAW.RB && !isDown) releaseRbRef.current();
      const r = repeat.current;
      if (r && !isDown && NAV_TO_RAW[r.btn] === action) stopRepeat();
    });
    return () => { off(); stopRepeat(); };
  }, []);

  const updateSet = () => {
    const t = triggers.current;
    setSetIndex(t.lt ? 2 : t.rt ? 1 : 0);
  };
  const turnPage = (delta: number) => {
    setEmoji((st) => (st && st.view !== "picker" ? { ...st, page: (st.page + delta + pages) % pages } : st));
  };
  const nextMode = (st: EmojiState): EmojiState => {
    if (st.view === "picker" || st.view === "category") return { view: "most", cat: st.cat, page: 0 };
    if (st.view === "most") return { view: "recent", cat: st.cat, page: 0 };
    return { view: "picker", cat: st.cat, page: 0 };
  };

  const onDown = (evt: any) => {
    const btn: number = evt?.detail?.button;
    activity();
    if (evt?.detail?.is_repeat && (btn in FACE_TO_SLOT || btn === B.BUMPER_LEFT || btn === B.BUMPER_RIGHT)) {
      // Steam's own repeats: we do our own, so just swallow these.
      evt.stopPropagation?.(); evt.preventDefault?.(); return;
    }
    if (repeat.current && repeat.current.btn !== btn) stopRepeat(); // a new button stops the old repeat
    if (btn in FACE_TO_SLOT && !petal) {
      // Centre circle (stick centred): A space, B exit/back, X Enter, Y emoji/mode.
      if (btn === B.OK) {
        doAndRepeat(btn, () => typeText(" "));
        setCentrePressed("bottom");
      } else if (btn === B.CANCEL) {
        if (emoji) setEmoji(null); // back to the letters
        else { try { manager?.SetVirtualKeyboardHidden?.(); } catch { /* ignore */ } }
        setCentrePressed("right");
      } else if (btn === B.SECONDARY) {
        typeText("Enter");
        setCentrePressed("left");
      } else if (btn === B.OPTIONS) {
        setEmoji((st) => (st ? nextMode(st) : { view: "picker", cat: 0, page: 0 }));
        setCentrePressed("top");
      }
    } else if (btn in FACE_TO_SLOT) {
      const slot = FACE_TO_SLOT[btn];
      if (!emoji) {
        const sym = symbols[(petal - 1) * 4 + slot];
        if (sym) { doAndRepeat(btn, () => typeText(sym)); setPressed(`${petal}-${slot}`); }
      } else if (emoji.view === "picker") {
        if (petal - 1 < cats.length) setEmoji({ view: "category", cat: petal - 1, page: 0 });
      } else {
        const idx = list[emoji.page * PAGE + (petal - 1) * 4 + slot];
        if (idx !== undefined) {
          const text = emojiText(idx);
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
      doAndRepeat(btn, backspace);
    } else if (btn === B.BUMPER_RIGHT) {
      // With suggestions: hold RB (optionally point the left stick at a word), release to type it.
      if (suggestions.length) { rbHeldRef.current = true; setRbHeld(true); }
      else doAndRepeat(btn, () => typeText(" "));
    } else if (btn === B.TRIGGER_LEFT) {
      if (emoji) turnPage(-1); else { triggers.current.lt = true; updateSet(); }
    } else if (btn === B.TRIGGER_RIGHT) {
      if (emoji) turnPage(1); else { triggers.current.rt = true; updateSet(); }
    } else if (btn === B.START) {
      typeText("Enter");
    } else if (btn === B.SELECT) {
      try { manager?.SetVirtualKeyboardHidden?.(); } catch { /* ignore */ }
    } else {
      return; // let Steam handle everything else (Steam button, QAM, ...)
    }
    evt.stopPropagation?.();
    evt.preventDefault?.();
  };

  const onUp = (evt: any) => {
    const btn: number = evt?.detail?.button;
    activity();
    stopRepeat(btn);
    if (btn in FACE_TO_SLOT) { setPressed(null); setCentrePressed(null); }
    else if (btn === B.BUMPER_RIGHT) releaseRb();
    else if (btn === B.BUMPER_LEFT) { /* repeat stopped above */ }
    else if (btn >= B.DIR_UP && btn <= B.DIR_RIGHT) { if (!useMsgs) setDirs((d) => { const n = new Set(d); n.delete(btn); return n; }); }
    else if (btn === B.TRIGGER_LEFT) { triggers.current.lt = false; updateSet(); }
    else if (btn === B.TRIGGER_RIGHT) { triggers.current.rt = false; updateSet(); }
    else return;
    evt.stopPropagation?.();
  };

  // B is a typing button here, so stop Steam treating it as "back".
  const swallow = (evt: any) => { evt?.stopPropagation?.(); evt?.preventDefault?.(); return true; };
  // Steam's own radial menu blocks navigation by returning true from these.
  const stay = () => true;

  const view = (
    <WheelView
      ring={ring}
      wordSize={fontPrefs.wordSize}
      fontFamily={fontCss(fontPrefs.font)}
      petal={rbHeld && rsSlot === null ? -1 : petal}
      petals={petals}
      pressed={pressed}
      layout={layout}
      opacity={look.opacity}
      centre={emoji ? centreEmoji() : centreMain()}
      centrePressed={centrePressed}
      controls={emoji ? CONTROLS_EMOJI : suggestions.length ? CONTROLS_WORDS : CONTROLS_MAIN}
      showHints={settings.showHints}
      words={suggestions}
      chosenWord={chosen}
      title={title}
      emojiMode={!!emoji}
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
      {doc ? createPortal(view, doc.body) : null}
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
  title?: ReactNode;
  emojiMode?: boolean;
}

/** The original DaisywheelJS markup (View/Modal/Wheel/Input/Flower/Petal/Button/Controls) plus the centre circle. */
export function WheelView({ ring = BASE_RING, wordSize = BASE_WORD, fontFamily, petal, petals, pressed, layout, opacity = 100, centre = centreMain(), centrePressed = null, controls = CONTROLS_MAIN, showHints = true, words = [], chosenWord = -1, title = "", emojiMode = false }: WheelViewProps) {
  return (
    <div id="daisywheel-js" className={emojiMode ? "emoji-mode" : ""} style={{ visibility: "visible", opacity: 1, ...(fontFamily ? { fontFamily } : {}) }}>
      <div id="daisywheel-modal-overlay">
        <div id="daisywheel-modal-container">
          <div id="daisywheel-modal" style={{ left: layout.left, top: layout.top, width: wheelW(ring), transform: `scale(${layout.s})` }}>
            <div id="daisywheel" style={{ opacity: Math.max(0.1, Math.min(1, opacity / 100)) }}>
              <div id="daisywheel-input-container">
                <div id="daisywheel-mode-title">{title || "\u00a0"}</div>
              </div>
              <div id="daisywheel-flower-wrap" style={{ width: flowerD(ring) }}>
              {showHints ? <ShoulderLabels controls={controls} ring={ring} /> : null}
              {words.length ? <RingWords words={words} chosen={chosenWord} ring={ring} fontSize={wordSize} /> : null}
              <div id="daisywheel-flower" style={{ borderWidth: ring }}>
                {petals.map((content, i) => (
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
                                <div key={pos} className={`button button-${pos} ${isPressed ? "pressed" : ""}`} style={{ opacity: s ? 1 : 0.5 }}>
                                  {s}
                                </div>
                              );
                            })
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
                <div id="daisywheel-centre" className={petal === 0 ? "selected" : ""}>
                  <div className="buttons">
                    {centre.map(([pos, icon]) => (
                      <div key={pos} className={`button button-${pos} centre-icon ${centrePressed === pos ? "pressed" : ""}`}>{icon}</div>
                    ))}
                  </div>
                </div>
              </div>
              </div>
            </div>
          </div>
        </div>
      </div>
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
  const palette = useMemo(() => paletteFor(settings, measured), [settings, measured]);
  useEffect(() => {
    if (!doc) return;
    let el = doc.getElementById("daisywheel-theme") as HTMLStyleElement | null;
    if (!el) { el = doc.createElement("style"); el.id = "daisywheel-theme"; doc.head.appendChild(el); }
    el.textContent = paletteCss(palette);
  }, [doc, palette]);
  if (!doc) return null;
  const game = currentGame();
  const fp = fontFor(settings, game?.appid ?? null);
  const ring = ringFor(fp.wordSize);
  const look = which === "idle" && settings.idleEnabled ? settings.idle : settings.active;
  const petals: PetalContent[] = Array.from({ length: NUM_PETALS }, (_, i) => ({ items: SYMBOL_SETS[0].slice(i * 4, i * 4 + 4) }));
  return createPortal(
    <div style={{ pointerEvents: "none" }}>
      <WheelView
        ring={ring}
        wordSize={fp.wordSize}
        fontFamily={fontCss(fp.font)}
        petal={1}
        petals={petals}
        pressed={null}
        layout={layoutFor(win.w, win.h, look, false, ring)}
        opacity={look.opacity}
        controls={CONTROLS_WORDS}
        showHints={settings.showHints}
        words={["the", "to", "and", "you", "is", "it", "of", "a"]}
        chosenWord={0}
        title={which === "idle" ? "Idle look (preview)" : "Preview"}
      />
    </div>,
    doc.body,
  );
}
