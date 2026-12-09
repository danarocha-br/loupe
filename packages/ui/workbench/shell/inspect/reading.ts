// A pinned part read on its board (the inspect plan's slice 5b): its values traced to their tokens
// (`trace.ts`) and its literals explained (`explain/`), as it is pinned and again as it changes.
// It costs a style recalculation, and a layout for a size, per token on each board: tens of
// milliseconds, on a pick or a change of the component only, never on a pointer's move.

import { explain } from "./explain/index.js";
import type { Reading } from "./rows.js";
import type { Sources } from "./sources.js";
import { trace, traceMotion } from "./trace.js";

/**
 * A board's reading of its pinned part: its values; `unreadable` where they couldn't be read (a
 * page with no cascade to probe, jsdom; a throw); `absent` where the board's component drew no such
 * part (its own state drifted from the other's).
 */
export type Read = Reading | "unreadable" | "absent";

/**
 * Reads `element`, a part on a board: its trace, its motion's after it (the Part panel's Motion,
 * read with transitions on), and its literals explained against the workbench's `.css`.
 */
export function readPart(element: Element, sources: Sources | undefined): Reading | "unreadable" {
  try {
    const drawn = trace(element);
    const motion = traceMotion(element);
    const traced = { values: [...drawn.values, ...motion.values], tokens: { ...drawn.tokens, ...motion.tokens }, animating: drawn.animating };
    let explained: Reading["explained"] = [];
    try {
      explained = explain(element, traced, { sources: sources?.css ?? [] });
    } catch {
      // The literals stay, each with its source unclear: the trace still stands.
    }
    return { trace: traced, explained };
  } catch {
    return "unreadable";
  }
}
