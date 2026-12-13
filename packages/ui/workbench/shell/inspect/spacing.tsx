// Spacing (the inspect plan's slice 6; its tickets 05, point 8, 06, point 6, and 07, point 7): a
// part's box model, as Storybook draws it, margin orange, border yellow, padding green and content
// blue, and its gaps as Chrome draws them, purple hatching between its children. Opposite sides
// alike, in value and in token, share a pill (`↔ 16`, `↕ 8`; all four, `↕↔ 14`), under the part as
// Bounds' is, clear of what stands beside it. A side that differs has its own (`12`), centred in
// its band, or away from it on a short leader where the band is too thin for its pill; a side that
// is zero is left off. Gaps of one property share one value, so one pill. A read part's pills add
// their tokens, by the properties they measure, as Bounds' do (`labels.tsx`).
//
// What it reads is the browser's: the part's computed margin, border widths, padding and gaps,
// and the boxes its children are drawn in, text included (a flex item of its own). Every value is
// in the component's own px; the bands are drawn magnified with it, the pills at their own size.
//
// Under forced colours the bands are told apart by pattern, not hue: margin dotted, border solid,
// padding a diagonal hatch, a gap a cross-hatch (`spacing.css`).

import { useLayoutEffect, useState } from "react";
import { centred, Labels, type Dot, type Label, type Place, px, type Rect, type Size, stacked } from "./labels.js";
import { pillTokens, type Reading, segmentsText } from "./rows.js";

/** A side of a box. */
export type Side = "top" | "right" | "bottom" | "left";

const SIDES: readonly Side[] = ["top", "right", "bottom", "left"];

/** A value for each side of a box, in the component's px. */
export type Sides = Readonly<Record<Side, number>>;

/** A band of the box model: what is drawn round a part's content. */
export type Band = "margin" | "border" | "padding";

/** A part's box model, in its own px: each band's four sides. */
export type BoxModel = Readonly<Record<Band, Sides>>;

/** One side of one band, over a board: where it is drawn, and its value in the component's px. */
export type BandSide = { band: Band; side: Side; rect: Rect; value: number };

/** A gap between a part's children, over a board: where it is drawn, the property that writes it and its value. */
export type Gap = { rect: Rect; property: "row-gap" | "column-gap"; value: number };

/** How a part lays out its children, where it lays them out with gaps: a flex row or column, or a grid. */
export type Flow = { kind: "flex" | "grid"; across: boolean; rowGap: number; columnGap: number };

/** The CSS property a band's side is, as `getComputedStyle` names it: `padding-top`, `border-top-width`. */
export const propertyOf = (band: Band, side: Side): string => (band === "border" ? `border-${side}-width` : `${band}-${side}`);

/** Every property Spacing's labels measure. */
export const SPACING_PROPERTIES: readonly string[] = [...(["padding", "border", "margin"] as const).flatMap((band) => SIDES.map((side) => propertyOf(band, side))), "row-gap", "column-gap"];

const bottom = (rect: Rect) => rect.top + rect.height;
const right = (rect: Rect) => rect.left + rect.width;

/** `rect` with `sides` taken off it, magnified `scale` times; never less than nothing. */
function inset(rect: Rect, sides: Sides, scale: number): Rect {
  const top = rect.top + sides.top * scale;
  const left = rect.left + sides.left * scale;
  return { top, left, width: Math.max(0, rect.width - (sides.left + sides.right) * scale), height: Math.max(0, rect.height - (sides.top + sides.bottom) * scale) };
}

/** The four sides of a ring between `outer` and `inner`, those whose value isn't zero: top and bottom across its width, left and right between them. */
function ring(outer: Rect, inner: Rect, band: Band, values: Sides): BandSide[] {
  const rects: Record<Side, Rect> = {
    top: { top: outer.top, left: outer.left, width: outer.width, height: inner.top - outer.top },
    bottom: { top: bottom(inner), left: outer.left, width: outer.width, height: bottom(outer) - bottom(inner) },
    left: { top: inner.top, left: outer.left, width: inner.left - outer.left, height: inner.height },
    right: { top: inner.top, left: right(inner), width: right(outer) - right(inner), height: inner.height },
  };
  return SIDES.filter((side) => values[side] !== 0).map((side) => {
    const rect = rects[side];
    return { band, side, rect: { ...rect, width: Math.max(0, rect.width), height: Math.max(0, rect.height) }, value: values[side] };
  });
}

