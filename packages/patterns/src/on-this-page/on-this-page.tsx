// OnThisPage (ADR 0003, DESIGN.md "On this page"): the list's main card. "On this page · most
// used first", the list's heading, with its count, then a row per component, most used first.
// The page map sits between the head and the rows in the DOM, one Tab stop before them
// (ADR 0006), but draws over the middle, never in the list's flow, and only while a row or
// the map is pointed at or focused: the rows never move under the pointer.
//
// It lays out what the view gives it, the map (PageMap) and the rows (GroupRow), so the view
// composes the two and measures the page for the map. Where the map draws (`map`) is the
// view's to decide: this says where the pointer and keyboard focus are (`onPresence`), and the
// view times the map and places it. It draws `ListWords` and builds none. See on-this-page.md.

import { type FocusEvent, type MouseEvent, type ReactNode, type Ref, useRef } from "react";
import type { ListWords, MapPlace } from "../view.js";
import { Card, CardHead, LayersIcon } from "@loupe/ui";
import { Meta } from "../marks/marks.js";

/**
 * Where the pointer, or keyboard focus, has come to among the rows and the map: an element of a
 * row (its head, or a call-site card or dot of its opened card), for the view to measure where
 * it lies; the map; or neither, as it leaves them.
 */
export type ListPresence = { by: "pointer" | "focus"; at: Element | "map" | null };

export type OnThisPageProps = {
  words: Pick<ListWords, "onPage">;
  /** "9 components". */
  summary: string;
  /** Where the page map draws over the middle, or hidden: the view decides. */
  map: MapPlace;
  /** The page map, or nothing while nothing has a box. */
  pageMap: ReactNode;
  /** A GroupRow per component, most used first. */
  children: ReactNode;
  /** The view's heading, where focus goes as the list opens. */
  headingRef?: Ref<HTMLHeadingElement>;
  /** The map's place over the middle, for the view to measure its height. */
  mapRef?: Ref<HTMLDivElement>;
  /** The pointer or keyboard focus come to a row or the map, or gone from them. */
  onPresence?(presence: ListPresence): void;
};

/** The part of a row `target` is, the element itself, or null outside every row: the list's own gaps count as no row. */
function rowPart(list: Element, target: EventTarget): Element | null {
  if (!(target instanceof Element) || target === list || !list.contains(target)) return null;
  return target;
}

export function OnThisPage({ words, summary, map, pageMap, children, headingRef, mapRef, onPresence }: OnThisPageProps) {
  const say = (by: ListPresence["by"], at: ListPresence["at"]) => onPresence?.({ by, at });
  // A press focuses what it lands on as its default action, before any timer runs: focus that
  // comes while one is pending is the pointer's, and leaves the map to the pointer's delay.
  const pressed = useRef(false);
  const onPress = () => {
    pressed.current = true;
    setTimeout(() => (pressed.current = false));
  };
  const byKeyboard = () => !pressed.current;
  const onRowPointer = (event: MouseEvent<HTMLUListElement>) => {
    const at = rowPart(event.currentTarget, event.target);
    if (at) say("pointer", at);
  };
  const onRowFocus = (event: FocusEvent<HTMLUListElement>) => {
    const at = rowPart(event.currentTarget, event.target);
    if (at && byKeyboard()) say("focus", at);
  };
  // Focus that leaves for the map, or for another row, says so as it lands there.
  const onBlur = (event: FocusEvent<HTMLElement>) => {
    if (!(event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget))) say("focus", null);
  };
  return (
    <Card look="list" data-on-this-page="" data-map={map}>
      <CardHead>
        <LayersIcon size={18} />
        {/* The list's heading, focusable from script: focus lands here as the list opens. */}
        <h2 tabIndex={-1} ref={headingRef} data-view-heading="">
          {words.onPage.title}
        </h2>
        <Meta mono>{summary}</Meta>
      </CardHead>
      {/* Here in the DOM, so Tab reaches the map before the rows; drawn over the middle, out of the list's flow. */}
      <div
        data-on-this-page-map=""
        ref={mapRef}
        onMouseDown={onPress}
        onMouseOver={() => say("pointer", "map")}
        onMouseLeave={() => say("pointer", null)}
        onFocus={(event) => {
          if (byKeyboard()) say("focus", "map");
        }}
        onBlur={onBlur}
      >
        {pageMap}
      </div>
      <ul role="list" data-on-this-page-rows="" aria-label={words.onPage.rows} onMouseDown={onPress} onMouseOver={onRowPointer} onMouseLeave={() => say("pointer", null)} onFocus={onRowFocus} onBlur={onBlur}>
        {children}
      </ul>
    </Card>
  );
}
