/**
 * predict.ts — simple word completion: the most likely word starting with what
 * you've typed so far. Words you finish yourself are remembered and
 * preferred (kept on this device only).
 */
import { WORDS } from "./words";

const DICT: string[] = WORDS.split(" ");

// ---- censor: swear words, slurs, explicit and spam words are never suggested
// while it's on (the setting "Censor suggestions"). You can still type them.
const CENSORED = new Set((
  "anal anus arse arsehole asshole assholes bastard bastards bdsm beastiality bestiality bitch bitches bitchy " +
  "blowjob blowjobs bollocks boner boob boobs bukkake busty cialis clit clitoris cock cocks cum cumming cumshot " +
  "cumshots cunt cunts deepthroat dick dicks dickhead dildo dildos dyke ejaculation erotic erotica fag fags faggot " +
  "faggots fetish fisting fuck fucked fucker fuckers fucking fucks gangbang handjob hardcore hentai horny incest " +
  "jizz kike lolita masturbate masturbating masturbation milf motherfucker nigga niggas nigger niggers nipple " +
  "nipples nude nudes nudity orgasm orgy panties penis piss pissed porn porno pornography pussy pussies rape raped " +
  "rapist retard retarded sexo sexy shemale shemales shit shits shitty slut sluts spank spanking sperm spic squirt " +
  "strapon tgp thong thongs threesome tits titties tranny twat upskirt vagina viagra voyeur voyeurweb wank wanker " +
  "whore whores xxx"
).split(" "));
let censor = true;
/** Turn the censor on or off (from the settings). */
export function setCensor(on: boolean): void { censor = on; }
const allowed = (w: string) => !censor || !CENSORED.has(w.toLowerCase());
const LEARNED_KEY = "daisywheel.learnedWords";
const MAX_LEARNED = 3000;

let learned: Record<string, number> | null = null;
function loadLearned(): Record<string, number> {
  if (learned) return learned;
  try { learned = JSON.parse(localStorage.getItem(LEARNED_KEY) || "{}"); } catch { learned = {}; }
  return learned!;
}