/**
 * The bands round the part whose border box is `box`, over its board, magnified `scale` times:
 * each side that isn't zero, padding first, then border, then margin (the order their labels are
 * placed in), and its content box. A negative margin draws no band, though its side is labelled.
 */
export function boxBands(box: Rect, model: BoxModel, scale: number): { sides: BandSide[]; content: Rect } {
  const grown = (side: Side) => Math.max(0, model.margin[side]) * scale;
  const outer = { top: box.top - grown("top"), left: box.left - grown("left"), width: box.width + grown("left") + grown("right"), height: box.height + grown("top") + grown("bottom") };
  const inBorder = inset(box, model.border, scale);
  const content = inset(inBorder, model.padding, scale);
  return { sides: [...ring(inBorder, content, "padding", model.padding), ...ring(box, inBorder, "border", model.border), ...ring(outer, box, "margin", model.margin)], content };
}

/** A stretch along one axis: its start and its end. */
type Span = readonly [number, number];

const spanOf = (rect: Rect, across: boolean): Span => (across ? [rect.left, right(rect)] : [rect.top, bottom(rect)]);

/** Spans joined where they overlap or touch, in order. */
function merged(spans: readonly Span[]): Span[] {
  const sorted = [...spans].sort((a, b) => a[0] - b[0]);
  const joined: [number, number][] = [];
  for (const [start, end] of sorted) {
    const last = joined.at(-1);
    if (last && start <= last[1] + 0.5) last[1] = Math.max(last[1], end);
    else joined.push([start, end]);
  }
  return joined;
}

/**
 * The gaps between `spans`, merged, along x where `across`: each as wide as `size` at most,
 * centred in the room between its two neighbours (room a `justify-content` may have widened),
 * running along `along`.
 */
function holes(spans: readonly Span[], size: number, along: Span, across: boolean, property: Gap["property"], value: number): Gap[] {
  const joined = merged(spans);
  const gaps: Gap[] = [];
  for (let at = 1; at < joined.length; at += 1) {
    const before = (joined[at - 1] as Span)[1];
    const room = (joined[at] as Span)[0] - before;
    if (room < 0.5) continue;
    const width = Math.min(room, size);
    const start = before + (room - width) / 2;
    const rect = across ? { top: along[0], left: start, width, height: along[1] - along[0] } : { top: start, left: along[0], width: along[1] - along[0], height: width };
    gaps.push({ rect, property, value });
  }
  return gaps;
}

/**
 * A part's gaps over its board, from its content box and its children's boxes, as `flow` lays
 * them out, magnified `scale` times. A grid's run across its content between its columns and its
 * rows; a flex container's between the items of each line, along that line, and between its
 * lines, across the content. A gap of zero draws nothing.
 */
export function gapBands(content: Rect, items: readonly Rect[], flow: Flow, scale: number): Gap[] {
  const shown = items.filter((item) => item.width > 0 || item.height > 0);
  if (shown.length < 2) return [];
  if (flow.kind === "grid") {
    return [
      ...(flow.columnGap > 0 ? holes(shown.map((item) => spanOf(item, true)), flow.columnGap * scale, spanOf(content, false), true, "column-gap", flow.columnGap) : []),
      ...(flow.rowGap > 0 ? holes(shown.map((item) => spanOf(item, false)), flow.rowGap * scale, spanOf(content, true), false, "row-gap", flow.rowGap) : []),
    ];
  }
  const { across } = flow;
  const [mainGap, crossGap] = across ? [flow.columnGap, flow.rowGap] : [flow.rowGap, flow.columnGap];
  const [mainProperty, crossProperty]: readonly [Gap["property"], Gap["property"]] = across ? ["column-gap", "row-gap"] : ["row-gap", "column-gap"];
  // The lines, by where the items sit across the main axis: an item that overlaps a line is on it.
  const lines: { cross: [number, number]; items: Rect[] }[] = [];
  for (const item of [...shown].sort((a, b) => spanOf(a, !across)[0] - spanOf(b, !across)[0])) {
    const [start, end] = spanOf(item, !across);
    const line = lines.at(-1);
    if (line && start < line.cross[1] - 0.5) {
      line.cross[1] = Math.max(line.cross[1], end);
      line.items.push(item);
    } else lines.push({ cross: [start, end], items: [item] });
  }
  return [
    ...(mainGap > 0 ? lines.flatMap((line) => holes(line.items.map((item) => spanOf(item, across)), mainGap * scale, line.cross, across, mainProperty, mainGap)) : []),
    ...(crossGap > 0 ? holes(lines.map((line) => line.cross), crossGap * scale, spanOf(content, across), !across, crossProperty, crossGap) : []),
  ];
}

