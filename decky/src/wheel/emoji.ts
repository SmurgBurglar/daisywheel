/**
 * emoji.ts — Steam's own emoji data, found in Steam's code (sp.js):
 *   - the EmojiStore (module with "emoji_storage"): FullEmojiList, recent emoji,
 *     skin-tone choices — the same list and recents Steam's keyboard uses
 *   - the icon set (module exporting ABXYButton, Flags, ...): the monochrome
 *     category icons Steam's keyboard shows (Emoji, Activities, Nature, ...)
 * Category boundaries are found exactly like Steam's keyboard does: by the
 * first emoji of each category.
 * "Most used" counts are kept by the wheel itself (Steam only keeps recents).
 */
export interface Category { name: string; icon: any; fallback: string; start: number; end: number }

const CATEGORY_DEFS: { name: string; first: string; icon: string; fallback: string }[] = [
  { name: "People", first: "\u{1F600}", icon: "Emoji", fallback: "\u{1F600}" },
  { name: "Activity", first: "\u{1F486}", icon: "Activities", fallback: "\u{1F486}" },
  { name: "Animals", first: "\u{1F435}", icon: "Nature", fallback: "\u{1F435}" },
  { name: "Food", first: "\u{1F347}", icon: "Food", fallback: "\u{1F347}" },
  { name: "Travel", first: "\u{1F30D}", icon: "Travel", fallback: "\u{1F30D}" },
  { name: "Objects", first: "\u{1F453}", icon: "Objects", fallback: "\u{1F453}" },
  { name: "Symbols", first: "\u{1F48B}", icon: "Symbols", fallback: "\u{1F48B}" },
  { name: "Flags", first: "\u{1F3C1}", icon: "Flags", fallback: "\u{1F3C1}" },
];

let store: any = null;
let icons: any = null;
let categories: Category[] | null = null;
let searched = false;

function search() {
  if (searched) return;
  searched = true;
  let req: any;
  try {
    (window as any).webpackChunksteamui.push([[Symbol("daisywheel-emoji")], {}, (r: any) => { req = r; }]);
  } catch { return; }
  if (!req?.m) return;
  for (const id of Object.keys(req.m)) {
    if (store && icons) break;
    let src = "";
    try { src = Function.prototype.toString.call(req.m[id]); } catch { continue; }
    const wantStore = !store && src.includes('"emoji_storage"');
    const wantIcons = !icons && src.includes("ABXYButton:()=>") && src.includes("Flags:()=>");
    if (!wantStore && !wantIcons) continue;
    let ex: any;
    try { ex = req(id); } catch { continue; }
    if (!ex) continue;
    if (wantIcons && typeof ex.Flags === "function" && typeof ex.Emoji === "function") icons = ex;
    if (wantStore) {
      for (const k of Object.keys(ex)) {
        let v: any;
        try { v = ex[k]; } catch { continue; }
        if (v && Array.isArray(v.FullEmojiList) && typeof v.GetRecentEmoji === "function") { store = v; break; }
      }
    }
  }
  console.log("[daisywheel] emoji store:", !!store, "icons:", !!icons);
}

export function emojiAvailable(): boolean { search(); return !!store; }

export function getCategories(): Category[] {
  search();
  if (categories) return categories;
  const list: any[] = store?.FullEmojiList ?? [];
  const starts = CATEGORY_DEFS.map((d) => list.findIndex((e) => e.key === d.first));
  categories = CATEGORY_DEFS.map((d, i) => {
    const start = Math.max(0, starts[i]);
    const next = starts.slice(i + 1).find((s) => s > start);
    return { name: d.name, fallback: d.fallback, icon: icons?.[d.icon] ?? null, start, end: next ?? list.length };
  });
  return categories;
}

export function recentIcon(): any { search(); return icons?.Recent ?? null; }

/** One of Steam's monochrome icon components by name (e.g. "Emoji", "Close"), or null. */
export function steamIcon(name: string): any { search(); return icons?.[name] ?? null; }

// Skin-tone modifiers, indexed by Steam's tint (1 light .. 5 dark).
const TINTS = ["", "\u{1F3FB}", "\u{1F3FC}", "\u{1F3FD}", "\u{1F3FE}", "\u{1F3FF}"];

