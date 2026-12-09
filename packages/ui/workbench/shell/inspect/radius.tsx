// Radius (the inspect plan's slice 7; its tickets 05, point 10, and 06, points 1 and 6): a part's
// rounded corners. Only a rounded part draws it; any other part pointed at or pinned under Radius
// keeps its outline and chip alone.
//
// Each rounded corner gets an arc, the curve its corner is drawn in, at the radius the browser
// draws (corners too big for their box are scaled down together, as CSS does: a pill's 999 is
// half its height). One pill when every corner is rounded alike, else one per rounded corner;
// each just outside its corner. A pill says the radius as written, in the component's own px
// whatever the zoom (`8`, `8/4` for an elliptical corner); a pill radius, 999, reads `pill`. A
// pinned part's pill adds its token (`8 · radius-md`, `pill · radius-full`). Its border is
// Spacing's and the Part panel's.

import { type Corner, type Label, Labels, outside, type Place, px, type Rect, type Size } from "./labels.js";
import type { Reading } from "./rows.js";

/** The corners, clockwise from the top left. */
export const CORNERS: readonly Corner[] = ["top-left", "top-right", "bottom-right", "bottom-left"];

/** The CSS property a corner's radius is written in: `border-top-left-radius`. */
export const cornerProperty = (corner: Corner): string => `border-${corner}-radius`;

/** A corner's radius in the component's px, across and down; 0 for a square corner. */
export type Radius = { x: number; y: number };

/** A pill radius, `radius-full`: anything as big draws half the box's short side. */
const PILL = 999;

/** A computed radius, `8px`, `8px 4px` or `50%`, in px for a box of `size`. */
function radiusOf(value: string, size: Size): Radius {
  const [x = "0", y = x] = value.trim().split(/\s+/);
  const length = (one: string, side: number) => (one.endsWith("%") ? (Number.parseFloat(one) / 100) * side : Number.parseFloat(one)) || 0;
  return { x: length(x, size.width), y: length(y, size.height) };
}

/** The radius of each corner of `element`, whose box is `size` in its own px, as written. */
export function radiiOf(element: Element, size: Size): Record<Corner, Radius> {
  const style = getComputedStyle(element);
  return Object.fromEntries(CORNERS.map((corner) => [corner, radiusOf(style.getPropertyValue(cornerProperty(corner)), size)])) as Record<Corner, Radius>;
}

/** Whether a corner is rounded. */
const rounded = ({ x, y }: Radius): boolean => x > 0 && y > 0;

/**
 * How much the browser scales every radius down by, so that no two on one side overlap (CSS
 * Backgrounds, 5.5): 1 where they fit; a pill's 999 on a 28px box, 14/999.
 */
export function drawnShare(radii: Record<Corner, Radius>, size: Size): number {
  const sides = [
    [size.width, radii["top-left"].x + radii["top-right"].x],
    [size.width, radii["bottom-left"].x + radii["bottom-right"].x],
    [size.height, radii["top-left"].y + radii["bottom-left"].y],
    [size.height, radii["top-right"].y + radii["bottom-right"].y],
  ] as const;
  return Math.min(1, ...sides.filter(([, sum]) => sum > 0).map(([side, sum]) => side / sum));
}

/** A corner's radius as a pill writes it: `8`, `8/4` where it isn't round, `pill` for 999. */
export function radiusWords({ x, y }: Radius): string {
  if (x >= PILL && y >= PILL) return "pill";
  return px(x) === px(y) ? px(x) : `${px(x)}/${px(y)}`;
}

/** Where a corner's arc is drawn over the board, of size `arc`, inside `box`'s corner. */
const arcAt = (box: Rect, corner: Corner, arc: Size): Rect => ({
  top: corner.startsWith("top") ? box.top : box.top + box.height - arc.height,
  left: corner.endsWith("left") ? box.left : box.left + box.width - arc.width,
  ...arc,
});

/** The room between a pill and the corner it labels. */
const GAP = 4;

/** Beside `corner` of `box`, outside its side edge and level with it, sliding along that edge: where a corner's pill goes when over or under it is taken (by the name chip). */
const beside = (box: Rect, corner: Corner, size: Size): Place => ({
  top: corner.startsWith("top") ? box.top : box.top + box.height - size.height,
  left: corner.endsWith("left") ? box.left - GAP - size.width : box.left + box.width + GAP,
  slide: "y",
  from: box.top - size.height + 1,
  to: box.top + box.height - 1,
});

/**
 * The pills a part's radii are written on: one, outside its top right corner first, where every
 * corner is rounded alike; else one a rounded corner, outside it, over or under it first, else
 * beside it.
 */
export function radiusLabels(radii: Record<Corner, Radius>, box: Rect): Label[] {
  const shown = CORNERS.filter((corner) => rounded(radii[corner]));
  const words = shown.map((corner) => radiusWords(radii[corner]));
  if (shown.length === CORNERS.length && words.every((each) => each === words[0])) {
    const order: readonly Corner[] = ["top-right", "bottom-right", "bottom-left", "top-left"];
    return [{ id: "radius", hue: "radius", text: words[0] as string, properties: CORNERS.map(cornerProperty), places: (size) => order.map((corner) => outside(box, corner, size)) }];
  }
  return shown.map((corner, at) => ({ id: corner, hue: "radius", text: words[at] as string, properties: [cornerProperty(corner)], places: (size) => [outside(box, corner, size), beside(box, corner, size)] }));
}

/**
 * Radius' drawing of `element` at `box` over a board's drawing layer of size `room`, clear of
 * `avoid` (its name chip); with `reading`, the pinned part's. Nothing for a part with no rounded
 * corner. Its radii are read as it draws: it draws again whenever its outline is measured again.
 */
export function RadiusDrawing({ element, box, room, scale, avoid, reading }: { element: Element; box: Rect; room: Size; scale: number; avoid: readonly Rect[]; reading?: Reading }) {
  const size = { width: box.width / scale, height: box.height / scale };
  const radii = radiiOf(element, size);
  const shown = CORNERS.filter((corner) => rounded(radii[corner]));
  if (shown.length === 0) return null;
  const share = drawnShare(radii, size) * scale;
  return (
    <>
      {shown.map((corner) => {
        const arc = arcAt(box, corner, { width: radii[corner].x * share, height: radii[corner].y * share });
        return <div key={corner} className="wb-radius-arc" data-corner={corner} style={{ top: arc.top, left: arc.left, width: arc.width, height: arc.height }} />;
      })}
      <Labels labels={radiusLabels(radii, box)} room={room} avoid={avoid} reading={reading} />
    </>
  );
}
