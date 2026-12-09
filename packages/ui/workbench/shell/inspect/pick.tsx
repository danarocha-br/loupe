// Pointing and picking (the inspect plan's slice 2): on a board, the pointer picks the innermost
// part under it (`parts.ts`) and outlines it, with its name on a chip on the board pointed at and
// the outline alone on the other; a click pins it, so its drawing stays. The view (`focus.tsx`)
// keeps what is pointed at and pinned, by the part's path, which is the same on both boards: they
// draw the same component.
//
// While the view is open, a board's component is looked at, not used: the board holds the
// pointer's events before they reach it (a click pins, it doesn't press), and leaves it the
// keyboard and the wheel. Tools Off gives it the pointer back (slice 4).
//
// Everything drawn here is page DOM, over the board's surface and outside its shadow root, so
// nothing the component draws, and nothing a first render records, changes.

import { type ReactNode, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Theme } from "../../../src/surface/index.js";
import { type Part, type PartPath, type PartsOverride, partsAlong, pathTo, readParts } from "./parts.js";

/** A part pointed at or pinned: on which board, and where in its parts. */
export type Picked = { theme: Theme; path: PartPath };

/** Whether two paths name the same part. */
export const samePath = (a: PartPath | undefined, b: PartPath | undefined): boolean => a !== undefined && b !== undefined && a.length === b.length && a.every((index, at) => index === b[at]);

/**
 * A board's parts, read when asked and kept until what the component draws changes (an element
 * added, removed or moved in its shadow root).
 */
