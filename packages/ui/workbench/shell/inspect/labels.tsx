// The label layer (the inspect plan's slice 4; its tickets 06, points 1, 6 and 7, and 07, point 7):
// the pills every inspect tool writes its values on, over a board. Each tool gives a label its
// places, in order (Bounds' pill under the part's box, else over it); the layer puts it at the
// first place where it collides with nothing drawn before it, sliding it along that place's
// edge first; a label with nowhere left collapses to a numbered dot, whose number marks its row
// in the Part panel (`onDots`). A label may name the band it marks (Spacing's):
// placed away from it, a short leader joins the two.
//
// A label names the CSS properties it measures. A part's labels add the tokens those are
// written in, after the value and heavier than it (`value · token`, formulas in full: `28 · height-md`,
// `13 · space-2xl − space-3xs`), from the part's trace (`rows.ts`'s `pillTokens`); a label whose
// values no token gives is drawn dashed, `2 · literal`. A pinned part is read as it is pinned; one
// pointed at shows its values alone until the pointer has rested on it (`pointed.ts`). So a tool
// only names its properties: the layer writes their tokens.
//
// Labels are page DOM over the board, outside the magnified component, so they keep their size
// at every zoom: only where they sit follows it. They are hidden from assistive technology with
// the layer they are drawn in (`OutlineLayer`): the status region, and the Part panel, say what
// they say.
//
// Each tool draws in a hue of its own: the darkest shade on a tint, 4.5:1 or more in both
// themes, and a line that holds 3:1 on either board's ground (`labels.test.ts`). The board sets
// them as custom properties (`hueProperties`), which `labels.css` and `pick.css` read. Under
// forced colours, labels are the system's Canvas and CanvasText, with a border.

