// The pinned part, alone in the light: everything else on its board faded toward the board's own
// ground, by a veil in that colour with a hole where the part is. Page DOM over the surface and
// outside its shadow root, under the outlines: the component's own styles never change, so what is
// read from it, its colours, its opacity, its contrast, is what it draws.
//
// The veil is always there, and shown while a part is pinned, so it fades in and out. Pinning
// another part fades the one out as the other lights, each where it is: what is between them never
// lights on the way. Two veils do it, each with its own hole, their strengths such that together
// they cover the rest as one does all along.

import { useLayoutEffect, useRef } from "react";
import { GLIDE_EASING, isDrawn, overOf, progressOf } from "./centre.js";
import type { Rect } from "./labels.js";
import { useBoxOver } from "./pick.js";
import { drawnShare, radiiOf } from "./radius.js";

/** The most room the hole leaves round the part, in the component's px: a focus ring's. */
const ROOM = 4;

/** How much of what it covers the veil takes away. */
const STRENGTH = 0.76;

/** How long one part fades as another lights, in ms. */
const TURN = 200;

/** Past the board on every side, however far it glides. */
const FAR = 10000;

/**
 * How far past its box `element` draws a ring, up to `ROOM`: its outline, a focus ring's, or a
 * shadow with no blur nor offset. A soft shadow has no room: what is behind the part, the bar a
 * button is on, would show round it, and read as an edge of its own.
 */
function ringOf(element: Element): number {
  const { outlineStyle, outlineWidth, outlineOffset, boxShadow } = getComputedStyle(element);
  const outline = !outlineStyle || outlineStyle === "none" ? 0 : (parseFloat(outlineWidth) || 0) + (parseFloat(outlineOffset) || 0);
  // Each shadow's lengths, its colour aside: across, down, blur, spread.
  const rings = (boxShadow ?? "").split(/,(?![^(]*\))/).map((shadow) => {
    if (shadow.includes("inset")) return 0;
    const [x = 0, y = 0, blur = 0, spread = 0] = (shadow.match(/-?[\d.]+px/g) ?? []).map(parseFloat);
    return x === 0 && y === 0 && blur === 0 ? spread : 0;
  });
  return Math.min(ROOM, Math.max(0, outline, ...rings));
}

const px = (value: number) => Math.round(value * 100) / 100;

/** The veil's shape for `element`, whose box over the board is `box`: all of the board but the part, by its own corners, as far out as its ring. */
function veilPath(element: Element, box: Rect, scale: number): string {
  const size = { width: box.width / scale, height: box.height / scale };
  const radii = radiiOf(element, size);
  const share = drawnShare(radii, size);
  const room = ringOf(element) * scale;
  // A square corner stays square: only a rounded one grows with the room.
  const out = (radius: number) => (radius > 0 ? radius * share * scale + room : 0);
  const corner = (name: keyof typeof radii) => ({ x: px(out(radii[name].x)), y: px(out(radii[name].y)) });
  const [tl, tr, br, bl] = [corner("top-left"), corner("top-right"), corner("bottom-right"), corner("bottom-left")];
  const [t, l, b, r] = [px(box.top - room), px(box.left - room), px(box.top + box.height + room), px(box.left + box.width + room)];
  const arc = ({ x, y }: { x: number; y: number }, toX: number, toY: number) => `A ${x} ${y} 0 0 1 ${px(toX)} ${px(toY)}`;
  const hole = [`M ${px(l + tl.x)} ${t} L ${px(r - tr.x)} ${t}`, arc(tr, r, t + tr.y), `L ${r} ${px(b - br.y)}`, arc(br, r - br.x, b), `L ${px(l + bl.x)} ${b}`, arc(bl, l, b - bl.y), `L ${l} ${px(t + tl.y)}`, arc(tl, l + tl.x, t), "Z"].join(" ");
  return `path(evenodd, "M ${-FAR} ${-FAR} L ${FAR} ${-FAR} L ${FAR} ${FAR} L ${-FAR} ${FAR} Z ${hole}")`;
}