/** A computed length in px, zero where it is none (`normal`, `auto`). */
const lengthOf = (value: string) => Number.parseFloat(value) || 0;

/** The boxes `element` lays out as its children: its elements', those of a `display: contents` one's, and its text's. Out of flow and hidden ones aren't. */
function itemsOf(element: Element): DOMRect[] {
  const items: DOMRect[] = [];
  for (const node of element.childNodes) {
    if (node.nodeType === Node.ELEMENT_NODE) {
      const style = getComputedStyle(node as Element);
      if (style.display === "none" || style.position === "absolute" || style.position === "fixed") continue;
      if (style.display === "contents") items.push(...itemsOf(node as Element));
      else items.push((node as Element).getBoundingClientRect());
    } else if (node.nodeType === Node.TEXT_NODE && node.textContent?.trim()) {
      const range = document.createRange();
      range.selectNodeContents(node);
      // jsdom measures no range.
      if (typeof range.getBoundingClientRect === "function") items.push(range.getBoundingClientRect());
    }
  }
  return items;
}

/** What `element` lays out as: its box model, and, where it lays out its children in a flex or a grid, how, and their boxes on the page. */
export function readSpacing(element: Element): { model: BoxModel; flow?: Flow; items: DOMRect[] } {
  const style = getComputedStyle(element);
  const sides = (of: (side: Side) => string): Sides => ({ top: lengthOf(style.getPropertyValue(of("top"))), right: lengthOf(style.getPropertyValue(of("right"))), bottom: lengthOf(style.getPropertyValue(of("bottom"))), left: lengthOf(style.getPropertyValue(of("left"))) });
  const model: BoxModel = { margin: sides((side) => propertyOf("margin", side)), border: sides((side) => propertyOf("border", side)), padding: sides((side) => propertyOf("padding", side)) };
  const kind = /(?:^|-)flex$/.test(style.display) ? "flex" : /(?:^|-)grid$/.test(style.display) ? "grid" : undefined;
  if (!kind) return { model, items: [] };
  const flow: Flow = { kind, across: !style.flexDirection.startsWith("column"), rowGap: lengthOf(style.rowGap), columnGap: lengthOf(style.columnGap) };
  return { model, flow, items: flow.rowGap > 0 || flow.columnGap > 0 ? itemsOf(element) : [] };
}

/** The room between a band and its pill, away from it: its leader. */
const LEADER = 8;

/** Where a pill of `size` sits away from a band on `side` of a box, outward, on a leader, sliding along the band. */
export function away(band: Rect, side: Side, size: Size): Place {
  if (side === "top" || side === "bottom") {
    const top = side === "top" ? band.top - LEADER - size.height : bottom(band) + LEADER;
    return { top, left: band.left + (band.width - size.width) / 2, slide: "x", from: band.left - size.width + 1, to: right(band) - 1, away: true };
  }
  const left = side === "left" ? band.left - LEADER - size.width : right(band) + LEADER;
  return { top: band.top + (band.height - size.height) / 2, left, slide: "y", from: band.top - size.height + 1, to: bottom(band) - 1, away: true };
}

/** A band's places for a pill of `size`: centred in it where it holds the pill, then away from it on each of `sides`, in order. */
const bandPlaces = (band: Rect, sides: readonly Side[], size: Size): Place[] => [...(band.width >= size.width && band.height >= size.height ? [centred(band, size)] : []), ...sides.map((side) => away(band, side, size))];

