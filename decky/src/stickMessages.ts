/**
 * stickMessages.ts — reads stick/d-pad directions by LISTENING to Steam's
 * controller messages (SteamClient.Input.RegisterForControllerInputMessages),
 * the same messages Steam's own menu navigation listens to.
 *
 * This only subscribes; it never changes the controller's mode. (The previous
 * version used Steam's controller "state feed", which puts the controller in
 * its calibration/test mode and blocked all input. That is gone.)
 *
 * Message callback (from sp.js): (controllerIndex, action, pressed, x, y)
 * Action ids (EControllerActionOrigin-style enum in sp.js):
 *   DPAD_UP 4, DPAD_RIGHT 5, DPAD_DOWN 6, DPAD_LEFT 7,
 *   LEFTSTICK_UP 20, LEFTSTICK_DOWN 21, LEFTSTICK_LEFT 22, LEFTSTICK_RIGHT 23
 * Separate up/right/... messages with explicit press AND release, so holding a
 * diagonal reports two directions at once.
 */
export const DIR = { UP: "up", DOWN: "down", LEFT: "left", RIGHT: "right" } as const;
export type Dir = (typeof DIR)[keyof typeof DIR];

const ACTION_TO_DIR: Record<number, Dir> = {
  4: "up", 5: "right", 6: "down", 7: "left",
  20: "up", 21: "down", 22: "left", 23: "right",
};

export function isAvailable(): boolean {
  return typeof (window as any).SteamClient?.Input?.RegisterForControllerInputMessages === "function";
}

/**
 * Subscribe while a component is mounted. Calls onChange with the set of held
 * directions whenever it changes. Returns an unsubscribe function.
 */
export function subscribeDirections(onChange: (held: Set<Dir>) => void, onDpad?: (dir: Dir, pressed: boolean) => void): () => void {
  // The left stick picks petals; the d-pad is reported separately (arrow keys).
  const stick = new Set<Dir>();
  const handler = (_idx: number, action: number, pressed: boolean) => {
    const dir = ACTION_TO_DIR[action];
    if (!dir) return;
    if (action < 20) { onDpad?.(dir, !!pressed); return; }
    const had = stick.has(dir);
    if (pressed) stick.add(dir); else stick.delete(dir);
    if (had !== !!pressed) onChange(new Set(stick));
  };
  let reg: any = null;
  try {
    reg = (window as any).SteamClient.Input.RegisterForControllerInputMessages(handler);
  } catch (e) {
    console.error("[daisywheel] RegisterForControllerInputMessages failed", e);
  }
  return () => { try { reg?.unregister?.(); } catch { /* ignore */ } };
}

/** Raw action ids of buttons the wheel cares about (same enum as above). */
export const RAW = { A: 0, B: 1, X: 2, Y: 3, MENU: 8, LB: 30, RB: 31 } as const;

/**
 * Subscribe to raw button press/release messages. Used to stop key repeat
 * reliably when a held button is released. Returns an unsubscribe function.
 */
export function subscribeButtons(onButton: (action: number, pressed: boolean) => void): () => void {
  let reg: any = null;
  try {
    reg = (window as any).SteamClient.Input.RegisterForControllerInputMessages(
      (_idx: number, action: number, pressed: boolean) => { if (action < 4 || action === 8 || action === 30 || action === 31) onButton(action, !!pressed); },
    );
  } catch { /* ignore */ }
  return () => { try { reg?.unregister?.(); } catch { /* ignore */ } };
}

/**
 * Right stick (and right trackpad) direction, from Steam's analog controller
 * messages: GAMEPAD_ANALOG_SCROLL (47) and GAMEPAD_ANALOG_RIGHT_KEYBOARD_CURSOR
 * (49), which Steam sends while its keyboard is up. Reports a direction in
 * degrees (0 = up, clockwise), or null once the stick is let go (no movement
 * for a moment). Only listens; Steam's keyboard turns these messages on itself.
 */
