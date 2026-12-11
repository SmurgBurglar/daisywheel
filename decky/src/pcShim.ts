/**
 * pcShim.ts — on Windows there is no Decky Loader, so provide the globals the
 * shared code expects (Decky normally sets these up):
 *   SP_REACT, SP_REACTDOM, SP_JSX  -> Steam's own React modules
 *   DFL.Focusable, DFL.findSP      -> Steam's Focusable component + Big Picture window
 * All are found in Steam's webpack module cache, the same way Decky finds them.
 * Must be imported first by pc.tsx.
 */
const w = window as any;

// Steam's webpack runtime doesn't expose its module cache (require.c) on every
// build, so do what Decky does: look through the module *factories*
// (require.m), and only require the few whose source looks like what we need.
let diag = "";
function webpackExports(want: RegExp): any[] {
  let req: any;
  w.webpackChunksteamui.push([[Symbol("daisywheel-pc")], {}, (r: any) => { req = r; }]);
  diag = `webpackRequire=${!!req} factories=${req?.m ? Object.keys(req.m).length : 0} cache=${req?.c ? Object.keys(req.c).length : 0}`;
  if (!req?.m) return [];
  const out: any[] = [];
  for (const id of Object.keys(req.m)) {
    let source = "";
    try { source = Function.prototype.toString.call(req.m[id]); } catch { continue; }
    if (!want.test(source)) continue;
    try {
      const ex = req(id);
      if (ex && (typeof ex === "object" || typeof ex === "function")) out.push(ex);
    } catch { /* ignore modules that fail to load */ }
  }
  return out;
}

const focusableRe = /const\{"?flow-children"?:[a-zA-Z_$]{1,2},"?onActivate"?:[a-zA-Z_$]{1,2},"?onCancel"?:[a-zA-Z_$]{1,2},"?focusClassName"?:[a-zA-Z_$]{1,2},"?focusWithinClassName"?:[a-zA-Z_$]{1,2}/;

function src(f: any): string {
  try { return Function.prototype.toString.call(f); } catch { return ""; }
}

if (!w.SP_REACT || !w.SP_REACTDOM || !w.SP_JSX || !w.DFL) {
  let react: any, reactDom: any, jsx: any, focusable: any;
  const want = /createPortal|useState|\bjsxs\b|focusWithinClassName|__SECRET_INTERNALS|__CLIENT_INTERNALS/;
  for (const ex of webpackExports(want)) {
    if (!react && typeof ex.createElement === "function" && typeof ex.useState === "function" && ex.Component) react = ex;
    if (!reactDom && typeof ex.createPortal === "function" && (typeof ex.flushSync === "function" || typeof ex.render === "function")) reactDom = ex;
    if (!jsx && typeof ex.jsx === "function" && typeof ex.jsxs === "function" && ex.Fragment) jsx = ex;
    if (!focusable && typeof ex === "object") {
      let keys: string[] = [];
      try { keys = Object.keys(ex); } catch { /* ignore */ }
      for (const k of keys) {
        let v: any;
        try { v = ex[k]; } catch { continue; }
        if ((typeof v === "function" && focusableRe.test(src(v))) || (v?.render && focusableRe.test(src(v.render)))) { focusable = v; break; }
      }
    }
    if (react && reactDom && jsx && focusable) break;
  }
  if (!react || !reactDom || !jsx || !focusable) {
    throw new Error(`[daisywheel] Steam internals not found: react=${!!react} react-dom=${!!reactDom} jsx=${!!jsx} Focusable=${!!focusable} (${diag}, title=${document.title})`);
  }
  w.SP_REACT ??= react;
  w.SP_REACTDOM ??= reactDom;
  w.SP_JSX ??= jsx;
  const findSP = (): Window | undefined => {
    if (document.title === "SP") return window;
    const nav = w.GamepadNavTree?.m_context?.m_controller || w.FocusNavController;
    const ctx = nav?.m_ActiveContext || nav?.m_LastActiveContext;
    const trees: any[] = ctx?.m_rgGamepadNavigationTrees ?? [];
    return trees.find((x) => x.m_ID === "GamepadUI_Full_Root" || x.m_ID === "root_1_" || x.m_ID === "GamepadUI_VR_Full_Root")
      ?.Root?.Element?.ownerDocument?.defaultView;
  };
  w.DFL ??= { Focusable: focusable, findSP };
}
