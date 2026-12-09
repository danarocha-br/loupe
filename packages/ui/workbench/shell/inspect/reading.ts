// A pinned part read on its board (the inspect plan's slice 5b): its values traced to their tokens
// (`trace.ts`) and its literals explained (`explain/`), once, as it is pinned. It costs a style
// recalculation, and a layout for a size, per token on each board: tens of milliseconds, on a
// pick only, never on a pointer's move.

import { explain } from "./explain/index.js";
import type { Reading } from "./rows.js";
import type { Sources } from "./sources.js";
import { trace } from "./trace.js";

/** A board's reading of its pinned part, or why there is none: a page with no cascade to probe (jsdom), or a throw. */
export type Read = { element: Element; reading: Reading } | { element: Element; reading: undefined; error: string };

/** Reads `element`, a part on a board: its trace, and its literals explained against the workbench's `.css`. */
export function readPart(element: Element, sources: Sources | undefined): Read {
  try {
    const traced = trace(element);
    let explained: Reading["explained"] = [];
    try {
      explained = explain(element, traced, { sources: sources?.css ?? [] });
    } catch {
      // The literals stay, each with its source unclear: the trace still stands.
    }
    return { element, reading: { trace: traced, explained } };
  } catch (error) {
    return { element, reading: undefined, error: error instanceof Error ? error.message : String(error) };
  }
}
