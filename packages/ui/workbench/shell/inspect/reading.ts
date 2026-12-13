// A pinned part read on its board (the inspect plan's slice 5b): its values traced to their tokens
// (`trace.ts`), its motion with them (`traceMotion`, T5), and its literals explained (`explain/`),
// as it is pinned and again as it changes.
// It costs a style recalculation, and a layout for a size, per token on each board: tens of
// milliseconds, on a pick or a change of the component only, never on a pointer's move. A part the
// pointer rests on is read for the tool's few properties alone (`pointed.ts`).

import { homeLine } from "./explain/home.js";
import { explain, sameWritten } from "./explain/index.js";
import { writtenIn } from "./parts.js";
import type { Reading } from "./rows.js";
import type { Location, Sources } from "./sources.js";
import { trace, traceMotion } from "./trace.js";

/**
 * A board's reading of its pinned part: its values; `unreadable` where they couldn't be read (a
 * page with no cascade to probe, jsdom; a throw); `absent` where the board's component drew no such
 * part (its own state drifted from the other's).
 */
export type Read = Reading | "unreadable" | "absent";

/**
 * Reads `element`, a part on a board: its trace, its motion's after it (the Part panel's Motion,
 * read with transitions on), and its literals explained against the workbench's `.css`. With
 * `properties`, those alone, and no motion.
 */
export function readPart(element: Element, sources: Sources | undefined, properties?: readonly string[]): Reading | "unreadable" {
  try {
    const drawn = trace(element, { properties });
    const motion = properties ? { values: [], tokens: {} } : traceMotion(element);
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

/** The transitions running under `root`, as one promise of their end; undefined where nothing moves. Asking for them starts them. */
export function transitionsIn(root: Element): Promise<unknown> | undefined {
  if (typeof CSSTransition === "undefined") return undefined;
  const moving = root.getAnimations({ subtree: true }).filter((animation) => animation instanceof CSSTransition && animation.playState === "running");
  return moving.length === 0 ? undefined : Promise.allSettled(moving.map((animation) => animation.finished));
}

/**
 * A reading with its literals by design found their homes (`explain/home.ts`): each literal an SVG
 * attribute or an element's own `style` writes, at the line of the component's `.tsx` that writes
 * it, read from the workbench's sources. Undefined where it has none to look for, so the caller
 * keeps what it has; the same reading where none is found.
 */
export function withHomes(reading: Reading, sources: Sources | undefined): Promise<Reading> | undefined {
  const asks = reading.explained.flatMap(({ property, written }) => {
    const file = written && writtenIn(written.element);
    const text = file ? sources?.code(file) : undefined;
    return written && file && text ? [{ property, written, file, text }] : [];
  });
  if (asks.length === 0) return undefined;
  return Promise.all(
    asks.map(({ property, written, file, text }) =>
      text.then(
        (code) => {
          const line = homeLine(code, written);
          return line === undefined ? [] : [[property, { file, line }] as const];
        },
        () => [],
      ),
    ),
  ).then((found) => {
    const homes: Record<string, Location> = Object.fromEntries(found.flat());
    return Object.keys(homes).length === 0 ? reading : { ...reading, homes };
  });
}

/**
 * A new reading with the homes `earlier`, a reading of the same pin, found for the literals it
 * still has written as they were: on the same element, the same way, with the same text. Said at
 * once, so a re-read doesn't drop a home while `withHomes` reads the file again; a literal written
 * anew waits for its own. The reading itself where none carries over.
 */
export function carryHomes(reading: Reading, earlier: Reading | undefined): Reading {
  const written = (from: Reading | undefined, property: string) => from?.explained.find((each) => each.property === property)?.written;
  const same = (property: string) => sameWritten(written(reading, property), written(earlier, property));
  const kept = Object.entries(earlier?.homes ?? {}).filter(([property]) => same(property));
  return kept.length === 0 ? reading : { ...reading, homes: Object.fromEntries(kept) };
}
