// The page map's view (ADR 0006): it measures where each mounted Instance sits on the page
// and hands the boxes to the PageMap pattern (patterns/page-map/), which draws them. The
// pattern reads neither the page nor the runtime; this does, and nothing else. It also
// decides when and where OnThisPage draws the map over the middle (`useMapPlace`).

import { type RefObject, useCallback, useContext, useEffect, useRef, useState } from "react";
import { DURATION } from "@loupe/ui/tokens";
import type { LoupeDebug } from "../runtime/debug.js";
import { appLang } from "./app-lang.js";
import { boxesOf, PageSignalContext, type PageSignal } from "./page-signal.js";
import { LIST_WORDS } from "./panel-view/index.js";
import type { GroupItem, ListPresence, MapPlace } from "@loupe/patterns";
import { type MapBox, PageMap } from "@loupe/patterns";

/** How long the page has to stay still before the map reads its boxes again. */
const SETTLE_MS = 120;
/** The first read again, once the column has opened beside the page. */
const OPENED_MS = 400;

/** Each mounted Instance's largest box worth drawing, as the page outlines it. */
function readBoxes(signal: PageSignal | null, debug: LoupeDebug, ids: readonly string[]): ReadonlyMap<string, MapBox> {
  const boxes = new Map<string, MapBox>();
  for (const id of ids) {
    const [best] = signal ? signal.boxes(id) : boxesOf(debug.nodes(id));
    if (best) boxes.set(id, { left: best.left, top: best.top, width: best.width, height: best.height });
  }
  return boxes;
}

/**
 * The boxes the map draws: read when it opens, and again once the page has stayed
 * still for a moment after the Instances change or the page signal says a box may
 * have moved (a resize, a scroll once it settles, an animation), never in the
 * middle of a scroll. The map is an overview: it doesn't follow a menu's animation
 * frame by frame, nor read every box on every version of the page. They are state, not read in render: React Compiler keeps
 * what a render computed until an input changes, and a box moving isn't one.
 */
function useSettledBoxes(signal: PageSignal | null, debug: LoupeDebug, ids: readonly string[]): ReadonlyMap<string, MapBox> {
  const key = ids.join("\n");
  const [boxes, setBoxes] = useState(() => readBoxes(signal, debug, ids));
  const opened = useRef(false);
  useEffect(() => {
    const read = () => {
      // Mid-scroll: the layout tick that settles it brings a read.
      if (signal?.scrolling) return;
      setBoxes(readBoxes(signal, debug, key === "" ? [] : key.split("\n")));
    };
    let timer = setTimeout(read, opened.current ? SETTLE_MS : OPENED_MS);
    opened.current = true;
    const stop = signal?.onLayout(() => {
      clearTimeout(timer);
      timer = setTimeout(read, SETTLE_MS);
    });
    return () => {
      clearTimeout(timer);
      stop?.();
    };
  }, [signal, debug, key]);
  return boxes;
}

type Props = {
  debug: LoupeDebug;
  groups: GroupItem[];
  /** The component pointed at, here or on its row: its blocks light in its hue, the rest stay unlit. */
  lit: string | null;
  onPoint(group: GroupItem | null): void;
  onSelect(id: string | null): void;
};

/** The page map over the rows of "On this page": the page measured here, drawn by the pattern. */
export function PageMapView({ debug, groups, lit, onPoint, onSelect }: Props) {
  const signal = useContext(PageSignalContext);
  const mounted = groups.flatMap((group) => group.instances.filter((item) => item.mounted).map((item) => item.id));
  const boxes = useSettledBoxes(signal, debug, mounted);
  return <PageMap groups={groups} boxes={boxes} lit={lit} words={LIST_WORDS} nameLang={appLang()} onPoint={onPoint} onSelect={onSelect} />;
}

/** A band of the middle, top to bottom, in the window's pixels. */
type Band = { top: number; bottom: number };

