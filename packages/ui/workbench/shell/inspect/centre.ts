// The pinned part, centred on its board: the board is given the scroll room to bring any part to
// its middle, and scrolled to it, so the wheel and Page Up and Page Down still move from there.
//
// The board is put in its new place at once, and what is drawn then glides there from where it
// was: the surface, and over it the fade (`fade.tsx`) and the outlines, by one offset that runs to
// nothing, the same for each, so nothing drawn over a part leaves it on the way. What measures a
// part measures it against the fade, which glides with it (`overOf`), so a measure taken midway is
// right. Pinning opens the Part panel, which moves the boards: each half glides from where it
// was too, and the panel comes in with them (`slideIn`). One the panel narrows keeps its old width
// on the way, under its neighbour, its far edge drawn in with it (`--held`, what it has over its
// own place): cut to its new width at once, it would cut off what it draws before the panel is there.
//
// A pin changed midway starts from where things are drawn. Nothing glides under reduced motion,
// nor while a popup is open on the board: it is drawn in the browser's top layer, over the page, where no
// offset of the board's carries it.

import { useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { REDUCED_MOTION } from "../media.js";

/** A move in the plane, in px. */
type Offset = { x: number; y: number };

/** How long a glide to a part runs, in ms, and how long the way back from one, which asks for less attention. */
export const GLIDE = 420;
export const GLIDE_BACK = 280;
/** Off quickly and to rest slowly, with no overshoot. */
export const GLIDE_EASING = "cubic-bezier(0.2, 0, 0, 1)";

/** What is drawn over a board and glides with it: the fade, always there, and the outlines' layer. */
const OVER = "[data-wb-over]";

/** What a half holds over its own place, in px, on its style: what is drawn over it keeps to its place by it. */
const HELD = "--held";
export const heldBy = (half: HTMLElement): number => parseFloat(half.style.getPropertyValue(HELD)) || 0;

/** The board's edge, drawn by itself while the board glides to another width. */
const FRAME = "[data-wb-frame]";

/** What a part on the board of `half` is measured against: the fade, which glides with the part, else the half. */
export const overOf = (half: HTMLElement): Element => half.querySelector(OVER) ?? half;

/** Whether things may move here: not under reduced motion, nor where nothing animates (jsdom). */
export const mayGlide = (): boolean => typeof Element.prototype.animate === "function" && !(typeof matchMedia === "function" && matchMedia(REDUCED_MOTION).matches);

/** How far through `animation` is, eased: 1 once it is over, or where there is none. */
export const progressOf = (animation: Animation | undefined): number => (animation?.playState === "running" ? (animation.effect?.getComputedTiming().progress ?? 1) : 1);

/**
 * Runs `element` from `keyframe` to where it stands. Its clock is the browser's to start, at the
 * first frame that draws it, the same for every one begun in one change: the part just pinned is
 * read before that frame, and a clock started here would have run through the glide's quickest part
 * unseen. `start` is the clock of one already running, for what joins it.
 */
export function glideFrom(element: Element, keyframe: Keyframe, duration: number, start: CSSNumberish | null = null): Animation {
  const animation = element.animate([{ ...keyframe, offset: 0 }], { duration, easing: GLIDE_EASING });
  if (start !== null) animation.startTime = start;
  return animation;
}

const translated = ({ x, y }: Offset): Keyframe => ({ translate: `${x}px ${y}px` });
const isFar = ({ x, y }: Offset): boolean => Math.abs(x) >= 0.5 || Math.abs(y) >= 0.5;

/** The Part panel, coming in from past the boards' far edge as they make room for it, their gap kept; under them, on a narrow window, from below. */
export function slideIn(panel: HTMLElement): void {
  // Where the boards don't glide, nor does it.
  if (!mayGlide() || (panel.parentElement && hasPopupOpen(panel.parentElement))) return;
  const beside = panel.previousElementSibling?.getBoundingClientRect();
  const { top, left, width } = panel.getBoundingClientRect();
  glideFrom(panel, translated(beside && beside.top === top ? { x: width + left - beside.right, y: 0 } : { x: 0, y: 24 }), GLIDE);
}

/** Whether `element` is in a popup in the top layer, which is placed by its trigger and not by the board. */
function inPopup(element: Element): boolean {
  try {
    return element.closest(":popover-open") !== null;
  } catch {
    return false;
  }
}

/**
 * Whether `element` is drawn at all: a closed popup, say, is a part with no box, so there is
 * nothing to bring to the middle, to light or to outline.
 */
export const isDrawn = (element: Element): boolean => element.checkVisibility?.() ?? true;

/** Whether a popup is open in the surface of any board in `view`. */
export const hasPopupOpen = (view: Element): boolean => [...view.querySelectorAll("[data-loupe-surface]")].some(({ shadowRoot }) => shadowRoot !== null && popupIn(shadowRoot));

/** Whether a popup is open in a board's surface, `root`. */
function popupIn(root: ParentNode): boolean {
  try {
    return root.querySelector(":popover-open") !== null;
  } catch {
    return false;
  }
}

/** One side of `part` brought to `view`: their middles together, or, for a part larger than the view's `room`, its start at the room's. */
function shift(part: { at: number; size: number }, view: { at: number; size: number }, pad: number): number {
  return part.size > view.size - 2 * pad ? part.at - (view.at + pad) : part.at + part.size / 2 - (view.at + view.size / 2);
}

/** Where a board's half and the component in it are, and how wide the half is. */
type Lie = { half: Offset; content: Offset; width: number };

/** The board `useCentred` places: its half, what scrolls in it, and, inside, the ground and the sizer the component is in. */
export type Centring = { half: HTMLElement | null; scroller: HTMLElement | null; ground: HTMLElement | null; sizer: HTMLElement | null };

/**
 * Keeps `part`, the pinned part on a board, in the middle of it: as it is pinned, as the board or
 * the part changes size, and at a new magnification, until the board is scrolled off it. With
 * none, or one that isn't drawn (a closed popup), the board lies as it does on its own; a new
 * magnification keeps the component's middle in the middle, and a part let go of goes back to
 * where the board had it.
 *
 * Opened, a component too big for the board starts at its top left, as it reads.
 *
 * `waiting` while the pin's part isn't known on this board yet, and `open` while any part is pinned.
 * It returns a count that grows each time it moves the board, for what is drawn over it to measure again.
 */
export function useCentred({ half, scroller, ground, sizer }: Centring, { part, open, waiting, scale, width, height }: { part: Element | undefined; open: boolean; waiting: boolean; scale: number; width: number; height: number }): number {
  const [placed, setPlaced] = useState(0);
  const now = useRef<{
    part?: Element;
    open: boolean;
    scale?: number;
    size?: string;
    /** Where the board was last scrolled to for its part: still there, it follows the part. */
    at?: Offset;
    /** Where the board was scrolled to as it left its own place for a part, and at what magnification: where it goes back to. */
    home?: Offset & { scale?: number };
    /** Where the half and the component lie in the view, and how wide the half is there, any glide aside. */
    rest?: Lie;
    glide?: { half: Offset; content: Offset; narrowed: number; duration: number; running: Map<Element, Animation>; edges?: Animation[] };
  }>({ open: false });

  /** What is left of the glide: how far the half, and the component in it, are drawn from where they lie, and how much wider the half is. */
  const left = (): Lie => {
    const { glide } = now.current;
    const rest = glide ? 1 - Math.min(1, progressOf(glide.running.values().next().value)) : 0;
    const of = (offset: Offset | undefined) => ({ x: (offset?.x ?? 0) * rest, y: (offset?.y ?? 0) * rest });
    return { half: of(glide?.half), content: of(glide?.content), width: (glide?.narrowed ?? 0) * rest };
  };
  /** The half's width in its own place, whatever it holds over it. */
  const ownWidth = () => (half ? half.offsetWidth - heldBy(half) : 0);
  // Of the half, its layout's place in the view, and of the component, where it is in the half, at
  // the half's own size: the view opens drawn a little larger, which neither is.
  const lies = (): Lie | undefined => {
    if (!half || !sizer) return undefined;
    const drawn = left().content;
    const board = half.getBoundingClientRect();
    const content = sizer.getBoundingClientRect();
    const larger = board.width / half.offsetWidth || 1;
    const { offsetLeft: x, offsetTop: y } = half;
    return {
      half: { x, y },
      content: { x: x + (content.left - board.left) / larger - drawn.x, y: y + (content.top - board.top) / larger - drawn.y },
      width: ownWidth(),
    };
  };
  /** Whether the board is still scrolled to its part: a board made larger pulls its scroll in, which is no one's scrolling off. */
  const follows = () => {
    const { at } = now.current;
    if (!at || !scroller) return false;
    const { scrollLeft, scrollTop, scrollWidth, scrollHeight, clientWidth, clientHeight } = scroller;
    return Math.abs(scrollLeft - Math.min(at.x, scrollWidth - clientWidth)) <= 1 && Math.abs(scrollTop - Math.min(at.y, scrollHeight - clientHeight)) <= 1;
  };
  /** The width the board shows the component in, in its own place. */
  const viewWidth = () => (scroller?.clientWidth ?? 0) - (half ? heldBy(half) : 0);
  /** The room round the component to bring any of it to the middle: half the board on each side, the ground's padding in it. */
  const makeRoom = () => {
    if (!scroller || !ground || !sizer) return;
    const { paddingTop, paddingLeft } = getComputedStyle(ground);
    const down = Math.max(0, scroller.clientHeight / 2 - parseFloat(paddingTop));
    const across = Math.max(0, viewWidth() / 2 - parseFloat(paddingLeft));
    // What the half holds is past the middle of its own place: the far side's room, so the middle stays put as it lets go.
    const margin = `${down}px ${across + (half ? heldBy(half) : 0)}px ${down}px ${across}px`;
    if (sizer.style.margin !== margin) sizer.style.margin = margin;
  };
  const centre = (element: Element) => {
    if (!scroller || !ground) return;
    makeRoom();
    const pad = parseFloat(getComputedStyle(ground).paddingLeft) || 0;
    const drawn = left().content;
    const at = element.getBoundingClientRect();
    const view = scroller.getBoundingClientRect();
    scroller.scrollLeft += shift({ at: at.left - drawn.x, size: at.width }, { at: view.left, size: viewWidth() }, pad);
    scroller.scrollTop += shift({ at: at.top - drawn.y, size: at.height }, { at: view.top, size: scroller.clientHeight }, pad);
    now.current.at = { x: scroller.scrollLeft, y: scroller.scrollTop };
  };
  /**
   * The board as it lies on its own: scrolled to where it was before its part was pinned; scrolled
   * off the part since, or magnified otherwise, what it shows kept where it can be.
   */
  const release = () => {
    if (!scroller || !sizer) return;
    const { home, scale } = now.current;
    const back = home && home.scale === scale && follows() ? home : undefined;
    now.current.at = now.current.home = undefined;
    if (!sizer.style.margin) return;
    const before = sizer.getBoundingClientRect();
    sizer.style.margin = "";
    const after = sizer.getBoundingClientRect();
    scroller.scrollLeft = back ? back.x : scroller.scrollLeft + after.left - before.left;
    scroller.scrollTop = back ? back.y : scroller.scrollTop + after.top - before.top;
  };
  /** Glides what is drawn from `from`, where it was drawn, to where it lies. */
  const glide = (from: Lie, duration: number) => {
    const to = now.current.rest;
    if (!half || !to) return;
    const board = { x: from.half.x - to.half.x, y: from.half.y - to.half.y };
    const content = { x: from.content.x - to.content.x - board.x, y: from.content.y - to.content.y - board.y };
    stop();
    const narrowed = from.width - to.width;
    if (!isFar(board) && !isFar(content) && Math.abs(narrowed) < 0.5) return;
    const going = { half: board, content, narrowed, duration, running: new Map<Element, Animation>(), edges: [] as Animation[] };
    now.current.glide = going;
    carry();
    const clock = going.running.get(half);
    if (clock) clock.onfinish = arrived;
    if (Math.abs(narrowed) < 0.5) return;
    // Its far edge, from where it was drawn to its own place, and kept there until the half lets go:
    // the browser may say the glide is over a frame late. The room round it is a focus ring's, which
    // the board's frame draws there, over what of the half is left in it (`focus.css`).
    const held = heldBy(half);
    const edge = (right: number) => `inset(-6px ${right - 6}px -6px -6px round 20px)`;
    const timing = { duration, easing: GLIDE_EASING, fill: "forwards" } as const;
    const frame = half.querySelector(FRAME);
    half.dataset.gliding = "";
    going.edges = [half.animate([{ clipPath: edge(held - narrowed) }, { clipPath: edge(held) }], timing)];
    if (frame) going.edges.push(frame.animate([{ right: `${held - narrowed}px` }, { right: `${held}px` }], timing));
  };
  /** Holds the half at `width`, wider than its place, or lets go of what it holds. */
  const hold = (width: number) => {
    if (!half) return;
    half.style.width = "";
    half.style.removeProperty(HELD);
    const over = width - half.offsetWidth;
    if (over < 0.5) return;
    half.style.width = `${width}px`;
    half.style.setProperty(HELD, `${over}px`);
  };
  const arrived = () => {
    stop();
    hold(0);
    if (now.current.part?.isConnected) makeRoom();
    quieten();
  };
  /** No scrollbars for a component that fits its board, centred or on its way: the room to centre a part is nothing to scroll to. */
  const quieten = () => {
    if (!scroller || !ground || !sizer) return;
    const pad = 2 * (parseFloat(getComputedStyle(ground).paddingLeft) || 0);
    const fits = sizer.offsetWidth <= viewWidth() - pad && sizer.offsetHeight <= scroller.clientHeight - pad;
    const quiet = fits && (now.current.part !== undefined || now.current.glide !== undefined) ? "none" : "";
    if (scroller.style.scrollbarWidth !== quiet) scroller.style.scrollbarWidth = quiet;
  };
  const stop = () => {
    const { glide: going } = now.current;
    for (const animation of going?.running.values() ?? []) animation.cancel();
    for (const animation of going?.edges ?? []) animation.cancel();
    if (half) delete half.dataset.gliding;
    now.current.glide = undefined;
  };
  /** Everything the glide carries, carried: an outline layer drawn midway joins it. */
  const carry = () => {
    const going = now.current.glide;
    if (!half || !scroller || !going) return;
    const carried: [Element, Offset][] = [[half, going.half]];
    for (const element of [scroller.firstElementChild, ...half.querySelectorAll(OVER)]) if (element) carried.push([element, going.content]);
    for (const [element, offset] of carried) if (!going.running.has(element)) going.running.set(element, glideFrom(element, translated(offset), going.duration, going.running.get(half)?.startTime ?? null));
  };

  // After every draw: what changed is placed, and where things lie kept for the next change to start from.
  useLayoutEffect(() => {
    if (!half || !scroller || !sizer || !width || waiting) return;
    const was = now.current;
    const target = part?.isConnected && !inPopup(part) && isDrawn(part) ? part : undefined;
    const turned = was.part !== target || was.open !== open;
    const rescaled = was.scale !== undefined && was.scale !== scale;
    const size = `${width} ${height}`;
    const followed = was.size !== size && follows();
    const drawn = left();
    const from = turned && was.rest && mayGlide() && !popupIn(sizer.getRootNode() as ShadowRoot) ? { half: plus(was.rest.half, drawn.half), content: plus(was.rest.content, drawn.half, drawn.content), width: was.rest.width + drawn.width } : undefined;
    const isNew = was.part !== target;
    Object.assign(was, { part: target, open, scale, size });
    if (turned) hold(from?.width ?? 0);
    if (target && !was.home) was.home = { x: scroller.scrollLeft, y: scroller.scrollTop, scale };
    if (target && (isNew || rescaled || followed)) centre(target);
    else if (!target && isNew) release();
    if (!target && rescaled) {
      scroller.scrollLeft = (scroller.scrollWidth - scroller.clientWidth) / 2;
      scroller.scrollTop = (scroller.scrollHeight - scroller.clientHeight) / 2;
    }
    was.rest = lies();
    if (from) glide(from, target ? GLIDE : GLIDE_BACK);
    else if (turned) stop();
    carry();
    quieten();
    if (turned || rescaled || followed) setPlaced((n) => n + 1);
  });

  // The board, the component or the part at a new size: the room is made again, which leaves the
  // middle where it was, and the part is followed while the board is still on it.
  const target = now.current.part;
  useLayoutEffect(() => {
    if (!scroller || !sizer) return;
    const keep = () => (now.current.rest = lies());
    scroller.addEventListener("scroll", keep, { passive: true });
    const observer =
      typeof ResizeObserver === "undefined"
        ? undefined
        : new ResizeObserver(() => {
            const { part: element } = now.current;
            const before = `${sizer.style.margin} ${scroller.scrollLeft} ${scroller.scrollTop}`;
            if (element?.isConnected) {
              if (follows()) centre(element);
              else makeRoom();
            }
            quieten();
            keep();
            // Drawn over again in the same frame, so the outline never trails the part it is on.
            if (before !== `${sizer.style.margin} ${scroller.scrollLeft} ${scroller.scrollTop}`) flushSync(() => setPlaced((n) => n + 1));
          });
    observer?.observe(scroller);
    observer?.observe(sizer);
    if (target) observer?.observe(target);
    return () => {
      scroller.removeEventListener("scroll", keep);
      observer?.disconnect();
    };
  }, [scroller, sizer, ground, half, target]);
  return placed;
}

const plus = (...offsets: Offset[]): Offset => offsets.reduce((sum, { x, y }) => ({ x: sum.x + x, y: sum.y + y }));