/** How many lines under a part, or over it, a pill tries. */
const ROWS = 4;

/** The opposite sides that share a pill where they are alike, and the arrow that says which. */
const OPPOSITE: readonly { id: string; arrow: string; sides: readonly Side[] }[] = [
  { id: "block", arrow: "↕", sides: ["top", "bottom"] },
  { id: "inline", arrow: "↔", sides: ["right", "left"] },
];

/** Sides of a band that share a pill: alone, one side; joined, two or four, and the arrow that says which. */
type Joined = { id: string; arrow?: string; sides: readonly BandSide[] };

/** A band's drawn sides, joined where they are alike: all four, else each opposite pair, else a side alone. */
function joinedSides(band: Band, sides: readonly BandSide[], alike: (a: BandSide, b: BandSide) => boolean): Joined[] {
  const [first, ...rest] = sides;
  if (!first) return [];
  if (sides.length === SIDES.length && rest.every((side) => alike(first, side))) return [{ id: band, arrow: OPPOSITE.map(({ arrow }) => arrow).join(""), sides }];
  return OPPOSITE.flatMap(({ id, arrow, sides: pair }): Joined[] => {
    const found = sides.filter(({ side }) => pair.includes(side));
    const [one, other] = found;
    if (one && other && alike(one, other)) return [{ id: `${band}-${id}`, arrow, sides: found }];
    return found.map((side) => ({ id: `${band}-${side.side}`, sides: [side] }));
  });
}

/** The least box round all of `rects`. */
function around(rects: readonly Rect[]): Rect {
  const top = Math.min(...rects.map((rect) => rect.top));
  const left = Math.min(...rects.map((rect) => rect.left));
  return { top, left, width: Math.max(...rects.map(right)) - left, height: Math.max(...rects.map(bottom)) - top };
}

/** Under `outer`, on the lines the joined pills stand on, on a leader from `band` inside it and sliding along it. */
const below = (band: Rect, outer: Rect, size: Size): Place[] =>
  Array.from({ length: ROWS }, (_, row) => ({ ...away(band, "bottom", size), top: stacked(outer, size, row).top }));

/**
 * The labels of a part's bands and gaps, by the properties each measures, its border box `box`:
 * sides alike on one, under the part; a side alone anchored to its band; and one for each
 * property its gaps are written in. With `reading`, sides are alike only where their tokens are too.
 */
export function spacingLabels(box: Rect, sides: readonly BandSide[], gaps: readonly Gap[], reading?: Reading): Label[] {
  const outer = around([box, ...sides.map(({ rect }) => rect)]);
  const tokens = ({ band, side }: BandSide) => segmentsText((reading && pillTokens(reading, [propertyOf(band, side)])?.segments) ?? []);
  const alike = (a: BandSide, b: BandSide) => px(a.value) === px(b.value) && tokens(a) === tokens(b);
  const joined = (["padding", "border", "margin"] as const).flatMap((band) => joinedSides(band, sides.filter((side) => side.band === band), alike).map((each) => ({ ...each, band })));
  // Those joined first, next to the part: a side alone can go further, its leader saying which it is.
  const ordered = [...joined.filter(({ arrow }) => arrow), ...joined.filter(({ arrow }) => !arrow)];
  const properties = new Set(gaps.map(({ property }) => property));
  return [
    ...ordered.map(({ id, arrow, band, sides: [first, ...rest] }): Label => {
      const { rect, side, value } = first as BandSide;
      const measured = [first as BandSide, ...rest];
      const label = { id, hue: band, text: arrow ? `${arrow} ${px(value)}` : px(value), properties: measured.map((each) => propertyOf(band, each.side)) };
      if (arrow) {
        return {
          ...label,
          // Under the part, a line each, else over it; for one with no room either way, in a band or beside it.
          places: (size) => [
            ...Array.from({ length: ROWS }, (_, row) => stacked(outer, size, row)),
            ...Array.from({ length: ROWS }, (_, row) => stacked(outer, size, -1 - row)),
            ...measured.flatMap((each) => bandPlaces(each.rect, [each.side], size)),
          ],
        };
      }
      return {
        ...label,
        anchor: rect,
        // A side at the left or right goes under the part before beside it, where its neighbour is;
        // one at the top, over it first.
        places: (size) => {
          const places = bandPlaces(rect, [side], size);
          const under = below(rect, outer, size);
          return side === "top" ? [...places, ...under] : [...places.slice(0, -1), ...under, ...places.slice(-1)];
        },
      };
    }),
    ...[...properties].map((property): Label => {
      const written = gaps.filter((gap) => gap.property === property);
      // The one lowest on the part, so a leader down from it crosses none of the others.
      const { rect, value } = written.reduce((low, gap) => (bottom(gap.rect) > bottom(low.rect) ? gap : low));
      return {
        id: property,
        hue: "gap",
        text: px(value),
        properties: [property],
        anchor: rect,
        // A gap has no outward side: a column's, thin and tall, puts its pill above it, else under
        // it; a row's, at its left, else its right; then either, under the part, clear of the pills there.
        places: (size) => [...bandPlaces(rect, property === "column-gap" ? ["top", "bottom"] : ["left", "right"], size), ...below(rect, outer, size)],
      };
    }),
  ];
}