/** The band the map covers at `place`: from the middle's top or bottom edge, as far as it reaches (its inset and its height). */
function bandOf(place: "top" | "bottom", middle: DOMRect, reach: number): Band {
  return place === "top" ? { top: middle.top, bottom: middle.top + reach } : { top: middle.bottom - reach, bottom: middle.bottom };
}

/**
 * Where the map draws for the part of a row pointed at or focused: where it already is while
 * that leaves the part in sight, so it doesn't jump as the pointer moves down the rows; else at
 * the middle's top, or at its bottom when the part lies under the top.
 */
export function placeFor(part: Band, current: MapPlace, middle: DOMRect, reach: number): MapPlace {
  const covers = (place: "top" | "bottom") => {
    const band = bandOf(place, middle, reach);
    return part.top < band.bottom && part.bottom > band.top;
  };
  if (current !== "hidden" && !covers(current)) return current;
  return covers("top") ? "bottom" : "top";
}

/**
 * When and where the page map draws over the middle (ADR 0006, OnThisPage's `map`): shown while a
 * row is pointed at or focused, or while the pointer or focus is in the map. The pointer shows it
 * once it has rested on a row `DURATION.rest`, keyboard focus at once, as a skip link shows
 * itself; it goes `DURATION.linger` after pointer and focus have left the rows and the map.
 * These are delays, not motion: they hold under reduced motion. It draws at the middle's top, or
 * at its bottom when the row lies under the top (`placeFor`), and never in the list's flow, so
 * the rows never move under the pointer.
 */
export function useMapPlace(
  middle: RefObject<HTMLElement | null>,
  map: RefObject<HTMLElement | null>,
): { place: MapPlace; onPresence(presence: ListPresence): void } {
  const [place, setPlace] = useState<MapPlace>("hidden");
  // What timers and events read between renders: where pointer and focus are, the place drawn, and what is pending.
  const seen = useRef<{ pointer: ListPresence["at"]; focus: ListPresence["at"]; place: MapPlace; timer?: ReturnType<typeof setTimeout>; frame?: number }>({ pointer: null, focus: null, place: "hidden" });
  useEffect(
    () => () => {
      clearTimeout(seen.current.timer);
      if (seen.current.frame !== undefined) cancelAnimationFrame(seen.current.frame);
    },
    [],
  );
  const onPresence = useCallback(
    ({ by, at }: ListPresence) => {
      const state = seen.current;
      state[by] = at;
      clearTimeout(state.timer);
      const go = (next: MapPlace) => {
        state.place = next;
        setPlace(next);
      };
      // Shown for a part of a row, placed where that part stays in sight; for the map itself, where it is.
      const show = (part: ListPresence["at"]) => {
        if (!(part instanceof Element) || !middle.current) return go(state.place === "hidden" ? "top" : state.place);
        const box = middle.current.getBoundingClientRect();
        // How far into the middle the map reaches from its edge: its inset and its height, as it is drawn now.
        const drawn = map.current?.getBoundingClientRect();
        const reach = drawn ? (state.place === "bottom" ? box.bottom - drawn.top : drawn.bottom - box.top) : 0;
        go(placeFor(part.getBoundingClientRect(), state.place, box, reach));
      };
      if (state.focus !== null) {
        show(state.focus);
        // Focus scrolls what it lands on into view as it lands: place the map again a frame later,
        // where the scroll left it, so what has focus is never under the map.
        const part = state.focus;
        if (part instanceof Element && typeof requestAnimationFrame === "function") {
          if (state.frame !== undefined) cancelAnimationFrame(state.frame);
          state.frame = requestAnimationFrame(() => {
            state.frame = undefined;
            if (state.focus === part) show(part);
          });
        }
        return;
      }
      // The map takes the pointer only while it is shown: it stays where it is.
      if (state.pointer === "map") return;
      if (state.pointer !== null) {
        const part = state.pointer;
        if (state.place !== "hidden") return show(part);
        state.timer = setTimeout(() => show(part), DURATION.rest);
        return;
      }
      if (state.place !== "hidden") state.timer = setTimeout(() => go("hidden"), DURATION.linger);
    },
    [middle, map],
  );
  return { place, onPresence };
}
