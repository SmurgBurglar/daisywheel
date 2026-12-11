/**
 * caret.ts — the text around the text cursor in another program, for the word ring's
 * corrections. The wheel can only read Steam's own text fields itself; on Windows the
 * watcher (inject.ps1) reads the focused field through UI Automation (what screen
 * readers use) and passes it in with window.__daisywheelPC.caret(before, after).
 */

let last: { before: string; after: string; at: number } | null = null;

/** From the watcher: up to 40 characters each side of the cursor ("" = nothing readable). */
export function setExternalCaret(before: string, after: string): void {
  last = { before: String(before ?? ""), after: String(after ?? ""), at: Date.now() };
}
export function clearExternalCaret(): void { last = null; }

/** The latest reading, if it's recent (the watcher sends it four times a second at most, on change). */
export function externalCaret(): { before: string; after: string } | null {
  return last && Date.now() - last.at < 10_000 ? { before: last.before, after: last.after } : null;
}