/** A veil on its way in or out: its share of the whole, from where to where. */
type Turn = { animation: Animation; from: number; to: number };

/** A veil's opacity at its share of the whole: shares that add up to one cover, stacked, as `STRENGTH` does. */
const opacityAt = (share: number): number => 1 - (1 - STRENGTH) ** share;

/** Takes `veil` from one share of the whole to another. */
function turn(veil: Element, from: number, to: number): Turn {
  const steps = Array.from({ length: 9 }, (_, at) => ({ opacity: opacityAt(from + ((to - from) * at) / 8) }));
  return { animation: veil.animate(steps, { duration: TURN, easing: GLIDE_EASING, fill: "forwards" }), from, to };
}

/** Where a turn is: its veil's share of the whole now. */
const shareOf = ({ animation, from, to }: Turn): number => from + (to - from) * Math.min(1, progressOf(animation));

/**
 * The veil over a board whose pinned part is `part`, or none. `eased` while other parts are
 * outlined too, the ones the token being tweaked also changes: they are looked at with it, so the
 * veil thins. `placed` grows as the board moves for the part (`useCentred`).
 */
export function Fade({ part, eased, half, scroller, sizer, scale, placed }: { part: Element | undefined; eased: boolean; half: HTMLElement | null; scroller: HTMLElement | null; sizer: HTMLElement | null; scale: number; placed: number }) {
  const veil = useRef<HTMLDivElement>(null);
  // Let go of, a part keeps its hole while the veil goes.
  const last = useRef<Element>(undefined);
  const shown = part ?? last.current;
  const over = useBoxOver(shown, half, scroller, sizer, scale, placed);
  const path = useRef<string>(undefined);
  // A part that isn't drawn, such as a closed popup, has nothing to light: the rest stays as it is.
  const drawn = shown !== undefined && isDrawn(shown);
  if (shown?.isConnected && over && drawn) path.current = veilPath(shown, over.box, scale);
  // The veil's own turn, and those of the parts before, on veils of their own until they are gone.
  const coming = useRef<Turn>(undefined);
  const going = useRef(new Map<Element, Turn>());
  // Once the board is placed for a new part, where the last one is now.
  useLayoutEffect(() => {
    const before = last.current;
    last.current = part ?? before;
    const element = veil.current;
    const fade = element?.parentElement;
    if (!part || !before || before === part || !element || !fade) return;
    const share = coming.current ? shareOf(coming.current) : 1;
    const settle = () => {
      for (const [one, { animation }] of going.current) {
        animation.cancel();
        one.remove();
      }
      going.current.clear();
      coming.current?.animation.cancel();
      coming.current = undefined;
    };
    // At once where nothing animates, where the last part is gone, and where the veil isn't up.
    if (typeof element.animate !== "function" || !half || !before.isConnected || Number(getComputedStyle(fade).opacity) < 0.05) {
      settle();
      return;
    }
    const origin = overOf(half).getBoundingClientRect();
    const { top, left, width, height } = before.getBoundingClientRect();
    const leaving = element.cloneNode() as HTMLElement;
    leaving.style.clipPath = veilPath(before, { top: top - origin.top, left: left - origin.left, width, height }, scale);
    fade.append(leaving);
    for (const [one, gone] of [...going.current, [leaving, undefined] as const]) {
      const from = gone ? shareOf(gone) : share;
      gone?.animation.cancel();
      going.current.set(one, turn(one, from, 0));
    }
    coming.current?.animation.cancel();
    coming.current = turn(element, 0, 1);
    coming.current.animation.onfinish = settle;
    // Not as the part changes: the board isn't placed for it yet, and `placed` says once it is.
  }, [placed]);
  return (
    <div className="wb-part-fade" data-wb-over="" data-on={part && drawn ? "" : undefined} data-eased={eased || undefined} aria-hidden="true">
      <div ref={veil} className="wb-part-veil" style={{ clipPath: path.current, opacity: STRENGTH }} />
    </div>
  );
}