export function subscribeRightStick(onDir: (deg: number | null) => void): () => void {
  let reg: any = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let last: number | null = null;
  // Steam's own 8-way chat wheel turns analog messages on while it's open (and off after).
  try { (window as any).SteamClient?.Input?.EnableControllerAnalogInputMessages?.(true); } catch { /* ignore */ }
  let logged = 0;
  const emit = (d: number | null) => { if (d !== last) { last = d; onDir(d); } };
  try {
    reg = (window as any).SteamClient.Input.RegisterForControllerAnalogInputMessages((...args: any[]) => {
      // Steam calls this either with (index, action, pressed, x, y) or with an array of messages.
      const msgs: any[] = Array.isArray(args[0]) ? args[0] : [{ action: args[1], x: args[3], y: args[4] }];
      for (const m of msgs) {
        const action = m.action ?? m.eAction ?? m.nA;
        const x = Number(m.x ?? m.nX ?? 0), y = Number(m.y ?? m.nY ?? 0);
        if (logged < 20) { logged++; analogLog?.(`analog message: ${JSON.stringify(args).slice(0, 200)}`); }
        if (action !== 47 && action !== 49) continue;
        if (Math.hypot(x, y) < 0.0001) { emit(null); continue; }
        const deg = ((Math.atan2(x, y) * 180) / Math.PI + 360) % 360; // y up = 0 degrees
        emit(Math.round(deg));
        clearTimeout(timer);
        timer = setTimeout(() => emit(null), 220);
      }
    });
  } catch (e) {
    console.debug("[daisywheel] analog messages unavailable", e);
  }
  return () => {
    clearTimeout(timer);
    try { reg?.unregister?.(); } catch { /* ignore */ }
    try { (window as any).SteamClient?.Input?.EnableControllerAnalogInputMessages?.(false); } catch { /* ignore */ }
  };
}

/** Wheel open or not, for the input probe's log lines. */
let wheelOpen = false;
export function setWheelOpen(open: boolean): void { wheelOpen = open; }

/** Pressed buttons and moved axes of every gamepad the browser can see (read-only Web API). */
function gamepadSnapshot(): string {
  try {
    const pads = (navigator as any).getGamepads?.();
    if (!pads) return "no getGamepads";
    const out: string[] = [];
    for (const p of Array.from(pads as ArrayLike<any>)) {
      if (!p) continue;
      const btns = Array.from(p.buttons as ArrayLike<any>).map((b: any, i: number) => (b?.pressed ? i : -1)).filter((i) => i >= 0);
      const axes = Array.from(p.axes as ArrayLike<number>).map((a) => Math.round(a * 100) / 100);
      out.push(`#${p.index} "${String(p.id).slice(0, 40)}" ${p.mapping || "-"} btns=[${btns}] axes=[${axes}]`);
    }
    return out.length ? out.join(" | ") : "no pads";
  } catch (e) { return `getGamepads error ${e}`; }
}

/**
 * Diagnostic: for a while after the plugin loads, log every controller message
 * with all its arguments plus what the browser's gamepad API sees, keyboard open
 * or not. Used to find a way to tell the d-pad from the left stick on the Deck
 * (Steam's UI reports both as LEFTSTICK actions 20-23). Only listens.
 */
export function startInputProbe(ms: number, maxLines: number): void {
  if (!isAvailable()) { analogLog?.("probe: no controller messages"); return; }
  let n = 0;
  const t0 = Date.now();
  let reg: any = null;
  const stop = () => { try { reg?.unregister?.(); } catch { /* ignore */ } reg = null; };
  try {
    reg = (window as any).SteamClient.Input.RegisterForControllerInputMessages((...args: any[]) => {
      if (n >= maxLines || Date.now() - t0 > ms) { stop(); return; }
      n++;
      let a = "";
      try { a = JSON.stringify(args); } catch { a = String(args); }
      analogLog?.(`probe ${wheelOpen ? "KB-OPEN" : "kb-closed"} args=${a.slice(0, 160)} gamepads: ${gamepadSnapshot()}`);
    });
    analogLog?.(`probe started (${Math.round(ms / 60000)} min): ${gamepadSnapshot()}`);
  } catch (e) { analogLog?.(`probe failed ${e}`); }
}

/** Where to note the first analog messages seen (helps find out how Steam reports the right stick). */
let analogLog: ((line: string) => void) | null = null;
export function setAnalogLog(fn: (line: string) => void): void { analogLog = fn; }
