/**
 * theme.ts — the wheel's colours.
 *  - "classic": the original DaisywheelJS colours.
 *  - "match":   the colours of the Deck's Home screen (near-black panels,
 *               grey highlights), the same on every screen; Steam's button
 *               colour variables are used if a theme defines them, and a CSS
 *               Loader theme's accent colours (Outrun, Phantom) tint and
 *               outline the highlighted petal and word. Keyboard
 *               skins are ignored on purpose.
 *  - "custom":  the user's colours on top of the matched ones.
 */
import { ColourKey, Settings } from "../settings";
import { PadKind, PS_COLOURS } from "./pad";

export type Palette = Record<ColourKey | "inner" | "centre" | "centreSel" | "pressed" | "chip" | "band" | "wordSel" | "accent" | "accent2" | "labelRing" | "word", string>;

export const CLASSIC: Palette = {
  ring: "#15232d", flower: "#1d303e", inner: "#223846", petal: "#223846", selected: "#3a596b",
  centre: "#223846", centreSel: "#3a596b", text: "#ffffff", pressed: "#555555", chip: "#1d303e",
  band: "#192a36", wordSel: "#bd8f1a", accent: "", accent2: "", labelRing: "#0c1319", word: "",
  x: "#19417f", y: "#bd8f1a", b: "#a01b10", a: "#5e8d00",
};

/** The Deck's Home screen look: near-black, dark grey panels, lighter grey focus. */
export const HOME: Partial<Palette> = {
  ring: "#0b0d10", flower: "#1d2026", band: "#14161b", petal: "#2a2e36", inner: "#2a2e36",
  centre: "#2a2e36", selected: "#454b56", centreSel: "#454b56", pressed: "#1a9fff",
  text: "#ffffff", chip: "#1d2026",
};

// ---- colour helpers
type RGB = [number, number, number, number];
function parse(c: string): RGB | null {
  const m = c.match(/rgba?\(([^)]+)\)/);
  if (m) {
    const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number);
    return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1];
  }
  const h = c.match(/^#([0-9a-f]{6})$/i);
  if (h) { const n = parseInt(h[1], 16); return [n >> 16, (n >> 8) & 255, n & 255, 1]; }
  return null;
}
const hex = ([r, g, b]: RGB) => "#" + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("");
function mix(a: string, b: string, t: number): string {
  const x = parse(a), y = parse(b);
  if (!x || !y) return a;
  return hex([x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t, 1]);
}
const solid = (c: string | undefined) => { const p = c ? parse(c) : null; return p && p[3] > 0.05 ? hex(p) : null; };

function cssVar(doc: Document, name: string): string | null {
  try { return doc.defaultView!.getComputedStyle(doc.documentElement).getPropertyValue(name).trim() || null; } catch { return null; }
}

/**
 * The "match" colours: the Deck's Home screen look on every screen (the page
 * behind the keyboard isn't sampled any more, since it differs per screen),
 * plus Steam's controller-button colour variables if a theme defines them.
 */
export function measureSteamTheme(fallbackDoc: Document | null | undefined): Partial<Palette> | null {
  let doc: Document | null | undefined = null;
  try { doc = (window as any).DFL?.findSP?.()?.document; } catch { /* ignore */ }
  doc = doc ?? fallbackDoc;
  const out: Partial<Palette> = { ...HOME };
  if (!doc?.defaultView) return out;
  const blue = cssVar(doc, "--gpColor-Blue"), yellow = cssVar(doc, "--gpColor-Yellow");
  const red = cssVar(doc, "--gpColor-Red"), green = cssVar(doc, "--gpColor-Green");
  if (blue && solid(blue)) out.x = solid(blue)!;
  if (yellow && solid(yellow)) out.y = solid(yellow)!;
  if (red && solid(red)) out.b = solid(red)!;
  if (green && solid(green)) out.a = solid(green)!;
  // Accent colours of CSS Loader themes that publish them as variables
  // (Outrun: --custom-sp-color / --custom-sp-color2; Phantom: --phantom-color).
  const accent = [cssVar(doc, "--custom-sp-color"), cssVar(doc, "--phantom-color")].map((v) => (v ? solid(v) : null)).find(Boolean);
  const accent2 = cssVar(doc, "--custom-sp-color2");
  if (accent) out.accent = accent;
  if (accent && accent2 && solid(accent2)) out.accent2 = solid(accent2)!;
  return out;
}

/**
 * The colours in use. Classic is fixed. Otherwise: Steam Home, then a CSS
 * Loader theme's accent (Steam Home only), then any colours you picked
 * (Custom in the Decky menu, or the X colour page on the wheel).
 */
