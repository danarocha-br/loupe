// The part pointed at, read for the tool on: the tokens its labels add, as a pinned part's do
// (`labels.tsx`). Read once the pointer has rested on it, not as it passes: each token perturbed
// costs a style recalculation, some ten to twenty milliseconds for a tool's few properties, where a
// pinned part's whole reading also explains every literal and reads its motion (`reading.ts`). Until
// then its labels show their values alone.

import { useEffect, useState } from "react";
import { CORNERS, cornerProperty } from "./radius.js";
import { readPart, transitionsIn, withHomes } from "./reading.js";
import type { Reading } from "./rows.js";
import type { Sources } from "./sources.js";
import { SPACING_PROPERTIES } from "./spacing.js";
import { TYPE_PROPERTIES } from "./text.js";
import type { Tool } from "./tools.js";

/** How long the pointer, or the keyboard's cursor, rests on a part before it is read, in ms. */
export const REST = 100;

/** The properties each tool's labels measure: all a part pointed at is read for. */
export const TOOL_PROPERTIES: Readonly<Record<Tool, readonly string[]>> = {
  bounds: ["width", "height"],
  spacing: SPACING_PROPERTIES,
  text: TYPE_PROPERTIES,
  radius: CORNERS.map(cornerProperty),
};

/**
 * The reading of `element`, the part pointed at on a board whose component is in `root`, for
 * `tool`: undefined until it is read, and where it can't be. Read again as `key` changes, what else
 * its values hang on (a tweak, the text size, the stylesheet).
 */
export function usePointedReading(element: Element | undefined, tool: Tool | undefined, root: Element | null, sources: Sources | undefined, key: readonly unknown[]): Reading | undefined {
  const [found, setFound] = useState<{ element: Element; tool: Tool; reading: Reading }>();
  useEffect(() => {
    if (!element || !tool || !root) return;
    let current = true;
    const read = () => {
      if (!current || !element.isConnected) return;
      // The trace turns transitions off as it reads, which would cut a running one short.
      const moving = transitionsIn(root);
      if (moving) {
        void moving.then(read);
        return;
      }
      const reading = readPart(element, sources, TOOL_PROPERTIES[tool]);
      if (typeof reading !== "object") return;
      const say = (said: Reading) => {
        if (current) setFound({ element, tool, reading: said });
      };
      say(reading);
      // Where a literal by design is written, found after; without it, the label says `literal`.
      void withHomes(reading, sources)?.then(say, () => {});
    };
    const timer = setTimeout(read, REST);
    return () => {
      current = false;
      clearTimeout(timer);
    };
    // `key` is spread: each of its values is a dependency of its own, and its length never changes.
  }, [element, tool, root, sources, ...key]);
  return found && found.element === element && found.tool === tool ? found.reading : undefined;
}
