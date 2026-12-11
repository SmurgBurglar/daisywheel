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

/** The text for emoji #index, with the skin tone the user picked in Steam's keyboard. */
export function emojiText(index: number): string {
  const e = store?.FullEmojiList?.[index];
  if (!e) return "";
  let key: string = e.key;
  if (e.nNumTints === 1) {
    let tint = -1;
    try { tint = store.GetEmojiTint(index); } catch { /* ignore */ }
    if (tint >= 1 && tint <= 5) {
      const mod = String.fromCodePoint(0x1f3fa + tint); // 1F3FB light .. 1F3FF dark
      const first = String.fromCodePoint(key.codePointAt(0)!);
      key = first + mod + key.slice(first.length).replace(/^️/, "");
    }
  }
  return key;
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
