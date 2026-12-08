// LauncherPill (ADR 0003, DESIGN.md "Collapsed"): the collapsed Toolbar, a dark pill
// with Loupe's lens, and its Goo, the body it is drawn in, where it runs together with the
// window's edge like two drops of ink while it glues, and lets go once parked.
//
// It draws where the view puts it and builds no word: the view (launcher.tsx) owns the
// pointer, the drag, the docking maths and the timers, and says through attributes what
// the pill is doing (`data-edge`, `data-dragging`, `data-settling`, `data-leaving`,
// `data-restored`), which its CSS times. Its words are `panelView()`'s (`LauncherWords`).
// See launcher.md.
//
// An entry of its own, `@loupe/patterns/launcher`, never reached through the package's main
// entry: the collapsed pill loads no other pattern, only the lens's own module (lens/).

import { type ComponentPropsWithoutRef, type Ref, useId } from "react";
import { LoupeLens } from "../lens/lens.js";

/** The pill's body: always this wide and this tall, ends fully round. The place maths (launcher-place.ts) lays it out. */
export const PILL = { width: 44, height: 32 } as const;

/** A side of the window the pill can dock on. */
export type PillSide = "top" | "right" | "bottom" | "left";

/** The window's sides, in the order the Goo draws a body for each. */
export const PILL_SIDES: readonly PillSide[] = ["left", "right", "top", "bottom"];

export type LauncherPillProps = Omit<ComponentPropsWithoutRef<"button">, "className" | "style" | "children" | "type" | "title" | "aria-label"> & {
  /** The side it is docked on; `free` held under the pointer, or let go away from a side. */
  edge: PillSide | "free";
  /** Held under the pointer: rigid, and the Goo's sides follow at once. */
  dragging: boolean;
  /** Travelling to its place after a drop, a dock or a key. */
  settling: boolean;
  /** Tucking into its side as the panel opens: it takes no pointer and no focus. */
  leaving: boolean;
  /** Drawn with the page as it loads: simply there, with no slide and no fade. Once the panel has opened, it comes back with its slide. */
  restored?: boolean;
  /** Its body's top left in the window, in px: placed by `translate`, so its travel stays off layout. */
  at: { x: number; y: number };
  /** How far each side's body stands off the window's edge: the pill's gap to that side, and more once parked. */
  gaps: Record<PillSide, number>;
  /** `panelView()`'s `LauncherWords`, the tooltip's shortcut filled in: its name, tooltip, and what its arrow keys do. */
  words: { label: string; title: string; keys: string };
  ref?: Ref<HTMLButtonElement>;
};

export function LauncherPill({ edge, dragging, settling, leaving, restored = false, at, gaps, words, ref, ...rest }: LauncherPillProps) {
  // One id for the pill's parts: its own, so two pills in one root (the workbench draws three) share none.
  const id = useId().replace(/[^\w-]/g, "");
  const keys = `loupe-launcher-keys-${id}`;
  return (
    <button
      {...rest}
      ref={ref}
      type="button"
      data-launcher=""
      data-edge={edge}
      data-dragging={dragging ? "" : undefined}
      data-settling={settling ? "" : undefined}
      data-leaving={leaving ? "" : undefined}
      data-restored={restored ? "" : undefined}
      style={{ translate: `${at.x}px ${at.y}px` }}
      aria-label={words.label}
      // A `title`, not a Tooltip: the collapsed Toolbar loads this entry alone, and no tooltip code.
      title={words.title}
      // Its arrow keys, which nothing on screen says: the description a screen reader reads after its name.
      aria-describedby={keys}
    >
      <span id={keys} hidden>
        {words.keys}
      </span>
      <Goo gaps={gaps} filter={`loupe-goo-${id}`} />
      <span data-launcher-mark="">
        <LoupeLens />
      </span>
    </button>
  );
}

const round = (n: number) => Math.round(n * 10) / 10;

/** Room around the pill for its blur to spread into (3 blurs), and for the edge's neck to form in. */
const GOO_PAD = 32;
/** The edge's body sits this far past the window's edge, so nothing of it shows along the edge alone. */
const WALL_OFF = 2;
const GOO_W = PILL.width + GOO_PAD * 2;
const GOO_H = PILL.height + GOO_PAD * 2;

/** Where each side's body sits, relative to a pill touching that side: it moves out by the pill's gap to it. */
const WALLS: Record<PillSide, { x: number; y: number; axis: "x" | "y"; sign: 1 | -1 }> = {
  right: { x: GOO_PAD + PILL.width + WALL_OFF, y: 0, axis: "x", sign: 1 },
  left: { x: GOO_PAD - WALL_OFF - GOO_W, y: 0, axis: "x", sign: -1 },
  bottom: { x: 0, y: GOO_PAD + PILL.height + WALL_OFF, axis: "y", sign: 1 },
  top: { x: 0, y: GOO_PAD - WALL_OFF - GOO_H, axis: "y", sign: -1 },
};

/**
 * The pill's body, drawn with a body for each side of the window, through a blur and an alpha
 * threshold: apart they are their own shapes; within about 10px they run together into one, a
 * neck that fills in as they close and snaps as they part, as two drops of ink do. The
 * shapes themselves are laid over the result, so the pill stays a crisp stadium and only
 * the neck is liquid. Each side's body is placed by the pill's real gap to that side, so it
 * stays put on the window's edge, even while the pill travels: both move by `translate` on
 * the same curve (launcher.css). Parked, the view draws them back past where they can join.
 */
function Goo({ gaps, filter }: { gaps: Record<PillSide, number>; filter: string }) {
  return (
    <svg data-launcher-goo="" width={GOO_W} height={GOO_H} viewBox={`0 0 ${GOO_W} ${GOO_H}`} aria-hidden="true" focusable="false">
      <defs>
        <filter id={filter} x="0" y="0" width={GOO_W} height={GOO_H} filterUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
          <feGaussianBlur in="SourceGraphic" stdDeviation="10" result="blur" />
          {/* Cut sharply at half: a straight edge stays where it is drawn, the neck's edge is crisp, and only gaps narrower than ~1 blur fill in. */}
          <feColorMatrix in="blur" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 90 -44.5" result="goo" />
          <feMerge>
            <feMergeNode in="goo" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      <g filter={`url(#${filter})`}>
        <rect data-launcher-body="" x={GOO_PAD} y={GOO_PAD} width={PILL.width} height={PILL.height} rx={PILL.height / 2} />
        {PILL_SIDES.map((side) => {
          const wall = WALLS[side];
          const by = round(wall.sign * gaps[side]);
          return (
            <rect
              key={side}
              data-launcher-wall={side}
              x={wall.x}
              y={wall.y}
              width={GOO_W}
              height={GOO_H}
              style={{ translate: wall.axis === "x" ? `${by}px 0px` : `0px ${by}px` }}
            />
          );
        })}
      </g>
    </svg>
  );
}