export function useBoardParts(content: HTMLElement | null, override: PartsOverride | undefined): () => Part[] {
  const kept = useRef<Part[] | undefined>(undefined);
  useEffect(() => {
    kept.current = undefined;
    if (!content || typeof MutationObserver === "undefined") return;
    const observer = new MutationObserver(() => {
      kept.current = undefined;
    });
    observer.observe(content, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [content, override]);
  return useCallback(() => {
    if (!content) return [];
    kept.current ??= readParts(content, override);
    return kept.current;
  }, [content, override]);
}

/** The pointer's events a board holds back from its component while it is looked at. */
const HELD = [
  "pointerdown",
  "pointerup",
  "pointermove",
  "pointerover",
  "pointerout",
  "pointerenter",
  "pointerleave",
  "mousedown",
  "mouseup",
  "mousemove",
  "mouseover",
  "mouseout",
  "mouseenter",
  "mouseleave",
  "click",
  "dblclick",
  "auxclick",
  "contextmenu",
] as const;

/** The pointer's own: a click pins, a press never focuses nor presses. */
const DEFAULTS_HELD = new Set(["mousedown", "click", "dblclick", "auxclick", "contextmenu"]);

/**
 * Points and picks on a board: what is under the pointer, as it moves (`onPoint`), and what a
 * click lands on (`onPick`; none where it lands on no part). Listened for on the board's half,
 * in the capture phase, so the component never hears the pointer: its own listeners are inside
 * the surface's shadow root, under the half.
 */
export function usePointing(half: HTMLElement | null, content: HTMLElement | null, read: () => Part[], onPoint: (path: PartPath | undefined) => void, onPick: (path: PartPath | undefined) => void): void {
  const point = useRef(onPoint);
  const pick = useRef(onPick);
  useLayoutEffect(() => {
    point.current = onPoint;
    pick.current = onPick;
  });
  useEffect(() => {
    if (!half || !content) return;
    const at = (event: Event): PartPath | undefined => {
      const target = event.composedPath()[0];
      return target instanceof Element && content.contains(target) ? pathTo(read(), target) : undefined;
    };
    const hold = (event: Event) => {
      event.stopPropagation();
      if (DEFAULTS_HELD.has(event.type)) event.preventDefault();
      if (event.type === "pointerleave" && event.target === half) point.current(undefined);
      else if (event.type === "pointermove" || event.type === "pointerover") point.current(at(event));
      else if (event.type === "click") pick.current(at(event));
    };
    for (const type of HELD) half.addEventListener(type, hold, true);
    return () => {
      for (const type of HELD) half.removeEventListener(type, hold, true);
    };
  }, [half, content, read]);
}

/** A box over the half: where it draws, in px from the half's top left. */
type Box = { top: number; left: number; width: number; height: number };

/**
 * Where `element` is drawn over `half`, kept as the board scrolls or zooms, the component's
 * layout changes or the window resizes. Undefined while there is none to measure.
 */
function useBoxOver(element: Element | undefined, half: HTMLElement | null, scroller: HTMLElement | null, scale: number): Box | undefined {
  const [box, setBox] = useState<Box>();
  useLayoutEffect(() => {
    if (!element || !half) {
      setBox(undefined);
      return;
    }
    const measure = () => {
      const over = half.getBoundingClientRect();
      const at = element.getBoundingClientRect();
      const next = { top: at.top - over.top, left: at.left - over.left, width: at.width, height: at.height };
      setBox((now) => (now && now.top === next.top && now.left === next.left && now.width === next.width && now.height === next.height ? now : next));
    };
    measure();
    scroller?.addEventListener("scroll", measure, { passive: true });
    addEventListener("resize", measure);
    const observer = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(measure);
    observer?.observe(element);
    observer?.observe(half);
    if (scroller?.firstElementChild) observer?.observe(scroller.firstElementChild);
    return () => {
      scroller?.removeEventListener("scroll", measure);
      removeEventListener("resize", measure);
      observer?.disconnect();
    };
  }, [element, half, scroller, scale]);
  return box;
}

/** How a part is drawn: pointed at (a hairline), or pinned (a heavier line). */
export type OutlineLook = "pointed" | "pinned";

/**
 * A part's outline over its board, and, where `chip`, its name and kind on a chip above it (under
 * it where there is no room above). Hidden from assistive technology: the breadcrumb and the
 * status region say what is pinned.
 */
export function PartOutline({ part, look, chip, half, scroller, scale }: { part: Part; look: OutlineLook; chip: boolean; half: HTMLElement | null; scroller: HTMLElement | null; scale: number }) {
  const box = useBoxOver(part.element, half, scroller, scale);
  if (!box) return null;
  const below = box.top < CHIP_ROOM;
  return (
    <>
      <div className="wb-pick-outline" data-look={look} style={{ top: box.top, left: box.left, width: box.width, height: box.height }} />
      {chip && (
        <div className="wb-pick-chip" data-look={look} style={{ top: below ? box.top + box.height + 4 : box.top - CHIP_ROOM, left: Math.max(0, box.left) }}>
          <span className="wb-pick-name">{part.name}</span>
          <span className="wb-pick-kind">{part.kind}</span>
        </div>
      )}
    </>
  );
}

/** The room a chip takes above a part: its height and a gap. */
const CHIP_ROOM = 24;

/** The drawing layer over a board, page DOM over its surface. */
export function PickLayer({ children }: { children: ReactNode }) {
  return (
    <div className="wb-pick-layer" aria-hidden="true">
      {children}
    </div>
  );
}

/**
 * The pinned part and every part around it, outermost first, as buttons: one pins the part it
 * names, to climb out; the last, the pinned part, is current.
 */
export function Crumbs({ along, onPick }: { along: readonly string[]; onPick(depth: number): void }) {
  return (
    <nav className="wb-pick-crumbs" aria-label="Pinned part">
      <ol>
        {along.map((name, depth) => {
          const current = depth === along.length - 1;
          return (
            // Its depth is its key: two parts along it may share a name.
            <li key={depth}>
              <button type="button" className="wb-pick-crumb" aria-current={current ? "true" : undefined} onClick={current ? undefined : () => onPick(depth)}>
                {name}
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/** The names of the part at `path` and every part around it, outermost first. */
export const namesAlong = (parts: readonly Part[], path: PartPath): string[] => partsAlong(parts, path).map((part) => part.name);

/** What the status region says as a part is pinned: `Pinned FoldTrigger, Primitive`. */
export const pinnedWords = (part: Pick<Part, "name" | "kind">): string => `Pinned ${part.name}, ${part.kind}`;

/** What it says as the pin comes off: `Unpinned FoldTrigger`. */
export const unpinnedWords = (name: string): string => `Unpinned ${name}`;
