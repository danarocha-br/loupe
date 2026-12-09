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

import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Theme } from "../../../src/surface/index.js";
import { type Part, type PartPath, type PartsCuration, partOf, pathTo, readParts } from "./parts.js";

/** A part on a board: which board, and where in its parts. */
export type Target = { theme: Theme; path: PartPath };

/**
 * The pinned part: its board, its path, and the parts along it to it, outermost first, itself
 * last. `pin` counts the pins: each board marks the element its path named when this pin began,
 * and follows that element, since its component's state can drift from the other board's.
 */
export type Pinned = Target & { along: Part[]; pin: number };

/**
 * The pinned part as `parts` now have it: the same object if nothing moved, its new path and parts
 * along it if its element moved, none once its element is gone. Parts not yet read keep it.
 */
export function followed(parts: readonly Part[], pinned: Pinned): Pinned | undefined {
  const element = pinned.along.at(-1)?.element;
  if (!element?.isConnected) return undefined;
  if (parts.length === 0) return pinned;
  const now = partOf(parts, element);
  if (!now) return undefined;
  const same = samePath(now.path, pinned.path) && now.along.every((part, depth) => part.element === pinned.along[depth]?.element && part.name === pinned.along[depth]?.name);
  return same ? pinned : { ...pinned, path: now.path, along: now.along };
}

/** Whether focus is on the breadcrumb, which goes when the pin does. */
export const inCrumbs = (element: Element | null): boolean => element?.closest(".wb-pick-crumbs") != null;

/** Whether two paths name the same part. */
export const samePath = (a: PartPath | undefined, b: PartPath | undefined): boolean => a !== undefined && b !== undefined && a.length === b.length && a.every((index, at) => index === b[at]);

/**
 * A board's parts, read as it draws and again whenever what its surface draws changes (an
 * element added, removed or moved anywhere in its shadow root, a popup's included).
 */
export function useBoardParts(content: HTMLElement | null, curation: PartsCuration | undefined): Part[] {
  const [parts, setParts] = useState<Part[]>([]);
  useLayoutEffect(() => {
    if (!content) {
      setParts([]);
      return;
    }
    const read = () => setParts(readParts(content, curation));
    read();
    if (typeof MutationObserver === "undefined") return;
    const observer = new MutationObserver(read);
    observer.observe(content.getRootNode(), { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [content, curation]);
  return parts;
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
  "touchstart",
  "touchmove",
  "touchend",
  "touchcancel",
] as const;

/** The pointer's own: a click pins, a press never focuses nor presses. A touch keeps its own, so the board still scrolls under a finger. */
const DEFAULTS_HELD = new Set(["mousedown", "click", "dblclick", "auxclick", "contextmenu"]);

/**
 * Points and pins on a board: what is under the pointer, as it moves (`onPoint`), and what a
 * click on a part pins (`onPin`); a click on no part does nothing. Listened for on the board's half,
 * in the capture phase, so the component never hears the pointer: its own listeners are inside
 * the surface's shadow root, under the half. A click the keyboard makes (Enter or Space on a
 * focused button, `detail` 0) is the component's: the keyboard is still its own.
 */
export function usePointing(half: HTMLElement | null, content: HTMLElement | null, parts: Part[], onPoint: (path: PartPath | undefined) => void, onPin: (path: PartPath) => void): void {
  const latest = useRef({ parts, onPoint, onPin });
  useLayoutEffect(() => {
    latest.current = { parts, onPoint, onPin };
  });
  useEffect(() => {
    if (!half || !content) return;
    const at = (event: Event): PartPath | undefined => {
      const target = event.composedPath()[0];
      // Anywhere in the board's surface: a popup a portal draws outside the content is a part too.
      return target instanceof Element && content.getRootNode().contains(target) ? pathTo(latest.current.parts, target) : undefined;
    };
    const hold = (event: Event) => {
      if (event.type === "click" && (event as MouseEvent).detail === 0) return;
      event.stopPropagation();
      if (DEFAULTS_HELD.has(event.type)) event.preventDefault();
      if (event.type === "pointerleave" && event.target === half) latest.current.onPoint(undefined);
      else if (event.type === "pointermove" || event.type === "pointerover") latest.current.onPoint(at(event));
      else if (event.type === "click") {
        const path = at(event);
        if (path) latest.current.onPin(path);
      }
    };
    for (const type of HELD) half.addEventListener(type, hold, true);
    return () => {
      for (const type of HELD) half.removeEventListener(type, hold, true);
    };
  }, [half, content]);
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
    // An element the component has just let go of is measured nowhere: its parts are read again.
    if (!element?.isConnected || !half) {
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
export function OutlineLayer({ children }: { children: ReactNode }) {
  return (
    <div className="wb-pick-layer" aria-hidden="true">
      {children}
    </div>
  );
}

/**
 * The pinned part and every part around it, outermost first, as buttons: one pins the part it
 * names, to climb out; the last, the pinned part, is current. A part attribute's part reads as
 * its own (`glyph`) after its owner's crumb (`Row`), not `Row › Row › glyph`.
 */
export function Crumbs({ along, onPin }: { along: readonly Part[]; onPin(depth: number): void }) {
  return (
    <nav className="wb-pick-crumbs" aria-label="Pinned part">
      <ol>
        {along.map((part, depth) => {
          const current = depth === along.length - 1;
          const owner = depth > 0 ? `${along[depth - 1]?.name} › ` : undefined;
          return (
            // Its depth is its key: two parts along it may share a name.
            <li key={depth}>
              <button type="button" className="wb-pick-crumb" aria-current={current ? "true" : undefined} onClick={current ? undefined : () => onPin(depth)}>
                {owner && part.name.startsWith(owner) ? part.name.slice(owner.length) : part.name}
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/** What the status region says as a part is pinned: `Pinned FoldTrigger, Primitive`. */
export const pinnedWords = (part: Part): string => `Pinned ${part.name}, ${part.kind}`;

/** What it says as the pin comes off: `Unpinned FoldTrigger`. */
export const unpinnedWords = (part: Part): string => `Unpinned ${part.name}`;