/**
 * Draws again as `element`'s layout may have changed though its border box, which its outline
 * measures, hasn't: its content box or a child's size, its attributes or styles (a tweak), its
 * children or text. Spacing reads them as it draws.
 */
function useRedrawn(element: Element): void {
  const [, setChanges] = useState(0);
  useLayoutEffect(() => {
    const again = () => setChanges((now) => now + 1);
    const resized = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(again);
    resized?.observe(element);
    for (const child of element.children) resized?.observe(child);
    // A child added is watched as well, and one taken away no longer is.
    const changed = new MutationObserver((records) => {
      for (const { target, addedNodes, removedNodes } of records) {
        if (target !== element) continue;
        for (const node of addedNodes) if (node instanceof Element) resized?.observe(node);
        for (const node of removedNodes) if (node instanceof Element) resized?.unobserve(node);
      }
      again();
    });
    changed.observe(element, { attributes: true, childList: true, subtree: true, characterData: true });
    return () => {
      resized?.disconnect();
      changed.disconnect();
    };
  }, [element]);
}

/** A rect as an absolutely placed element's style. */
const placedAt = ({ top, left, width, height }: Rect) => ({ top, left, width, height });

/**
 * Spacing's drawing of `element`, the part whose border box is `box` over a board's drawing layer
 * of size `room`, magnified `scale` times, clear of `avoid` (its name chip); with `reading`, the
 * part's, its pills add their tokens. `onDots` hears which of them are dots.
 */
export function SpacingDrawing({ element, box, room, scale, avoid, reading, onDots }: { element: Element; box: Rect; room: Size; scale: number; avoid: readonly Rect[]; reading?: Reading; onDots?(dots: readonly Dot[]): void }) {
  useRedrawn(element);
  const { model, flow, items } = readSpacing(element);
  const { sides, content } = boxBands(box, model, scale);
  // The children's boxes over the board, by where the part's own box is on the page.
  const origin = element.getBoundingClientRect();
  const over = items.map((item) => ({ top: box.top + item.top - origin.top, left: box.left + item.left - origin.left, width: item.width, height: item.height }));
  const gaps = flow ? gapBands(content, over, flow, scale) : [];
  const drawn = (rect: Rect) => rect.width > 0 && rect.height > 0;
  return (
    <>
      {drawn(content) && <div className="wb-spacing-band" data-band="content" style={placedAt(content)} />}
      {sides.filter(({ rect }) => drawn(rect)).map(({ band, side, rect }) => (
        <div key={`${band}-${side}`} className="wb-spacing-band" data-band={band} data-side={side} style={placedAt(rect)} />
      ))}
      {gaps.filter(({ rect }) => drawn(rect)).map(({ rect }, at) => (
        // Its index is its key: gaps have no name of their own.
        <div key={at} className="wb-spacing-gap" style={placedAt(rect)} />
      ))}
      <Labels labels={spacingLabels(box, sides, gaps, reading)} room={room} avoid={avoid} reading={reading} onDots={onDots} />
    </>
  );
}
