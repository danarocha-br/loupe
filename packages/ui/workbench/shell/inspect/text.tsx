// Text (the inspect plan's slice 7; its tickets 05, point 9, and 06, points 1, 3 and 6): a part's
// own text, line by line. Only a part with text of its own draws it: text in the part's box that
// no part inside it draws (a CollapsibleTrigger's "Details", not its Button's "Go"); any other part
// pointed at or pinned under Text keeps its outline and chip alone.
//
// Each line of that text gets its line-height band, the box the line's text takes with its
// leading, and its baseline. One pill, under the part as every tool's is, clear of what stands
// beside it, else over it or past its trailing edge, says the type it is set in: size / line height
// · weight (`13/18 · 500`), the tracking where it isn't zero (`· tracking 0.5`), in the
// component's own px whatever the zoom. A read part's pill adds the type role its values come
// from (`13/18 · 500 · control`), from its trace; family and colour are the Part panel's.
//
// The lines are the text's own fragments as the browser laid them out (a range's client rects),
// joined where they share a line. A band is centred on its line's text, as CSS lays the leading
// half above and half below; the baseline sits the font's ascent under the text's top, in the
// share of its height the font's own metrics give.

import { type Dot, Labels, over, px, type Rect, type Size, trailing, under } from "./labels.js";
import type { Part } from "./parts.js";
import { type PillWords, pillTokens, type Reading, tokenName } from "./rows.js";

/** The text nodes a part draws itself: in its box, outside every part inside it, and not blank. */
export function ownText(part: Part): Text[] {
  const inside = new Set(part.children.map((child) => child.element));
  const walker = document.createTreeWalker(part.element, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
    acceptNode: (node) => {
      if (inside.has(node as Element)) return NodeFilter.FILTER_REJECT;
      return node.nodeType === Node.TEXT_NODE && node.textContent?.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
    },
  });
  const texts: Text[] = [];
  for (let node = walker.nextNode(); node; node = walker.nextNode()) texts.push(node as Text);
  return texts;
}

/** One line of a part's own text, over its board: its band, its baseline, and the element whose type it is set in. */
export type TextLine = { band: Rect; baseline: number; element: Element };

/** A font's ascent, as a share of its ascent and descent: how far down the text's box its baseline is. */
const ascentShares = new Map<string, number>();

