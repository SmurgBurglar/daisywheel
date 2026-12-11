/**
 * steamHooks.ts — swaps the drawing of Steam's on-screen keyboard for the daisywheel.
 *
 * How Steam's keyboard works (from the Deck's sp.js / virtualkeyboard.js):
 *   - Each Steam window has a VirtualKeyboardManager that decides WHEN the
 *     keyboard is shown, which text field it types into, switches the
 *     controller to the keyboard action set, and sends text to the focused
 *     app (HandleVirtualKeyDown -> SteamClient.Input.ControllerKeyboardSendText).
 *   - A React class component (module "VirtualKeyboard" in virtualkeyboard.js)
 *     only DRAWS the keys and turns controller buttons into key presses.
 *
 * We leave the manager alone (so Steam + X, focus, games, dismissing etc. all
 * keep working) and replace only that component's render() with the wheel.
 * Turning the plugin off restores the original render().
 *
 * Finding the component: it isn't exported directly, so we catch it the first
 * time Steam creates an element of it (by wrapping Steam's jsx() function),
 * with a fallback that finds a mounted keyboard through React's fiber tree.
 */
import { createElement } from "react";
import { findSP } from "@decky/ui";
import { WheelSurface } from "./wheel/Wheel";
import { Boundary } from "./errors";

type AnyClass = { prototype: any; name?: string };

let keyboardClass: AnyClass | null = null;
let origRender: ((...a: any[]) => any) | null = null;
let origDidMount: ((...a: any[]) => any) | null = null;
let origDidUpdate: ((...a: any[]) => any) | null = null;
let enabled = true;
const liveInstances = new Set<any>();
const cleanups: (() => void)[] = [];
const listeners = new Set<() => void>();

export const hookStatus = {
  found: false,
  foundBy: "",
  jsxModulesPatched: 0,
  error: "",
};

