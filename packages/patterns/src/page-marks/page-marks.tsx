// The page's marks (ADR 0003, DESIGN.md "On the page"): what Loupe draws over the app, outside
// the panel. PageOutline rings an Instance: the one selected, solid with corner marks outside it,
// tagged with its name and size; the others its scope reaches, dashed with corners; left-out ones, dotted; and what the pointer is on, by a
// row of the panel or by a select tool, a thin line on its own edge. ChangeOutline rings an Instance a
// change reached, for a moment as it lands. PickTag names the Instance under the pointer, PickSize measures it.
//
// They draw boxes and words the view decided and build none: the view (highlight.tsx) reads
// the page, measures each box, places the tags and times a change's outlines; `panelView()`
// words them (`OutlineWords`). Marks for the eye only: the panel says what is selected and
// what a change reached, so each is hidden from assistive technology. See page-marks.md.

import type { Ref } from "react";

/**
 * `ring`: the selected Instance, solid with corner marks outside it, and tagged; `member`: another
 * Instance the selection reaches, dashed with corners; `out`: left out of the scope, dotted; `hover`: named by a row of the
 * panel, and `pick`: what a click on the page would select, both a thin line.
 */
export type OutlineKind = "ring" | "member" | "out" | "hover" | "pick";

/** Where an outline goes in the window, in px: the Instance's box, stood off it; on it, for `hover` and `pick`. */
export type OutlineBox = { top: number; left: number; width: number; height: number };

/** The selected Instance's tag: its component's name and its size, under the outline near the window's top, ending at its end near the right edge. */
export type SizeTag = { name: string; size: string; below: boolean; end: boolean };

export type PageOutlineProps = {
  kind: OutlineKind;
  box: OutlineBox;
  /** Stepped back once its change has landed: it fades out. */
  quiet: boolean;
  /** The tag, on the selected Instance's largest box; null on any other. */
  tag: SizeTag | null;
  /** The view moves the outline with a scroll from it, until it places the outline again. */
  ref?: Ref<HTMLDivElement>;
};

export function PageOutline({ kind, box, quiet, tag, ref }: PageOutlineProps) {
  return (
    <div ref={ref} data-ring={kind} data-quiet={quiet ? "" : undefined} style={box} aria-hidden="true">
      {tag && (
        <span data-ring-label="" data-below={tag.below ? "" : undefined} data-at-end={tag.end ? "" : undefined}>
          <span data-tag-name="">{tag.name}</span>
          <span data-tag-detail="">{tag.size}</span>
        </span>
      )}
    </div>
  );
}

export type ChangeOutlineProps = {
  /** The numbers of the changes that reach it, as the panel and the Proposal number them: "1 3". */
  keys: string;
  box: OutlineBox;
  quiet: boolean;
  /** The view moves the outline with a scroll from it, until it places the outline again. */
  ref?: Ref<HTMLDivElement>;
};

export function ChangeOutline({ keys, box, quiet, ref }: ChangeOutlineProps) {
  return <div ref={ref} data-mark={keys} data-quiet={quiet ? "" : undefined} style={box} aria-hidden="true" />;
}

export type PickTagProps = {
  /** The Instance it names. */
  id: string;
  /** Its component: "Button". */
  name: string;
  /** What a click would do beyond it: "4 from this call site", "Inspect only"; null for nothing. */
  detail: string | null;
  /** Its top left in the window, which the view works out from the tag's own size. */
  place: { top: number; left: number };
  /** The view reads the tag's size from it, and moves the tag with a scroll. */
  ref?: Ref<HTMLDivElement>;
};

export function PickTag({ id, name, detail, place, ref }: PickTagProps) {
  return (
    <div ref={ref} data-pick-tag={id} aria-hidden="true" style={place}>
      <span data-tag-name="">{name}</span>
      {detail && <span data-tag-detail="">{detail}</span>}
    </div>
  );
}

export type PickSizeProps = {
  /** The size of the Instance under the pointer, worded by the view: "32 × 32". */
  size: string;
  /** Its top left in the window, which the view works out from the pill's own size. */
  place: { top: number; left: number };
  /** The view reads the pill's size from it, and moves the pill with a scroll. */
  ref?: Ref<HTMLDivElement>;
};

export function PickSize({ size, place, ref }: PickSizeProps) {
  return (
    <div ref={ref} data-pick-size="" aria-hidden="true" style={place}>
      {size}
    </div>
  );
}
