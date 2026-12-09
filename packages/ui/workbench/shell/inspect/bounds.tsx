// Bounds (the inspect plan's slice 4; its ticket 05, point 7): a part's box. Its outline in
// Bounds' blue is the pick's own (`pick.tsx`); Bounds adds a `W × H` pill under the box (over it
// where there is no room under), and faint guides through its four edges across the board. The
// values are raw, in the component's own px, whatever the zoom: what is drawn, read back. The pill
// names the width and the height it measures, so a pinned part's adds their tokens (labels.tsx).

import { type Dot, Labels, px, type Rect, type Size, over, under } from "./labels.js";
import type { Reading } from "./rows.js";

/** The words of a part's Bounds pill, from its `box` as drawn at `scale`: `120 × 28`. */
export const boundsText = (box: Size, scale: number): string => `${px(box.width / scale)} × ${px(box.height / scale)}`;

/** Bounds' drawing of the part at `box` over a board's drawing layer of size `room`, clear of `avoid` (its name chip); with `reading`, the pinned part's. `onDots` hears whether its pill is a dot. */
export function BoundsDrawing({ box, room, scale, avoid, reading, onDots }: { box: Rect; room: Size; scale: number; avoid: readonly Rect[]; reading?: Reading; onDots?(dots: readonly Dot[]): void }) {
  return (
    <>
      <div className="wb-bounds-guide" data-axis="x" style={{ top: box.top }} />
      <div className="wb-bounds-guide" data-axis="x" style={{ top: box.top + box.height - 1 }} />
      <div className="wb-bounds-guide" data-axis="y" style={{ left: box.left }} />
      <div className="wb-bounds-guide" data-axis="y" style={{ left: box.left + box.width - 1 }} />
      <Labels
        labels={[{ id: "size", hue: "bounds", text: boundsText(box, scale), properties: ["width", "height"], places: (size) => [under(box, size), over(box, size)] }]}
        room={room}
        avoid={avoid}
        reading={reading}
        onDots={onDots}
      />
    </>
  );
}