function notify() {
  listeners.forEach((l) => { try { l(); } catch { /* ignore */ } });
}
export function onHookStatus(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

function isKeyboardClass(t: any): boolean {
  const p = t?.prototype;
  return !!p && typeof p.render === "function"
    && typeof p.OnGamepadButtonDown === "function"
    && typeof p.StartControllerInputWatchdogTimer === "function";
}

function refreshInstances() {
  liveInstances.forEach((inst) => { try { inst.forceUpdate(); } catch { /* ignore */ } });
}

function patchKeyboardClass(cls: AnyClass, how: string) {
  if (keyboardClass) return;
  keyboardClass = cls;
  const proto = cls.prototype;
  origRender = proto.render;
  origDidMount = proto.componentDidMount;
  origDidUpdate = proto.componentDidUpdate;
  const origWillUnmount = proto.componentWillUnmount;

  proto.render = function (this: any) {
    liveInstances.add(this);
    // X in the centre circle switches this keyboard to Steam's own until it closes.
    if (!enabled || this.__daisyNative) return origRender!.call(this);
    const inst = this;
    // If the wheel ever fails to draw, show Steam's own keyboard instead of nothing.
    return createElement(
      Boundary,
      { where: "wheel", fallback: () => origRender!.call(this) },
      createElement(WheelSurface, {
        manager: this.props.VirtualKeyboardManager,
        windowInstance: this.props.windowInstance,
        onUseNative: () => {
          inst.__daisyNative = true;
          // Steam's keyboard sets itself up when it mounts; it was mounted as the
          // wheel, so run its clean-up and set-up again now that it really renders.
          inst.forceUpdate(() => {
            try { origWillUnmount?.call(inst); } catch { /* ignore */ }
            try { origDidMount?.call(inst); } catch (e) { console.debug("[daisywheel] native didMount:", e); }
          });
        },
      }),
    );
  };
  // The original lifecycle methods expect the original DOM (refs). They also
  // switch the controller to Steam's keyboard action set, which we want, so
  // keep running them but don't let a missing ref break the keyboard.
  proto.componentDidMount = function (this: any, ...a: any[]) {
    liveInstances.add(this);
    try { return origDidMount?.apply(this, a); } catch (e) { if (enabled) console.debug("[daisywheel] didMount (ignored):", e); else throw e; }
  };
  proto.componentDidUpdate = function (this: any, ...a: any[]) {
    try { return origDidUpdate?.apply(this, a); } catch (e) { if (enabled) console.debug("[daisywheel] didUpdate (ignored):", e); else throw e; }
  };
  proto.componentWillUnmount = function (this: any, ...a: any[]) {
    liveInstances.delete(this);
    try { return origWillUnmount?.apply(this, a); } catch (e) { console.debug("[daisywheel] willUnmount (ignored):", e); }
  };
  cleanups.push(() => {
    proto.render = origRender;
    proto.componentDidMount = origDidMount;
    proto.componentDidUpdate = origDidUpdate;
    proto.componentWillUnmount = origWillUnmount;
    refreshInstances();
    keyboardClass = null;
  });
  hookStatus.found = true;
  hookStatus.foundBy = how;
  console.log("[daisywheel] keyboard component patched via", how);
  refreshInstances();
  notify();
}

// --- method 1: wrap Steam's jsx() until the keyboard class goes through it
function getWebpackRequire(): any {
  let req: any;
  const chunks = (window as any).webpackChunksteamui;
  if (!chunks) return null;
  chunks.push([[Symbol("daisywheel")], {}, (r: any) => { req = r; }]);
  return req;
}

function patchJsxRuntimes() {
  const req = getWebpackRequire();
  const targets = new Set<any>();
  const sp = (window as any).SP_JSX;
  if (sp && typeof sp.jsx === "function") targets.add(sp);
  const isRuntime = (ex: any) => ex && typeof ex.jsx === "function" && typeof ex.jsxs === "function" && ex.Fragment;
  if (req?.c) {
    // Already-loaded modules only: never run a module Steam hasn't loaded itself.
    for (const id of Object.keys(req.c)) {
      try { const ex = req.c[id]?.exports; if (isRuntime(ex)) targets.add(ex); } catch { /* ignore */ }
    }
  } else if (req?.m) {
    // No module cache on this Steam build (Windows): load only the module that
    // DEFINES the jsx runtime (it assigns .jsxs = ...), not the thousands that use it.
    for (const id of Object.keys(req.m)) {
      let source = "";
      try { source = Function.prototype.toString.call(req.m[id]); } catch { continue; }
      if (source.length > 20000 || !/\.jsxs\s*=/.test(source) || !/Fragment/.test(source)) continue;
      try { const ex = req(id); if (isRuntime(ex)) targets.add(ex); } catch { /* ignore */ }
    }
  }
  for (const mod of targets) {
    for (const fnName of ["jsx", "jsxs"]) {
      const orig = mod[fnName];
      if (typeof orig !== "function" || orig.__daisyWrapped) continue;
      const wrapped = function (this: any, type: any, ...rest: any[]) {
        if (!keyboardClass && typeof type === "function" && isKeyboardClass(type)) {
          try { patchKeyboardClass(type, "jsx"); } catch (e) { hookStatus.error = String(e); }
        }
        return orig.call(this, type, ...rest);
      };
      (wrapped as any).__daisyWrapped = true;
      try {
        mod[fnName] = wrapped;
        hookStatus.jsxModulesPatched++;
        cleanups.push(() => { try { if (mod[fnName] === wrapped) mod[fnName] = orig; } catch { /* ignore */ } });
      } catch { /* read-only export; skip */ }
    }
  }
}

// --- method 2: find an already-mounted keyboard through React's fiber tree.
// After a reboot Steam may mount its keyboard before the plugin loads and then
// only hide/show it, so method 1 never sees it being created. The element with
// id "virtual keyboard" is a wrapper ABOVE the keyboard component, so search
// down from it (and, failing that, the whole React tree of the document).
function fiberOf(el: any): any {
  if (!el) return null;
  const key = Object.keys(el).find((k) => k.startsWith("__reactFiber") || k.startsWith("__reactContainer"));
  return key ? el[key] : null;
}

function searchFiber(root: any, limit: number): any {
  const stack = [root];
  let n = 0;
  while (stack.length && n++ < limit) {
    const f = stack.pop();
    if (!f) continue;
    if (typeof f.type === "function" && isKeyboardClass(f.type)) return f;
    if (f.sibling) stack.push(f.sibling);
    if (f.child) stack.push(f.child);
  }
  return null;
}

function findInDocument(doc: Document): boolean {
  // Cheap: only look when Steam's keyboard wrapper is actually on the page.
  const kb = doc.getElementById("virtual keyboard");
  if (!kb) return false;
  const hit = searchFiber(fiberOf(kb), 3000);
  if (!hit) return false;
  if (hit.stateNode) liveInstances.add(hit.stateNode);
  patchKeyboardClass(hit.type, "fiber");
  return true;
}

function startFiberFallback() {
  const scan = () => {
    if (keyboardClass) return;
    const docs = new Set<Document>([document]);
    try { const sp = findSP(); if (sp?.document) docs.add(sp.document); } catch { /* ignore */ }
    try {
      const popups = (window as any).g_PopupManager?.m_mapPopups;
      popups?.forEach?.((p: any) => { const d = p?.m_popup?.document; if (d) docs.add(d); });
    } catch { /* ignore */ }
    for (const d of docs) { try { if (findInDocument(d)) return; } catch (e) { hookStatus.error = "fiber: " + String(e); } }
  };
  const id = setInterval(scan, 500);
  cleanups.push(() => clearInterval(id));
  scan();
}

export function installHooks(): void {
  try { patchJsxRuntimes(); } catch (e) { hookStatus.error = "jsx: " + String(e); }
  startFiberFallback();
  notify();
}

export function uninstallHooks(): void {
  while (cleanups.length) { try { cleanups.pop()!(); } catch { /* ignore */ } }
  hookStatus.found = false;
  notify();
}

export function setWheelEnabled(on: boolean): void {
  enabled = on;
  refreshInstances();
  notify();
}

export function isWheelEnabled(): boolean {
  return enabled;
}
