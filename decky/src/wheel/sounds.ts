/**
 * sounds.ts — the same UI sounds Steam's own keyboard plays: "Typing" when a key
 * is pressed, "BasicNav" when the focus moves. Played through Steam's own sound
 * player, so they follow Steam's UI-sound setting and volume.
 */
const SOUND = { nav: 24, type: 26 } as const; // Steam's ESteamUISound values (BasicNav, Typing)

let player: { PlayNavSound(id: number, force?: boolean): void } | null | undefined;
function getPlayer() {
  if (player !== undefined) return player;
  try {
    const find = (window as any).DFL?.findModuleExport;
    player = find ? find((e: any) => e && typeof e === "object" && typeof e.PlayNavSound === "function") ?? null : null;
  } catch { player = null; }
  return player;
}

export function playSound(kind: keyof typeof SOUND): void {
  try { getPlayer()?.PlayNavSound(SOUND[kind], kind === "type"); } catch { /* ignore */ }
}
