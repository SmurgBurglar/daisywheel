/** Error reporting: keeps the last error for the panel and writes it to the plugin log. */
import { Component, ReactNode } from "react";

type Sink = (where: string, message: string) => Promise<unknown> | void;
let sink: Sink = () => {};
/** Where errors are written besides the console (Decky: the plugin log). */
export function setErrorSink(fn: Sink): void { sink = fn; }
export const lastErrors: string[] = [];

export function report(where: string, e: unknown): void {
  const msg = e instanceof Error ? `${e.message}\n${e.stack ?? ""}` : String(e);
  console.error(`[daisywheel] ${where}:`, e);
  lastErrors.push(`${where}: ${msg.split("\n")[0]}`);
  if (lastErrors.length > 5) lastErrors.shift();
  try { Promise.resolve(sink(where, msg)).catch(() => {}); } catch { /* ignore */ }
}

/** Catches render errors in its children; shows `fallback` instead. */
export class Boundary extends Component<{ where: string; fallback?: () => ReactNode; children?: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(e: unknown) {
    report(this.props.where, e);
  }
  render() {
    if (this.state.failed) return this.props.fallback ? this.props.fallback() : null;
    return this.props.children ?? null;
  }
}
