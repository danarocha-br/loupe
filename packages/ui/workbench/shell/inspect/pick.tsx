// Pointing and picking (the inspect plan's slice 2): on a board, the pointer picks the innermost
// part under it (`parts.ts`) and outlines it, with its name on a chip on the board pointed at and
// the outline alone on the other; a click pins it, so its drawing stays. The view (`focus.tsx`)
// keeps what is pointed at and pinned, by the part's path, which is the same on both boards: they
// draw the same component.
//
// While a tool is on, a board's component is looked at, not used: the board holds the pointer's
// events before they reach it (a click pins, it doesn't press), and leaves it the keyboard and
// the wheel. With tools off (`tools.tsx`), the component is live: it takes the pointer again, so
// its own hover and press show, and the pointer points at nothing.
//
// Everything drawn here is page DOM, over the board's surface and outside its shadow root, so
// nothing the component draws, and nothing a first render records, changes.

import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Theme } from "../../../src/surface/index.js";
import { propsLine } from "../doc.js";
import { estimate, type Rect, type Size } from "./labels.js";
import { liveComponent, nameUnder, ownComponentName, type Part, type PartPath, type PartsCuration, partOf, pathTo, readParts } from "./parts.js";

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

/** Whether the part at `inner` is the part at `outer` or one inside it. */
export const isWithin = (inner: PartPath | undefined, outer: PartPath): boolean => inner !== undefined && outer.every((index, at) => inner[at] === index);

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
 *
 * While `live` (tools off), the component hears the pointer and the board holds nothing: the
 * pointer leaving the board alone is heard, so what it pointed at before stops being pointed at.
 */
export function usePointing(half: HTMLElement | null, content: HTMLElement | null, parts: Part[], onPoint: (path: PartPath | undefined) => void, onPin: (path: PartPath) => void, live = false): void {
  const latest = useRef({ parts, onPoint, onPin });
  useLayoutEffect(() => {
    latest.current = { parts, onPoint, onPin };
  });
  useEffect(() => {
    if (!half || !content) return;
    if (live) {
      const left = () => latest.current.onPoint(undefined);
      half.addEventListener("pointerleave", left);
      return () => half.removeEventListener("pointerleave", left);
    }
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
  }, [half, content, live]);
}

/** Where a part is drawn over its board's half, in px from the half's top left, and the half's own size: the room its labels have. */
type Over = { box: Rect; room: Size };

/**
 * Where `element` is drawn over `half`, and the half's size, kept as the board scrolls or zooms,
 * the component's layout changes, the window resizes or a transition ends: the view's own, as it
 * opens magnified a little, moves nothing a resize would hear. The component's layout is heard on
 * `sizer`, which takes its magnified size: centred, a part moves as the component grows round it,
 * though neither it nor the board changes size. Undefined while there is none to measure.
 */
function useBoxOver(element: Element | undefined, half: HTMLElement | null, scroller: HTMLElement | null, sizer: HTMLElement | null, scale: number): Over | undefined {
  const [over, setOver] = useState<Over>();
  useLayoutEffect(() => {
    // An element the component has just let go of is measured nowhere: its parts are read again.
    if (!element?.isConnected || !half) {
      setOver(undefined);
      return;
    }
    const measure = () => {
      const origin = half.getBoundingClientRect();
      const at = element.getBoundingClientRect();
      const next = { box: { top: at.top - origin.top, left: at.left - origin.left, width: at.width, height: at.height }, room: { width: half.clientWidth, height: half.clientHeight } };
      setOver((now) => (now && sameBox(now.box, next.box) && now.room.width === next.room.width && now.room.height === next.room.height ? now : next));
    };
    measure();
    scroller?.addEventListener("scroll", measure, { passive: true });
    addEventListener("resize", measure);
    document.addEventListener("transitionend", measure, true);
    document.addEventListener("transitioncancel", measure, true);
    const observer = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(measure);
    observer?.observe(element);
    observer?.observe(half);
    if (sizer) observer?.observe(sizer);
    return () => {
      scroller?.removeEventListener("scroll", measure);
      removeEventListener("resize", measure);
      document.removeEventListener("transitionend", measure, true);
      document.removeEventListener("transitioncancel", measure, true);
      observer?.disconnect();
    };
  }, [element, half, scroller, sizer, scale]);
  return over;
}

const sameBox = (a: Rect, b: Rect): boolean => a.top === b.top && a.left === b.left && a.width === b.width && a.height === b.height;

/** How a part is drawn: pointed at (a hairline), pinned (a heavier line), or also changed by the token being tweaked (a dashed hairline). */
export type OutlineLook = "pointed" | "pinned" | "also";