export function paletteFor(s: Settings, measured: Partial<Palette> | null, pad: PadKind = "xbox"): Palette {
  const p: Palette = s.profile === "classic" ? { ...CLASSIC } : { ...CLASSIC, ...(measured ?? {}) };
  p.wordSel = p.y; // highlighted word: the Y colour unless a theme or you choose
  // A PlayStation controller: its button colours (x / y / b / a are the left / top / right / bottom buttons).
  if (pad === "playstation") { p.x = PS_COLOURS.left; p.y = PS_COLOURS.top; p.b = PS_COLOURS.right; p.a = PS_COLOURS.bottom; }
  if (s.profile === "match" && p.accent) {
    // A theme's accent: highlighted petal tinted and glowing in it, highlighted
    // word in it, pressed button in its second colour.
    p.selected = p.centreSel = mix(p.petal, p.accent, 0.3);
    p.wordSel = p.accent;
    p.pressed = p.accent2 || p.accent;
  } else if (s.profile !== "match") p.accent = p.accent2 = "";
  if (s.profile !== "classic") {
    const c = s.colours;
    if (c.ring) p.ring = c.ring;
    if (c.flower) p.flower = p.chip = c.flower;
    if (c.petal) p.petal = p.inner = p.centre = c.petal;
    if (c.selected) { p.selected = p.centreSel = c.selected; if (!c.pressed && !p.accent) p.pressed = mix(c.selected, "#000000", 0.35); }
    if (c.text) p.text = c.text;
    if (c.x) p.x = c.x;
    if (c.y) { p.y = c.y; if (!p.accent) p.wordSel = c.y; }
    if (c.b) p.b = c.b;
    if (c.a) p.a = c.a;
    if (c.flower || c.ring) p.band = mix(p.flower, p.ring, 0.5);
    if (c.band) p.band = c.band;
    if (c.word) p.wordSel = c.word;
    if (c.pressed) p.pressed = c.pressed;
  }
  p.labelRing = s.profile !== "classic" && s.colours.labelRing ? s.colours.labelRing : mix(p.ring, "#000000", 0.45);
  if (!s.monoButtons) return p;
  // Monochrome A/B/X/Y: one grey, a step lighter than the selected petal.
  const g = mix(p.selected, p.text, 0.25);
  return { ...p, x: g, y: g, b: g, a: g };
}

/** Every colour the active CSS Loader themes use, as #rrggbb (see-through ones made solid), sorted by hue. */
export function themeColours(fallbackDoc: Document | null | undefined): string[] {
  let doc: Document | null | undefined = null;
  try { doc = (window as any).DFL?.findSP?.()?.document; } catch { /* ignore */ }
  doc = doc ?? fallbackDoc;
  if (!doc) return [];
  const re = /#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)|hsla?\([^)]*\)/g;
  const canvas = doc.createElement("canvas").getContext("2d");
  const seen = new Set<string>();
  // CSS Loader adds each theme as a <style> whose id is a UUID.
  doc.querySelectorAll("style").forEach((el) => {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(el.id)) return;
    for (const m of el.textContent?.match(re) ?? []) {
      if (!canvas) break;
      canvas.fillStyle = "#000000";
      canvas.fillStyle = m;
      const v = String(canvas.fillStyle);
      const p = parse(v);
      if (p && p[3] >= 0.15) seen.add(hex(p));
    }
  });
  const hue = (h: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
    if (d < 0.08) return 1000 + (r + g + b); // greys last, dark to light
    const H = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return ((H * 60) + 360) % 360;
  };
  return [...seen].sort((a, b) => hue(a) - hue(b));
}

/** CSS that applies a palette (loaded after the original stylesheet). */
export function paletteCss(p: Palette, outline = false): string {
  return (outline ? outlineCss(p) : "") + (p.accent ? accentCss(p) : "") + `
#daisywheel-js { color: ${p.text}; --dw-word-chosen: ${p.wordSel}; --dw-word-band: ${p.band}; --dw-label-ring: ${p.labelRing};
  --dw-face-left: ${p.x}; --dw-face-top: ${p.y}; --dw-face-right: ${p.b}; --dw-face-bottom: ${p.a}; }
#daisywheel-js #daisywheel-modal-overlay { background: transparent; }
#daisywheel-js #daisywheel-modal-overlay:before { display: none; }
#daisywheel-js #daisywheel-flower { border-color: ${p.ring}; background: ${p.flower}; }
#daisywheel-js #daisywheel-flower:before { background-color: ${p.inner}; }
#daisywheel-js .petal { background-color: ${p.petal}; }
#daisywheel-js .petal-container.selected .petal { background-color: ${p.selected}; }
#daisywheel-js #daisywheel-centre { background-color: ${p.centre}; }
#daisywheel-js #daisywheel-centre.selected { background-color: ${p.centreSel}; }
#daisywheel-js .button, #daisywheel-js .petal-icon, #daisywheel-js #daisywheel-centre .centre-icon { color: ${p.text}; }
#daisywheel-js .selected .button-left { background: ${p.x}; }
#daisywheel-js .selected .button-top { background: ${p.y}; }
#daisywheel-js .selected .button-right { background: ${p.b}; }
#daisywheel-js .selected .button-bottom { background: ${p.a}; }
#daisywheel-js .selected .button.pressed { background: ${p.pressed}; }
#daisywheel-js .control-ui-icon:before { background: ${p.chip}; color: ${p.text}; }
`;
}

/** A/B/X/Y as circular outlines: a ring in the button colour, see-through inside (filled while pressed). */
function outlineCss(p: Palette): string {
  const ring = (cls: string, c: string) =>
    `#daisywheel-js .selected .${cls}:not(.pressed) { background: transparent !important; box-shadow: inset 0 0 0 3px ${c}; }\n`;
  return ring("button-left", p.x) + ring("button-top", p.y) + ring("button-right", p.b) + ring("button-bottom", p.a);
}

/** A theme accent: a glow and an edge in it around the highlighted petal and centre. */
function accentCss(p: Palette): string {
  return `#daisywheel-js .petal-container.selected .petal, #daisywheel-js #daisywheel-centre.selected {
  box-shadow: 0 0 0 2px ${p.accent}, 0 0 16px ${p.accent}; }
`;
}
