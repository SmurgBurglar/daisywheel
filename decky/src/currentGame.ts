/** The game currently running (for per-game settings), or null in Steam's own menus. */
export interface Game { appid: string; name: string }

export function currentGame(windowInstance?: any): Game | null {
  const w = window as any;
  try {
    const app = w.SteamUIStore?.MainRunningApp ?? w.Router?.MainRunningApp;
    if (app?.appid) return { appid: String(app.appid), name: String(app.display_name ?? app.appid) };
  } catch { /* ignore */ }
  try {
    // The in-game overlay window knows which game it belongs to.
    const id = windowInstance?.params?.browserInfo?.m_unAppID ?? windowInstance?.BrowserInfo?.m_unAppID;
    if (id) {
      const ov = w.appStore?.GetAppOverviewByAppID?.(Number(id));
      return { appid: String(id), name: String(ov?.display_name ?? id) };
    }
  } catch { /* ignore */ }
  return null;
}