/** What a tool draws of a part, given its element and where it is: its box, the room over the board, and its chip, to keep clear of. */
export type Drawing = (at: { element: Element; box: Rect; room: Size; avoid: readonly Rect[] }) => ReactNode;

/**
 * The props a component's own part was given, as its JSX writes them (`look="primary" size="lg"`),
 * read from React as it is drawn now: empty for a child slot (`Row › meta`), a UI SDK part, and a
 * component given none.
 */
export function chipProps(part: Part): string {
  const name = ownComponentName(part);
  const rendered = name !== undefined ? liveComponent(part.element, name) : undefined;
  return rendered ? propsLine(rendered.props) : "";
}

/**
 * A part's outline over its board, and, where `chip`, its name and kind on a chip above it (under
 * it where there is no room above), with the props a component's own part was given, cut off past
 * the room the board has, and what the tool on draws of it (`drawing`), clear of the chip.
 * Hidden from assistive technology: the breadcrumb and the status region say what is pinned.
 */
export function PartOutline({ part, look, chip, drawing, half, scroller, sizer, scale }: { part: Part; look: OutlineLook; chip: boolean; drawing?: Drawing; half: HTMLElement | null; scroller: HTMLElement | null; sizer: HTMLElement | null; scale: number }) {
  const over = useBoxOver(part.element, half, scroller, sizer, scale);
  // The chip's width, once drawn, for the tool's labels to keep clear of; estimated till then.
  const [chipElement, setChipElement] = useState<HTMLElement | null>(null);
  const [chipWidth, setChipWidth] = useState<number>();
  useLayoutEffect(() => {
    const width = chipElement?.offsetWidth;
    if (width) setChipWidth(width);
  });
  if (!over) return null;
  const { box, room } = over;
  const below = box.top < CHIP_ROOM;
  const chipAt = { top: below ? box.top + box.height + 4 : box.top - CHIP_ROOM, left: Math.max(0, box.left) };
  const props = chip ? chipProps(part) : "";
  // As far as the board's right edge, less a gap, and never too narrow to name the part: past
  // it, the props are cut off first.
  const maxWidth = Math.max(CHIP_MIN_WIDTH, room.width - chipAt.left - 4);
  const chipRect = chip ? { ...chipAt, width: chipWidth ?? Math.min(maxWidth, estimate(`${part.name} ${part.kind}${props ? ` · ${props}` : ""}`).width), height: CHIP_HEIGHT } : undefined;
  // The tool's drawing first, so its guides pass under the outline and the chip.
  return (
    <>
      {drawing?.({ element: part.element, box, room, avoid: chipRect ? [chipRect] : [] })}
      <div className="wb-pick-outline" data-look={look} style={{ top: box.top, left: box.left, width: box.width, height: box.height }} />
      {chip && (
        <div ref={setChipElement} className="wb-pick-chip" data-look={look} style={{ ...chipAt, maxWidth }}>
          <span className="wb-pick-name">{part.name}</span>
          <span className="wb-pick-kind">{part.kind}</span>
          {props && (
            <>
              <span className="wb-pick-dot">·</span>
              <span className="wb-pick-props">{props}</span>
            </>
          )}
        </div>
      )}
    </>
  );
}

/** A chip's height, and the room it takes above a part: its height and a gap. */
const CHIP_HEIGHT = 20;
const CHIP_ROOM = CHIP_HEIGHT + 4;
/** The least a chip is given where the board leaves it little room: enough to start its name. */
const CHIP_MIN_WIDTH = 64;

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
          return (
            // Its depth is its key: two parts along it may share a name.
            <li key={depth}>
              <button type="button" className="wb-pick-crumb" aria-current={current ? "true" : undefined} onClick={current ? undefined : () => onPin(depth)}>
                {nameUnder(part, along[depth - 1])}
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/**
 * What the status region says as a part is pinned, once its values are read: how many the Part
 * panel lists, `Pinned FoldTrigger, 9 values in the Part panel`; its kind, `Pinned FoldTrigger,
 * Primitive`, where they couldn't be read.
 */
export function pinnedWords(part: Part, values?: number): string {
  if (values === undefined) return `Pinned ${part.name}, ${part.kind}`;
  return `Pinned ${part.name}, ${values === 0 ? "no values" : values === 1 ? "1 value" : `${values} values`} in the Part panel`;
}

/** What it says as the pin comes off: `Unpinned FoldTrigger`. */
export const unpinnedWords = (part: Part): string => `Unpinned ${part.name}`;