/** The ascent's share for `style`'s font, from its metrics; 0.8 where there are none to read (jsdom). */
function ascentShare(style: CSSStyleDeclaration): number {
  const font = style.font || `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  const known = ascentShares.get(font);
  if (known !== undefined) return known;
  let share = 0.8;
  // An offscreen canvas: jsdom has none, where a page's canvas would only say it isn't implemented.
  if (typeof OffscreenCanvas !== "undefined") {
    const context = new OffscreenCanvas(1, 1).getContext("2d");
    if (context) {
      context.font = font;
      const metrics = context.measureText("Hg");
      const height = metrics.fontBoundingBoxAscent + metrics.fontBoundingBoxDescent;
      if (height > 0) share = metrics.fontBoundingBoxAscent / height;
    }
  }
  // Kept once the page's fonts have loaded: before, a fallback's metrics may stand in.
  if (document.fonts?.status !== "loading") ascentShares.set(font, share);
  return share;
}

/** A line height in the component's px, from its computed value; `normal`'s is the text's own height. */
const lineHeightOf = (style: CSSStyleDeclaration, textHeight: number): number => {
  const value = Number.parseFloat(style.lineHeight);
  return Number.isFinite(value) && style.lineHeight.endsWith("px") ? value : textHeight;
};

/**
 * The lines of `texts` as drawn, top to bottom, in px over the board from `origin`, the drawing
 * layer's top left in the page; `scale`, the zoom, magnifies a line height as it does the text.
 * A fragment joins a line its middle is within; a line takes its first fragment's type.
 */
export function textLines(texts: readonly Text[], origin: { top: number; left: number }, scale: number): TextLine[] {
  type Fragment = { top: number; bottom: number; left: number; right: number; element: Element };
  const fragments: Fragment[] = [];
  for (const text of texts) {
    const element = text.parentElement;
    if (!element) continue;
    const range = document.createRange();
    range.selectNodeContents(text);
    for (const rect of range.getClientRects?.() ?? []) {
      // Text clipped to a pixel, for screen readers alone, draws no line.
      if (rect.width > 1 && rect.height > 1) fragments.push({ top: rect.top, bottom: rect.bottom, left: rect.left, right: rect.right, element });
    }
  }
  const lines: Fragment[] = [];
  for (const fragment of fragments.sort((a, b) => a.top - b.top || a.left - b.left)) {
    const middle = (fragment.top + fragment.bottom) / 2;
    const line = lines.find((each) => middle >= each.top && middle <= each.bottom);
    if (!line) {
      lines.push({ ...fragment });
      continue;
    }
    line.top = Math.min(line.top, fragment.top);
    line.bottom = Math.max(line.bottom, fragment.bottom);
    line.left = Math.min(line.left, fragment.left);
    line.right = Math.max(line.right, fragment.right);
  }
  return lines.map((line) => {
    const style = getComputedStyle(line.element);
    const textHeight = line.bottom - line.top;
    const height = lineHeightOf(style, textHeight / scale) * scale;
    const middle = (line.top + line.bottom) / 2 - origin.top;
    return {
      band: { top: middle - height / 2, left: line.left - origin.left, width: line.right - line.left, height },
      baseline: line.top - origin.top + textHeight * ascentShare(style),
      element: line.element,
    };
  });
}

/** What the type properties a Text pill reads are: the size, the line height, the weight and the tracking. */
export const TYPE_PROPERTIES = ["font-size", "line-height", "font-weight", "letter-spacing"] as const;

/** The tracking in px, or none where it is zero (`normal`, `0px`). */
const trackingOf = (style: CSSStyleDeclaration): number | undefined => {
  const value = Number.parseFloat(style.letterSpacing);
  return Number.isFinite(value) && Math.round(value * 10) !== 0 ? value : undefined;
};

/**
 * The words of a Text pill, from the type `element` is set in: `13/18 · 500`, `13/18 · 500 ·
 * tracking 0.5`. A `normal` line height reads as `drawnLineHeight`, the height its line is drawn at.
 */
export function textWords(element: Element, drawnLineHeight?: number): string {
  const style = getComputedStyle(element);
  const size = Number.parseFloat(style.fontSize);
  const line = style.lineHeight.endsWith("px") ? px(Number.parseFloat(style.lineHeight)) : drawnLineHeight === undefined ? style.lineHeight : px(drawnLineHeight);
  const tracking = trackingOf(style);
  return `${px(size)}/${line} · ${style.fontWeight}${tracking === undefined ? "" : ` · tracking ${px(tracking)}`}`;
}

/** Whether two elements are set in the same type: so the part's trace is the type its text is set in. */
const sameType = (a: Element, b: Element): boolean => {
  if (a === b) return true;
  const [one, other] = [getComputedStyle(a), getComputedStyle(b)];
  return one.fontSize === other.fontSize && one.lineHeight === other.lineHeight && one.fontWeight === other.fontWeight && one.letterSpacing === other.letterSpacing;
};

/**
 * What a pinned part's Text pill adds: the type role its size is written in (`control`), as the
 * trace finds it among the tokens its size moves with; else what writes its size (`size(13)`,
 * `literal`). Undefined where the trace read no size.
 */
export function typeTokens(reading: Reading): PillWords | undefined {
  const size = reading.trace.values.find((value) => value.property === "font-size");
  const role = size?.tokens.find((token) => token.startsWith("font-"));
  return role ? { segments: [{ token: role, text: tokenName(role) }], literal: false } : pillTokens(reading, ["font-size"]);
}

/**
 * Text's drawing of `part` at `box` over a board's drawing layer of size `room`, clear of `avoid`
 * (its name chip); with `reading`, the part's. Nothing for a part with no text of its own.
 * Its lines are measured as it draws: it draws again whenever its outline is measured again.
 * `onDots` hears whether its pill is a dot.
 */
export function TextDrawing({ part, box, room, scale, avoid, reading, onDots }: { part: Part; box: Rect; room: Size; scale: number; avoid: readonly Rect[]; reading?: Reading; onDots?(dots: readonly Dot[]): void }) {
  const texts = ownText(part);
  if (texts.length === 0) return null;
  // The drawing layer's top left in the page: the part's box over it, from where the page draws it.
  const at = part.element.getBoundingClientRect();
  const lines = textLines(texts, { top: at.top - box.top, left: at.left - box.left }, scale);
  const first = lines[0];
  if (!first) return null;
  // The part's trace is its own type's: it reads for its text only where the text is set in it.
  const traced = sameType(first.element, part.element);
  return (
    <>
      {lines.map((line, index) => (
        // A line is where it is drawn: its index is its key.
        <div key={index} className="wb-text-line" style={{ top: line.band.top, left: line.band.left, width: line.band.width, height: line.band.height }}>
          <div className="wb-text-baseline" style={{ top: line.baseline - line.band.top }} />
        </div>
      ))}
      <Labels
        labels={[
          {
            id: "type",
            hue: "text",
            text: textWords(first.element, first.band.height / scale),
            properties: TYPE_PROPERTIES,
            // Its type's role, read off the part's trace; none where its text is set in another type.
            tokens: traced ? typeTokens : () => undefined,
            // Under the part, as every tool's: past its trailing edge is its neighbour, so that comes last.
            places: (size) => [under(box, size), over(box, size), trailing({ ...first.band, left: box.left, width: box.width }, size)],
          },
        ]}
        room={room}
        avoid={avoid}
        reading={reading}
        onDots={onDots}
      />
    </>
  );
}