/** Remember a word the user typed or accepted. */
export function learnWord(word: string): void {
  const w = word.toLowerCase();
  if (!/^[a-z][a-z']+$/.test(w)) return;
  const l = loadLearned();
  l[w] = (l[w] ?? 0) + 1;
  const keys = Object.keys(l);
  if (keys.length > MAX_LEARNED) {
    keys.sort((a, b) => l[a] - l[b]).slice(0, keys.length - MAX_LEARNED).forEach((k) => delete l[k]);
  }
  try { localStorage.setItem(LEARNED_KEY, JSON.stringify(l)); } catch { /* ignore */ }
}

/** Match the case of what was typed: "Hel" -> "Hello", "HEL" -> "HELLO". */
function applyCase(prefix: string, word: string): string {
  if (prefix.length > 1 && prefix === prefix.toUpperCase() && /[A-Z]/.test(prefix)) return word.toUpperCase();
  if (/^[A-Z]/.test(prefix)) return word.charAt(0).toUpperCase() + word.slice(1);
  return word;
}

/** The most likely completion of `prefix` (the whole word), or null. */
export function predict(prefix: string): string | null {
  const p = prefix.toLowerCase();
  if (!p || !/^[a-z']+$/.test(p)) return null;
  // Your own words first: a word used twice or more beats the dictionary.
  const l = loadLearned();
  let best: string | null = null, bestCount = 1;
  for (const w in l) {
    if (w.length > p.length && w.startsWith(p) && l[w] > bestCount && allowed(w)) { best = w; bestCount = l[w]; }
  }
  if (!best) best = DICT.find((w) => w.length > p.length && w.startsWith(p) && allowed(w)) ?? null;
  // Words used once still count when the dictionary has nothing.
  if (!best) for (const w in l) if (w.length > p.length && w.startsWith(p) && allowed(w)) { best = w; break; }
  return best ? applyCase(prefix, best) : null;
}

/** Up to `n` likely completions of `prefix`, most likely first. */
export function predictTop(prefix: string, n: number): string[] {
  const p = prefix.toLowerCase();
  if (!p || !/^[a-z']+$/.test(p)) return [];
  const l = loadLearned();
  const out: string[] = [];
  const seen = new Set<string>();
  const add = (w: string) => { if (!seen.has(w) && out.length < n && allowed(w)) { seen.add(w); out.push(w); } };
  // Your words used twice or more, most used first.
  Object.keys(l).filter((w) => w.length > p.length && w.startsWith(p) && l[w] > 1).sort((a, b) => l[b] - l[a]).forEach(add);
  for (const w of DICT) { if (out.length >= n) break; if (w.length > p.length && w.startsWith(p)) add(w); }
  Object.keys(l).filter((w) => w.length > p.length && w.startsWith(p)).forEach(add);
  return out.map((w) => applyCase(prefix, w));
}

// ---- next-word prediction (before any letter of the next word is typed)
const BIGRAM_KEY = "daisywheel.nextWords";
let bigrams: Record<string, Record<string, number>> | null = null;
function loadBigrams() {
  if (bigrams) return bigrams;
  try { bigrams = JSON.parse(localStorage.getItem(BIGRAM_KEY) || "{}"); } catch { bigrams = {}; }
  return bigrams!;
}
/** Remember that `next` followed `prev` ("" = start of a sentence). */
export function learnNext(prev: string, next: string): void {
  const p = prev.toLowerCase(), n = next.toLowerCase();
  if (!/^[a-z']*$/.test(p) || !/^[a-z][a-z']*$/.test(n)) return;
  const b = loadBigrams();
  const row = (b[p] ??= {});
  row[n] = (row[n] ?? 0) + 1;
  const keys = Object.keys(b);
  if (keys.length > 4000) delete b[keys[0]]; // keep it bounded
  try { localStorage.setItem(BIGRAM_KEY, JSON.stringify(b)); } catch { /* ignore */ }
}

// Used until it has learned what you type: common sentence starts / common next words.
const START_WORDS = ["I", "hello", "hey", "the", "you", "it", "what", "this", "we", "is", "can", "how", "hi", "thanks", "yes", "no", "my", "do"];
const NEXT_WORDS = ["the", "to", "and", "a", "is", "you", "of", "it", "in", "for", "that", "I", "on", "with", "be", "are"];

/** Up to `n` likely next words after `prev`; capitalised at the start of a sentence. */
export function predictNext(prev: string, sentenceStart: boolean, n: number): string[] {
  const row = loadBigrams()[sentenceStart ? "" : prev.toLowerCase()] ?? {};
  const out: string[] = [];
  const seen = new Set<string>();
  const add = (w: string) => { const k = w.toLowerCase(); if (!seen.has(k) && out.length < n && allowed(k)) { seen.add(k); out.push(w); } };
  Object.keys(row).sort((a, b) => row[b] - row[a]).forEach((w) => add(w === "i" ? "I" : w));
  (sentenceStart ? START_WORDS : NEXT_WORDS).forEach(add);
  return out.map((w) => (sentenceStart ? w.charAt(0).toUpperCase() + w.slice(1) : w));
}

// ---- corrections: words spelt nearly the same (for the word the cursor is in)
const DICT_RANK = new Map(DICT.map((w, i) => [w, i]));
/** Is this a word we know (the dictionary or one you've used)? */
export function isKnown(word: string): boolean {
  const w = word.toLowerCase();
  return DICT_RANK.has(w) || (loadLearned()[w] ?? 0) > 0;
}
/** Letters changed, added, removed or swapped to get from a to b; past `max` it stops counting. */
function distance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev2: number[] = [], prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let low = i;
    for (let j = 1; j <= b.length; j++) {
      let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, prev2[j - 2] + 1);
      cur.push(v);
      low = Math.min(low, v);
    }
    if (low > max) return max + 1;
    prev2 = prev; prev = cur;
  }
  return prev[b.length];
}
/** Up to `n` corrections of `word`: closest spelling first, then the more common word. */
export function correct(word: string, n: number): string[] {
  const w = word.toLowerCase();
  if (w.length < 2 || !/^[a-z']+$/.test(w)) return [];
  const max = w.length <= 4 ? 1 : 2;
  const l = loadLearned();
  const found: [string, number, number][] = [];
  const consider = (c: string, rank: number) => {
    if (c === w || !allowed(c)) return;
    const d = distance(w, c, max);
    if (d <= max) found.push([c, d, rank]);
  };
  DICT.forEach((c, i) => consider(c, i));
  for (const c in l) if (!DICT_RANK.has(c) && l[c] > 1) consider(c, DICT.length - l[c]);
  found.sort((a, b) => a[1] - b[1] || a[2] - b[2]);
  return found.slice(0, n).map(([c]) => applyCase(word, c));
}
