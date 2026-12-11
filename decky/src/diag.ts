/**
 * diag.ts — describes what is drawn behind/around the wheel, to track down
 * boxes, borders and dimming that come from Steam rather than the wheel.
 */
import { findSP } from "@decky/ui";
import { currentGame } from "./currentGame";

function docs(): Document[] {
  const out = new Set<Document>([document]);
  try { const sp = findSP(); if (sp?.document) out.add(sp.document); } catch { /* ignore */ }
  try {
    (window as any).g_PopupManager?.m_mapPopups?.forEach?.((p: any) => { const d = p?.m_popup?.document; if (d) out.add(d); });
  } catch { /* ignore */ }
  return [...out];
}

function describe(el: Element): any {
  const w = el.ownerDocument.defaultView!;
  const cs = w.getComputedStyle(el);
  const r = el.getBoundingClientRect();
  const cls = typeof (el as any).className === "string" ? (el as any).className : "";
  return {
    el: `${el.tagName.toLowerCase()}${el.id ? "#" + el.id : ""}${cls ? "." + cls.trim().split(/\s+/).slice(0, 4).join(".") : ""}`,
    rect: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)],
    bg: cs.backgroundColor + (cs.backgroundImage !== "none" ? " " + cs.backgroundImage.slice(0, 80) : ""),
    border: cs.borderTopWidth !== "0px" ? `${cs.borderTopWidth} ${cs.borderTopStyle} ${cs.borderTopColor}` : "",
    shadow: cs.boxShadow !== "none" ? cs.boxShadow.slice(0, 80) : "",
    outline: cs.outlineStyle !== "none" ? `${cs.outlineWidth} ${cs.outlineStyle} ${cs.outlineColor}` : "",
    backdrop: (cs as any).backdropFilter && (cs as any).backdropFilter !== "none" ? (cs as any).backdropFilter : "",
    filter: cs.filter !== "none" ? cs.filter : "",
    opacity: cs.opacity !== "1" ? cs.opacity : "",
  };
}

/** Snapshot of every document showing the wheel: ancestors of its anchor and the layers under it. */
export function wheelDiag(): any {
  const result: any[] = [];
  for (const d of docs()) {
    const wheel = d.getElementById("daisywheel-flower");
    if (!wheel) continue;
    const w = d.defaultView!;
    const entry: any = {
      title: d.title,
      window: [w.innerWidth, w.innerHeight], outer: [w.outerWidth, w.outerHeight], screen: [w.screenX, w.screenY],
      dpr: w.devicePixelRatio,
    };
    const anchor = d.querySelector("[data-daisywheel-anchor]");
    entry.ancestors = [];
    for (let el: Element | null = anchor; el && entry.ancestors.length < 25; el = el.parentElement) entry.ancestors.push(describe(el));
    const r = wheel.getBoundingClientRect();
    const pts: [string, number, number][] = [
      ["centre", r.left + r.width / 2, r.top + r.height / 2],
      ["outside-left", r.left - 30, r.top + r.height / 2],
      ["outside-top", r.left + r.width / 2, r.top - 60],
      ["corner", r.left + 4, r.top + 4],
      ["window-top-right", w.innerWidth - 12, 12],
      ["window-left-edge", 3, w.innerHeight / 2],
    ];
    entry.layers = {};
    for (const [name, x, y] of pts) {
      try { entry.layers[name] = d.elementsFromPoint(x, y).slice(0, 14).map(describe); } catch (e) { entry.layers[name] = String(e); }
    }
    // Anything else visible in this window that isn't the wheel (boxes, borders, close buttons).
    entry.visible = [];
    const root = d.getElementById("daisywheel-js");
    for (const el of Array.from(d.body.querySelectorAll("*"))) {
      if (entry.visible.length >= 40) break;
      if (root?.contains(el)) continue;
      const rr = el.getBoundingClientRect();
      if (rr.width < 1 || rr.height < 1) continue;
      const x = describe(el);
      const txt = el.children.length === 0 ? (el.textContent || "").trim().slice(0, 20) : "";
      const isSvg = el.tagName.toLowerCase() === "svg";
      if ((x.bg !== "rgba(0, 0, 0, 0)") || x.border || x.shadow || x.outline || x.backdrop || txt || isSvg) entry.visible.push({ ...x, txt, svg: isSvg });
    }
    result.push(entry);
  }
  if (!result.length) return "wheel not open";
  return { game: currentGame(), windows: result };
}

let sink: ((json: string) => void) | null = null;
let sent = 0;
export function setDiagSink(fn: (json: string) => void): void { sink = fn; }
/** Called when the wheel opens: records one snapshot (a few per session at most). */
export function diagSoon(): void {
  if (!sink || sent >= 3) return;
  sent++;
  setTimeout(() => { try { sink?.(JSON.stringify(wheelDiag())); } catch { /* ignore */ } }, 1500);
}