/**
 * Fill in Steam's placeholders the way its keyboard does (function `Le` in
 * virtualkeyboard.js): keys can hold "*DEFAULT_PLACEHOLDER*" (emoji marker
 * U+FE0F when no tint is chosen) and "%TINT_PLACEHOLDER%" (where the skin tone goes).
 */
export function applyTint(key: string, tint: number): string {
  if (!(tint >= 1 && tint <= 5)) return key.replace("*DEFAULT_PLACEHOLDER*", "\uFE0F").replace("%TINT_PLACEHOLDER%", "");
  const k = key.replace("*DEFAULT_PLACEHOLDER*", "");
  return k.includes("%TINT_PLACEHOLDER%") ? k.replace("%TINT_PLACEHOLDER%", TINTS[tint]) : k + TINTS[tint];
}

/** Names of the skin tones (0 = default), with a hand to show each. */
export const SKIN_TONES: [string, string][] = [
  ["Default", "\u270B"], ["Light", "\u270B\u{1F3FB}"], ["Medium-light", "\u270B\u{1F3FC}"],
  ["Medium", "\u270B\u{1F3FD}"], ["Medium-dark", "\u270B\u{1F3FE}"], ["Dark", "\u270B\u{1F3FF}"],
];

/**
 * The text for emoji #index. Skin tone: the wheel's own choice (1..5) if set,
 * otherwise the one picked for this emoji in Steam's keyboard, if any.
 */
export function emojiText(index: number, tone = 0): string {
  const e = store?.FullEmojiList?.[index];
  if (!e) return "";
  let tint = -1;
  if (e.nNumTints) {
    if (tone >= 1 && tone <= 5) tint = tone;
    else { try { tint = store.GetEmojiTint(index); } catch { /* ignore */ } }
  }
  return applyTint(String(e.key), tint);
}

export function categoryIndices(c: Category): number[] {
  const out: number[] = [];
  for (let i = c.start; i < c.end; i++) out.push(i);
  return out;
}

export function recentIndices(): number[] {
  search();
  try { return [...(store?.GetRecentEmoji?.() ?? [])].filter((n) => typeof n === "number"); } catch { return []; }
}

const COUNTS_KEY = "daisywheel.emojiCounts";
function loadCounts(): Record<string, number> {
  try { return JSON.parse(localStorage.getItem(COUNTS_KEY) || "{}"); } catch { return {}; }
}

export function mostUsedIndices(): number[] {
  const c = loadCounts();
  return Object.keys(c).map(Number).filter((n) => !isNaN(n)).sort((a, b) => c[b] - c[a]);
}

/** Record a use: Steam's recents (shared with Steam's keyboard) and our own counts. */
export function noteUsed(index: number): void {
  try { store?.AddRecentEmoji?.(index); } catch { /* ignore */ }
  const c = loadCounts();
  c[index] = (c[index] ?? 0) + 1;
  try { localStorage.setItem(COUNTS_KEY, JSON.stringify(c)); } catch { /* ignore */ }
}

/**
 * Steam's text fields use "Motiva Sans", which has no emoji, so typed emoji are
 * drawn from whatever font has them (on the Deck often black and white ones).
 * Add Steam's colour emoji font (Twemoji) to "Motiva Sans" for emoji characters
 * only (unicode-range), so letters, digits and symbols like (c) are unchanged.
 */
const EMOJI_FONT_ID = "daisywheel-emoji-font";
const EMOJI_RANGE = "U+200D, U+20E3, U+231A-231B, U+23E9-23F3, U+23F8-23FA, U+2600-27BF, U+2934-2935, U+2B05-2B07, U+2B1B-2B1C, U+2B50, U+2B55, U+3030, U+303D, U+3297, U+3299, U+FE0F, U+1F000-1FAFF, U+E0020-E007F";
export function installEmojiFont(doc: Document | null | undefined): void {
  if (!doc?.head || doc.getElementById(EMOJI_FONT_ID)) return;
  const st = doc.createElement("style");
  st.id = EMOJI_FONT_ID;
  st.textContent = `@font-face { font-family: "Motiva Sans"; src: local("Twemoji"), local("Noto Color Emoji"); unicode-range: ${EMOJI_RANGE}; }`;
  doc.head.appendChild(st);
}
export function removeEmojiFont(doc: Document | null | undefined): void {
  try { doc?.getElementById(EMOJI_FONT_ID)?.remove(); } catch { /* ignore */ }
}
