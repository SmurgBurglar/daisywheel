/**
 * theme.ts — the wheel's colours.
 *  - "classic": the original DaisywheelJS colours.
 *  - "match":   taken from Steam's UI theme: the colour variables Steam's
 *               interface is styled with (--gpSystem…Grey, --gpColor-…),
 *               which CSS Loader themes on the Deck change too. Keyboard skins
 *               are ignored on purpose.
 *  - "custom":  the user's colours on top of the matched ones.
 */
import { ColourKey, Settings } from "../settings";

export type Palette = Record<ColourKey | "inner" | "centre" | "centreSel" | "pressed" | "chip", string>;

export const CLASSIC: Palette = {
  ring: "#15232d", flower: "#1d303e", inner: "#223846", petal: "#223846", selected: "#3a596b",
  centre: "#223846", centreSel: "#3a596b", text: "#ffffff", pressed: "#555555", chip: "#1d303e",
  x: "#19417f", y: "#bd8f1a", b: "#a01b10", a: "#5e8d00",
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

/** A CSS colour blended over `under` (for semi-transparent colours), as hex. */
function over(c: string, under: string): string | null {
  const x = parse(c), u = parse(under);
  if (!x || x[3] < 0.05) return null;
  if (!u || x[3] >= 0.99) return hex(x);
  const t = x[3];
  return hex([u[0] + (x[0] - u[0]) * t, u[1] + (x[1] - u[1]) * t, u[2] + (x[2] - u[2]) * t, 1]);
}

function cssVar(doc: Document, name: string): string | null {
  try { return doc.defaultView!.getComputedStyle(doc.documentElement).getPropertyValue(name).trim() || null; } catch { return null; }
}

/** Background colour actually showing at a point of the page (walks up to the first solid one). */
function backgroundAt(doc: Document, x: number, y: number): string | null {
  const win = doc.defaultView!;
  let el: Element | null = doc.elementFromPoint(x, y);
  for (; el; el = el.parentElement) {
    if ((el as HTMLElement).id === "daisywheel-js" || el.closest?.("#daisywheel-js")) continue;
    const c = parse(win.getComputedStyle(el).backgroundColor);
    if (c && c[3] > 0.5) return hex(c);
  }
  return null;
}

/**
 * Colours of the Steam UI as it is currently themed (including CSS Loader
 * themes), read from the main Steam window: the page background and text
 * colour actually showing, plus Steam's gamepad-UI colour variables where
 * they exist. Keyboard skins are deliberately not used.
 */
export function measureSteamTheme(fallbackDoc: Document | null | undefined): Partial<Palette> | null {
  let doc: Document | null | undefined = null;
  try { doc = (window as any).DFL?.findSP?.()?.document; } catch { /* ignore */ }
  doc = doc ?? fallbackDoc;
  if (!doc?.defaultView) return null;
  const win = doc.defaultView;
  const out: Partial<Palette> = {};
  // Page background: sample a few points away from the centre (where the wheel is).
  const w = win.innerWidth, h = win.innerHeight;
  const samples = [[0.06, 0.5], [0.94, 0.5], [0.5, 0.95], [0.06, 0.95]]
    .map(([fx, fy]) => { try { return backgroundAt(doc!, w * fx, h * fy); } catch { return null; } })
    .filter((c): c is string => !!c);
  let bg: string | null = samples[0] ?? null;
  if (!bg) { try { bg = solid(win.getComputedStyle(doc.body).backgroundColor); } catch { /* ignore */ } }
  const varBg = cssVar(doc, "--gpBackground-DarkMedium");
  if (bg) {
    const petal = (varBg && over(varBg, bg)) || mix(bg, "#ffffff", 0.08);
    const sel = mix(petal, "#ffffff", 0.2);
    Object.assign(out, {
      ring: mix(bg, "#000000", 0.35), flower: bg, chip: bg,
      petal, inner: petal, centre: petal, selected: sel, centreSel: sel, pressed: mix(sel, "#000000", 0.35),
    });
  }
  try { const t = solid(win.getComputedStyle(doc.body).color); if (t) out.text = t; } catch { /* ignore */ }
  // Steam's controller-button colours, if the UI defines them.
  const blue = cssVar(doc, "--gpColor-Blue"), yellow = cssVar(doc, "--gpColor-Yellow");
  const red = cssVar(doc, "--gpColor-Red"), green = cssVar(doc, "--gpColor-Green");
  if (blue && solid(blue)) out.x = solid(blue)!;
  if (yellow && solid(yellow)) out.y = solid(yellow)!;
  if (red && solid(red)) out.b = solid(red)!;
  if (green && solid(green)) out.a = solid(green)!;
  return Object.keys(out).length ? out : null;
}

export function paletteFor(s: Settings, measured: Partial<Palette> | null): Palette {
  if (s.profile === "classic") return CLASSIC;
  const base: Palette = { ...CLASSIC, ...(measured ?? {}) };
  if (s.profile === "custom") {
    const c = s.colours;
    const out = { ...base, ...Object.fromEntries(Object.entries(c).filter(([, v]) => !!v)) } as Palette;
    if (c.petal) { out.inner = c.petal; out.centre = c.petal; }
    if (c.selected) { out.centreSel = c.selected; out.pressed = mix(c.selected, "#000000", 0.35); }
    if (c.flower) out.chip = c.flower;
    return out;
  }
  return base;
}

/** CSS that applies a palette (loaded after the original stylesheet). */
export function paletteCss(p: Palette): string {
  return `
#daisywheel-js { color: ${p.text}; --dw-word-chosen: ${p.y}; }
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
