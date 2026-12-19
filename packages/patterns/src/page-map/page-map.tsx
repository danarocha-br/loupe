// PageMap (ADR 0003, ADR 0006, DESIGN.md "On this page"): every component on screen as a
// block where it sits, fit into a dotted card, always shown in the list's flow, under the
// start's tiles and over "On this page" (the view places it there): the component pointed at
// lights in its hue, and the rows are its legend. Point to find, click to inspect. Nothing is
// drawn while nothing has a box (an Instance that isn't mounted, or a page with no layout),
// not even an empty card.
//
// It draws the boxes the view measured on the page (`boxes`) and the words `panelView()`
// decided, and reads neither the page nor the runtime: pointing and choosing go out
// through its callbacks. See page-map.md.

import { RovingButton, RovingGroup, Tooltip } from "@loupe/ui";
import type { CSSProperties } from "react";
import type { GroupItem, ListWords } from "../view.js";

/** An Instance's box on the page, in the window's pixels. */
export type MapBox = { left: number; top: number; width: number; height: number };

export type PageMapProps = {
  groups: readonly GroupItem[];
  /** Each mounted Instance's box on the page, by id: one that has none isn't drawn. */
  boxes: ReadonlyMap<string, MapBox>;
  /** The component pointed at, here or on its row: its blocks light in its hue, the rest stay unlit. */
  lit: string | null;
  words: Pick<ListWords, "onPage">;
  /** The app's language, for what an Instance shows on screen. */
  nameLang?: string;
  /** A block pointed at or focused, its component; null as it is left. */
  onPoint(group: GroupItem | null): void;
  /** A block pressed: inspect its Instance. */
  onSelect(id: string): void;
};

/** Whether the box `inner` lies within `outer`, edges included, to half a pixel: a measured box flush with an edge can come out a hair past it. */
function holds(outer: MapBox, inner: MapBox): boolean {
  const slack = 0.5;
  return (
    inner.left >= outer.left - slack &&
    inner.top >= outer.top - slack &&
    inner.left + inner.width <= outer.left + outer.width + slack &&
    inner.top + inner.height <= outer.top + outer.height + slack
  );
}

/**
 * How a block is drawn follows its size on the map, in shares of the page's height: the map is at
 * most 92px tall inside its card, so these are at most 6.4px, 3.5px and 23px there. A small block
 * (its shorter side) takes the smaller corner; a tiny one (its longer side) is drawn at about its
 * 3px minimum, too small to show what it holds; a long one (its longer side) is never a mark.
 */
const SMALL = 0.07;
const TINY = 0.038;
const LONG = 0.25;
/** A block whose child covers this much of it is that child's wrapper: they are drawn as one, not as one holding the other. */
const WRAPS = 0.98;

/**
 * The blocks are one Tab stop (a roving tabindex, ADR 0006), not one each: the list below is
 * what Tab goes through, and the map is a shortcut into it. They are a RovingGroup's buttons,
 * drawn in the order a page reads, so the arrow keys move between them in that order, Home
 * and End to the ends, and a focused block keeps focus as the page's layout moves it. A block
 * takes focus with the same effect as the pointer on it: its component's row lights and the
 * page outlines it. Each block is named for the Instance it stands for, so a screen reader
 * tells five Buttons apart.
 */
