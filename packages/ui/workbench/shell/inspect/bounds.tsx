// Bounds (the inspect plan's slice 4; its ticket 05, point 7): a part's box. Its outline in
// Bounds' blue is the pick's own (`pick.tsx`); Bounds adds a `W × H` pill under the box (over it
// where there is no room under), and faint guides through its four edges across the board. The
// values are raw, in the component's own px, whatever the zoom: what is drawn, read back.

import { Labels, px, type Rect, type Size, over, under } from "./labels.js";

/**
 * The words of a part's Bounds pill, from its `box` as drawn at `scale`: `120 × 28`. The tokens
 * behind them come with the Part panel (slice 5b).
 */
export const boundsText = (box: Size, scale: number): string => `${px(box.width / scale)} × ${px(box.height / scale)}`;

/** Bounds' drawing of the part at `box` over a board's drawing layer of size `room`, clear of `avoid` (its name chip). */
export function BoundsDrawing({ box, room, scale, avoid }: { box: Rect; room: Size; scale: number; avoid: readonly Rect[] }) {
  return (
    <>
      <div className="wb-bounds-guide" data-axis="x" style={{ top: box.top }} />
      <div className="wb-bounds-guide" data-axis="x" style={{ top: box.top + box.height - 1 }} />
      <div className="wb-bounds-guide" data-axis="y" style={{ left: box.left }} />
      <div className="wb-bounds-guide" data-axis="y" style={{ left: box.left + box.width - 1 }} />
      <Labels labels={[{ id: "size", hue: "bounds", text: boundsText(box, scale), places: (size) => [under(box, size), over(box, size)] }]} room={room} avoid={avoid} />
    </>
  );
}