import { createContext, type CSSProperties, useContext, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import type { Theme } from "../../../src/surface/index.js";
import { type PillWords, pillTokens, type Reading, type Segment, segmentsText } from "./rows.js";

/** A tool's hue, or a hue one of its bands draws in (Spacing's margin, border, padding and gap). */
export type Hue = "bounds" | "margin" | "border" | "padding" | "gap" | "text" | "radius";

/** A hue's shades in a theme: `ink` written on `tint` in a pill, and `line`, what the tool strokes. */
export type Shades = { ink: string; tint: string; line: string };

/**
 * Every hue, light and dark. Bounds is the content blue Storybook draws a box's content in, and
 * the pick's own (`pick.css`): its line is the outline every part pointed at or pinned is drawn
 * in. Spacing's bands are Storybook's: margin orange, border yellow, padding green, the gap
 * Chrome's purple; Text and Radius one hue each.
 */
export const HUES: Readonly<Record<Hue, Readonly<Record<Theme, Shades>>>> = {
  bounds: { light: { ink: "oklch(0.4366 0.1433 256.31)", tint: "oklch(0.9509 0.0183 250.59)", line: "oklch(0.5105 0.1692 256.16)" }, dark: { ink: "oklch(0.8174 0.0791 249.39)", tint: "oklch(0.2606 0.0529 253.19)", line: "oklch(0.6571 0.152 250.67)" } },
  margin: { light: { ink: "oklch(0.4683 0.1158 55.08)", tint: "oklch(0.9592 0.025 69.44)", line: "oklch(0.593 0.1524 52.02)" }, dark: { ink: "oklch(0.812 0.1177 66.45)", tint: "oklch(0.2831 0.0462 61.43)", line: "oklch(0.7321 0.1441 61.66)" } },
  border: { light: { ink: "oklch(0.4543 0.0928 89.28)", tint: "oklch(0.9622 0.0426 95.49)", line: "oklch(0.5849 0.1196 87.22)" }, dark: { ink: "oklch(0.854 0.1342 96.83)", tint: "oklch(0.2905 0.0479 94.72)", line: "oklch(0.7749 0.1392 93.24)" } },
  padding: { light: { ink: "oklch(0.463 0.1208 146.6)", tint: "oklch(0.9497 0.0225 151.65)", line: "oklch(0.5616 0.1367 148.39)" }, dark: { ink: "oklch(0.7972 0.116 150.06)", tint: "oklch(0.2796 0.0535 149.65)", line: "oklch(0.6937 0.1459 149.47)" } },
  gap: { light: { ink: "oklch(0.4649 0.1804 296.23)", tint: "oklch(0.942 0.0264 302.58)", line: "oklch(0.5437 0.19 295.02)" }, dark: { ink: "oklch(0.7837 0.1111 300.56)", tint: "oklch(0.2569 0.07 298.34)", line: "oklch(0.6851 0.1571 297.01)" } },
  text: { light: { ink: "oklch(0.481 0.1674 357.09)", tint: "oklch(0.9465 0.0247 348.51)", line: "oklch(0.5606 0.1908 353.09)" }, dark: { ink: "oklch(0.7908 0.1144 349.31)", tint: "oklch(0.2598 0.0641 350.46)", line: "oklch(0.6746 0.1684 353.29)" } },
  radius: { light: { ink: "oklch(0.4602 0.0757 194.84)", tint: "oklch(0.9471 0.02 196.82)", line: "oklch(0.5443 0.0899 193.84)" }, dark: { ink: "oklch(0.8067 0.094 195.45)", tint: "oklch(0.2817 0.0372 195.25)", line: "oklch(0.6921 0.1046 195.01)" } },
};

/** The name chip (`pick.tsx`): white on the light board's blue, on both boards. */
export const CHIP = { ink: "oklch(1 0 0)", ground: HUES.bounds.light.line } as const;

/** The custom properties a board's drawings read their colours from: `--hue-bounds-ink`, …, `--chip-ground`. */
export function hueProperties(theme: Theme): CSSProperties {
  const properties: Record<string, string> = { "--chip-ink": CHIP.ink, "--chip-ground": CHIP.ground };
  for (const [hue, themes] of Object.entries(HUES)) {
    for (const [shade, value] of Object.entries(themes[theme])) properties[`--hue-${hue}-${shade}`] = value;
  }
  return properties as CSSProperties;
}

/** A label's colours, `labels.css`'s `--label-ink`, `--label-tint` and `--label-line`: its hue's shades, as the board sets them. */
const hueOf = (hue: Hue): CSSProperties =>
  ({ "--label-ink": `var(--hue-${hue}-ink)`, "--label-tint": `var(--hue-${hue}-tint)`, "--label-line": `var(--hue-${hue}-line)` }) as CSSProperties;

/** CSS px as a label writes it: no unit, one decimal at most, zeros left off (`120`, `17.5`). */
export function px(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  return String(rounded === 0 ? 0 : rounded);
}

/** A box over a board, in px from its drawing layer's top left. */
export type Rect = { top: number; left: number; width: number; height: number };

/** A label's size, or the room a layer has. */
export type Size = { width: number; height: number };

/**
 * A place a label may sit: its top left, and the axis it may slide along while it collides,
 * between `from` and `to` (the least and most that coordinate may be); `away` where it is away
 * from the point its label marks, a leader joining them (Spacing's, off a band too thin for it).
 */
export type Place = { top: number; left: number; slide: "x" | "y"; from: number; to: number; away?: true };

/** The room between a label and the edge it labels. */
const GAP = 4;

/** Under `box`, centred on it, sliding along its bottom edge as long as it stays beside it. */
export const under = (box: Rect, size: Size): Place => ({
  top: box.top + box.height + GAP,
  left: box.left + (box.width - size.width) / 2,
  slide: "x",
  from: box.left - size.width + 1,
  to: box.left + box.width - 1,
});

/**
 * Under `box`, or over it where `row` is negative, centred on it and held there: `row` 0 the first
 * line under it, 1 the next, and -1 the first over it. For labels that stack, rather than slide
 * beside one another.
 */
export const stacked = (box: Rect, size: Size, row: number): Place => {
  const place = under(box, size);
  const top = row < 0 ? box.top + row * (size.height + GAP) : place.top + row * (size.height + GAP);
  return { ...place, top, from: place.left, to: place.left };
};

/** Over `box`, centred on it, sliding along its top edge. */
export const over = (box: Rect, size: Size): Place => ({ ...under(box, size), top: box.top - GAP - size.height });

/** Centred in `band`, sliding along it (Spacing's, in each band). */
export const centred = (band: Rect, size: Size): Place => {
  const across = band.width >= band.height;
  return across
    ? { top: band.top + (band.height - size.height) / 2, left: band.left + (band.width - size.width) / 2, slide: "x", from: band.left, to: band.left + band.width - size.width }
    : { top: band.top + (band.height - size.height) / 2, left: band.left + (band.width - size.width) / 2, slide: "y", from: band.top, to: band.top + band.height - size.height };
};

/** On the trailing side of `line`, centred on it, sliding down past it (Text's, on its first line). */
export const trailing = (line: Rect, size: Size): Place => ({
  top: line.top + (line.height - size.height) / 2,
  left: line.left + line.width + GAP,
  slide: "y",
  from: line.top - size.height + 1,
  to: line.top + line.height - 1,
});

/** A corner of a box. */
export type Corner = "top-left" | "top-right" | "bottom-right" | "bottom-left";

/** Just outside `corner` of `box`, sliding along the edge it is over or under (Radius', at each corner). */
export const outside = (box: Rect, corner: Corner, size: Size): Place => {
  const top = corner.startsWith("top") ? box.top - GAP - size.height : box.top + box.height + GAP;
  const left = corner.endsWith("left") ? box.left - size.width / 2 : box.left + box.width - size.width / 2;
  return { top, left, slide: "x", from: box.left - size.width + 1, to: box.left + box.width - 1 };
};

/** Beside `corner` of `box`, outside its side edge and level with it, sliding along that edge (Radius', where over or under its corner is taken). */
export const beside = (box: Rect, corner: Corner, size: Size): Place => ({
  top: corner.startsWith("top") ? box.top : box.top + box.height - size.height,
  left: corner.endsWith("left") ? box.left - GAP - size.width : box.left + box.width + GAP,
  slide: "y",
  from: box.top - size.height + 1,
  to: box.top + box.height - 1,
});

/** Where a label is drawn: as a pill, or collapsed to a numbered dot; `away` at a place away from its anchor. */
export type Placed = { rect: Rect; dot?: number; away?: true };

/** A dot's size: a circle a digit or two fits in. */
export const DOT = 16;

/** How far a label slides at a time, looking for room. */
const STEP = 4;

/** Whether two boxes overlap, with a pixel between them counted as overlap. */
const overlaps = (a: Rect, b: Rect): boolean => a.left < b.left + b.width + 1 && b.left < a.left + a.width + 1 && a.top < b.top + b.height + 1 && b.top < a.top + a.height + 1;

/**
 * The coordinates a place's slide tries, nearest first, inside its range and the room. A range
 * wholly outside the room (a part scrolled past the board's edge) leaves one try: in the room, at
 * its edge nearest the part.
 */
function slides(start: number, from: number, to: number, least: number, most: number): number[] {
  if (most < least) return [];
  const low = Math.max(from, least);
  const high = Math.min(to, most);
  if (low > high) return [Math.min(Math.max(start, least), most)];
  const first = Math.min(Math.max(start, low), high);
  const tries = [first];
  for (let step = STEP; first - step >= low || first + step <= high; step += STEP) {
    if (first + step <= high) tries.push(first + step);
    if (first - step >= low) tries.push(first - step);
  }
  return tries;
}

/**
 * Where each label goes, in order: at its first place that fits in `room` and collides with no
 * label before it nor anything in `avoid` (a name chip), slid along that place's edge until it
 * does; else collapsed to a dot at its first place, numbered from 1 in order, away where that
 * place is, for its leader. A place whose
 * other axis leaves the room (under a box at the board's foot) is passed over.
 */
export function placeLabels(labels: readonly { size: Size; places: readonly Place[] }[], room: Size, avoid: readonly Rect[] = []): Placed[] {
  const taken: Rect[] = [...avoid];
  let dots = 0;
  return labels.map(({ size, places }) => {
    for (const place of places) {
      const across = place.slide === "x";
      const fixed = across ? place.top : place.left;
      if (fixed < 0 || fixed + (across ? size.height : size.width) > (across ? room.height : room.width)) continue;
      const most = across ? room.width - size.width : room.height - size.height;
      for (const along of slides(across ? place.left : place.top, place.from, place.to, 0, most)) {
        const rect = across ? { top: fixed, left: along, ...size } : { top: along, left: fixed, ...size };
        if (taken.some((other) => overlaps(rect, other))) continue;
        taken.push(rect);
        return place.away ? { rect, away: true } : { rect };
      }
    }
    const first = places[0];
    const centre = first ? { top: first.top + size.height / 2, left: first.left + size.width / 2 } : { top: 0, left: 0 };
    const clamp = (value: number, most: number) => Math.min(Math.max(value - DOT / 2, 0), Math.max(most - DOT, 0));
    const dot = { rect: { top: clamp(centre.top, room.height), left: clamp(centre.left, room.width), width: DOT, height: DOT }, dot: (dots += 1) };
    return first?.away ? { ...dot, away: true } : dot;
  });
}

/** A label a tool draws: its hue, its words, and its places for a label of a given size. */
export type Label = {
  id: string;
  hue: Hue;
  /** Its value, as the tool reads it off the board: `120 × 28`. */
  text: string;
  places(size: Size): readonly Place[];
  /**
   * The CSS properties its value measures, as `getComputedStyle` names them, in its value's order:
   * `["width", "height"]` for Bounds' `W × H`. Once read, the pill adds the tokens they are written in.
   */
  properties?: readonly string[];
  /**
   * What a read part's pill adds, where it isn't the tokens of its properties: Text's type role
   * (`control`), not each of its values' formulas. Undefined adds nothing. Its `properties` still
   * name what it measures.
   */
  tokens?(reading: Reading): PillWords | undefined;
  /** The band it marks, over the board: drawn at a place away from it, a leader joins them (a band too thin for its pill). */
  anchor?: Rect;
};

/** A label collapsed to a dot: its number, and the properties its label measures, which name its row in the Part panel. */
export type Dot = { number: number; properties: readonly string[] };

/**
 * Where in `band` a leader to `rect` starts: in the middle of its thickness, and along it as near
 * the rect's own middle as it goes, so a leader runs straight wherever it can.
 */
export function leaderStart(band: Rect, rect: Rect): { top: number; left: number } {
  const along = (start: number, length: number, middle: number) => Math.min(Math.max(middle, start), start + length);
  return band.width >= band.height
    ? { top: band.top + band.height / 2, left: along(band.left, band.width, rect.left + rect.width / 2) }
    : { top: along(band.top, band.height, rect.top + rect.height / 2), left: band.left + band.width / 2 };
}

/**
 * The leader from `anchor` to the nearest point of `rect`: where it starts, how long it is and its
 * angle, in radians from the x axis. None where the anchor is in the rect or a pixel from it.
 */
export function leaderOf(anchor: { top: number; left: number }, rect: Rect): { top: number; left: number; length: number; angle: number } | undefined {
  const x = Math.min(Math.max(anchor.left, rect.left), rect.left + rect.width);
  const y = Math.min(Math.max(anchor.top, rect.top), rect.top + rect.height);
  const length = Math.hypot(x - anchor.left, y - anchor.top);
  return length < 2 ? undefined : { top: anchor.top, left: anchor.left, length, angle: Math.atan2(y - anchor.top, x - anchor.left) };
}

/** A label's words as drawn: its value, and for a part that is read, the tokens of the properties it names, in pieces and as one line, and whether they are all literals. */
export function labelWords(label: Label, reading: Reading | undefined): { text: string; segments: readonly Segment[]; literal: boolean } {
  const tokens = !reading ? undefined : label.tokens ? label.tokens(reading) : label.properties ? pillTokens(reading, label.properties) : undefined;
  const segments = tokens ? [{ text: `${label.text} · ` }, ...tokens.segments] : [{ text: label.text }];
  return { text: segmentsText(segments), segments, literal: tokens?.literal ?? false };
}

/** Hears where the labels drawn inside it sit, as that changes, and none as they go: another part's chip keeps clear of them (`pick.tsx`). */
export const LabelsPlaced = createContext<((rects: readonly Rect[]) => void) | undefined>(undefined);

/** A pill's size before it is measured: its mono's advance at 11px, its padding and its border. */
export const estimate = (text: string): Size => ({ width: Math.ceil(text.length * 6.6) + 14, height: 18 });

/**
 * A tool's labels over a board, in `room`, the drawing layer's size, clear of `avoid`. Each is
 * placed by its estimated size, then by its own once drawn: measured before the page paints.
 * With `reading`, its part's, each label adds the tokens of the properties it names.
 * `onDots` hears which labels are dots as that changes, and none as the labels go.
 */
export function Labels({ labels, room, avoid, reading, onDots }: { labels: readonly Label[]; room: Size; avoid?: readonly Rect[]; reading?: Reading; onDots?(dots: readonly Dot[]): void }) {
  const drawn = useRef(new Map<string, HTMLElement>());
  // Sizes measured, by label and words: a label whose words change is measured again.
  const [sizes, setSizes] = useState<ReadonlyMap<string, Size>>(new Map());
  const words = labels.map((label) => labelWords(label, reading));
  const keyOf = (label: Label, at: number) => `${label.id}\n${words[at]?.text}`;
  const sized = labels.map((label, at) => sizes.get(keyOf(label, at)) ?? estimate(words[at]?.text ?? label.text));
  const placed = placeLabels(
    labels.map((label, at) => ({ size: sized[at] as Size, places: label.places(sized[at] as Size) })),
    room,
    avoid,
  );
  useLayoutEffect(() => {
    let next: Map<string, Size> | undefined;
    labels.forEach((label, at) => {
      const element = drawn.current.get(label.id);
      // A dot holds a number, not the label's words: what it measures isn't the pill's size.
      if (!element || placed[at]?.dot !== undefined) return;
      const size = { width: element.offsetWidth, height: element.offsetHeight };
      const known = sizes.get(keyOf(label, at));
      if (size.width === 0 || (known && known.width === size.width && known.height === size.height)) return;
      next ??= new Map(sizes);
      next.set(keyOf(label, at), size);
    });
    if (next) setSizes(next);
  });
  // The dots, said as they change; none once the labels go.
  const dots: Dot[] = labels.flatMap((label, at) => {
    const number = placed[at]?.dot;
    return number === undefined ? [] : [{ number, properties: label.properties ?? [] }];
  });
  const dotsKey = JSON.stringify(dots);
  const sayDots = useEffectEvent(() => onDots?.(dots));
  useLayoutEffect(() => {
    if (!onDots) return;
    sayDots();
    return () => onDots([]);
  }, [onDots, dotsKey]);
  const onPlaced = useContext(LabelsPlaced);
  const rectsKey = JSON.stringify(placed.map(({ rect }) => rect));
  const sayPlaced = useEffectEvent(() => onPlaced?.(placed.map(({ rect }) => rect)));
  useLayoutEffect(() => {
    if (!onPlaced) return;
    sayPlaced();
    return () => onPlaced([]);
  }, [onPlaced, rectsKey]);
  // The leaders first, so none is drawn over a pill it passes.
  return (
    <>
      {labels.map((label, at) => {
        const where = placed[at] as Placed;
        const leader = label.anchor && where.away && leaderOf(leaderStart(label.anchor, where.rect), where.rect);
        return (
          leader && (
            <span
              key={label.id}
              className="wb-label-leader"
              data-hue={label.hue}
              style={{ top: leader.top, left: leader.left, width: leader.length, rotate: `${leader.angle}rad`, ...hueOf(label.hue) }}
            />
          )
        );
      })}
      {labels.map((label, at) => {
        const where = placed[at] as Placed;
        return (
          <span
            key={label.id}
            ref={(element) => {
              if (element) drawn.current.set(label.id, element);
              else drawn.current.delete(label.id);
            }}
            className="wb-label"
            data-hue={label.hue}
            data-dot={where.dot === undefined ? undefined : ""}
            data-literal={words[at]?.literal ? "" : undefined}
            style={{ top: where.rect.top, left: where.rect.left, ...hueOf(label.hue) }}
          >
            {where.dot ??
              words[at]?.segments.map((segment, index) =>
                segment.token === undefined ? (
                  segment.text
                ) : (
                  // A piece is where it is written: its index is its key.
                  <span key={index} className="wb-label-token">
                    {segment.text}
                  </span>
                ),
              )}
          </span>
        );
      })}
    </>
  );
}