export function PageMap({ groups, boxes, lit, words, nameLang, onPoint, onSelect }: PageMapProps) {
  const blocks = groups.flatMap((group) =>
    group.instances.flatMap((item) => {
      const box = boxes.get(item.id);
      return item.block && box ? [{ id: item.id, group, box, name: item.block }] : [];
    }),
  );
  if (blocks.length === 0) return null;
  // The page's shape: as far right and down as its Instances reach, with the margin before the first kept on the far side too.
  const all = blocks.map((b) => b.box);
  const minLeft = Math.max(0, Math.min(...all.map((b) => b.left)));
  const minTop = Math.max(0, Math.min(...all.map((b) => b.top)));
  const pageWidth = Math.max(...all.map((b) => b.left + b.width)) + minLeft;
  const pageHeight = Math.max(...all.map((b) => b.top + b.height)) + minTop;
  // Above the blocks larger than it, so a small block inside a large one stays on top to be pointed at. The
  // map is a stacking context of its own (page-map.css), so these ranks never reach what overlays it.
  // Among blocks of one size, the lit ones are on top: components that render one element share its
  // box, and an unlit block's fill there is opaque, so one over a lit block would hide it.
  const isLit = (b: (typeof blocks)[number]) => b.group.component === lit;
  const area = (b: (typeof blocks)[number]) => b.box.width * b.box.height;
  const stack = new Map([...blocks].sort((a, b) => area(b) - area(a) || Number(isLit(a)) - Number(isLit(b))).map((b, at) => [b.id, at + 1]));
  // What a page is made of reads from two tones: a mark, small, short and holding nothing (an icon, a
  // badge, a button), is drawn dark; whatever holds it, and a large or a long block of its own, soft. A
  // tiny one is a mark whatever it holds, and what it holds is drawn only while lit.
  const short = ({ box }: (typeof blocks)[number]) => Math.min(box.width, box.height) / pageHeight;
  const long = ({ box }: (typeof blocks)[number]) => Math.max(box.width, box.height) / pageHeight;
  const within = (inner: (typeof blocks)[number], outer: (typeof blocks)[number]) => area(inner) < area(outer) * WRAPS && holds(outer.box, inner.box);
  const brief = blocks.filter((b) => short(b) <= SMALL && long(b) <= LONG);
  const tiny = brief.filter((b) => long(b) <= TINY);
  const marks = new Set(brief.filter((b) => long(b) <= TINY || !brief.some((inner) => within(inner, b))).map((b) => b.id));
  const markOf = (b: (typeof blocks)[number]) => (!marks.has(b.id) ? undefined : tiny.some((outer) => within(b, outer)) ? "inside" : "");
  // A smaller block inside a lit one is stacked over it, so unlit it lets the hue under it show: its
  // fill would hide the hue of a wrapper its children nearly fill.
  const litBlocks = blocks.filter(isLit);
  const overLit = (b: (typeof blocks)[number]) => !isLit(b) && litBlocks.some((outer) => area(b) < area(outer) && holds(outer.box, b.box));
  // Drawn in the order a page reads, as the arrow keys go: a screen reader's virtual cursor
  // reads the blocks in the DOM's order, and the stacking is `z-index`'s.
  blocks.sort((a, b) => a.box.top - b.box.top || a.box.left - b.box.left);
  return (
    <RovingGroup data-page-map="" label={words.onPage.map} data-lit={lit ? "" : undefined} onMouseLeave={() => onPoint(null)}>
      {/* The page's shape, fit into the card: blocks sit at their place in it. */}
      <div data-map-fit="" style={{ "--ratio": pageWidth / pageHeight } as CSSProperties}>
        {blocks.map((b) => (
          // Its group's words ("Button ×7"), on hover and on keyboard focus as the arrows reach it.
          <Tooltip key={`${b.group.component}:${b.id}`} words={b.group.mapTitle}>
            <RovingButton
              value={b.id}
              // The Instance it stands for: what a view finds it by again, its words being the app's, which change.
              data-map-block={b.id}
              data-hue={b.group.hue}
              data-lit={isLit(b) ? "" : undefined}
              data-over-lit={overLit(b) ? "" : undefined}
              data-map-small={short(b) <= SMALL ? "" : undefined}
              data-map-mark={markOf(b)}
              style={{ left: `${(b.box.left / pageWidth) * 100}%`, top: `${(b.box.top / pageHeight) * 100}%`, width: `${(b.box.width / pageWidth) * 100}%`, height: `${(b.box.height / pageHeight) * 100}%`, zIndex: stack.get(b.id) }}
              onMouseOver={() => onPoint(b.group)}
              onFocus={() => onPoint(b.group)}
              onBlur={() => onPoint(null)}
              onClick={() => onSelect(b.id)}
            >
              {/* Its name is its content, not an `aria-label`, so the app's words keep the app's language. */}
              <span data-map-name="">
                {b.name.lead}
                <span dir="auto" lang={b.name.own ? nameLang : undefined}>
                  {b.name.who}
                </span>
              </span>
            </RovingButton>
          </Tooltip>
        ))}
      </div>
    </RovingGroup>
  );
}
