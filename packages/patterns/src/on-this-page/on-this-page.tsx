// OnThisPage (ADR 0003, DESIGN.md "On this page"): the list's main card. "On this page · most
// used first", the list's heading, with its count, the page map flush under the head, then a
// row per component, most used first.
//
// It lays out what the view gives it, the map (PageMap) and the rows (GroupRow), so the view
// composes the two and measures the page for the map; it draws `ListWords` and builds none.
// See on-this-page.md.

import type { ReactNode, Ref } from "react";
import type { ListWords } from "../view.js";
import { Card, CardHead } from "@loupe/ui";
import { Meta } from "../marks/marks.js";

export type OnThisPageProps = {
  words: Pick<ListWords, "onPage">;
  /** "9 components". */
  summary: string;
  /** The page map, or nothing while nothing has a box. */
  map: ReactNode;
  /** A GroupRow per component, most used first. */
  children: ReactNode;
  /** The view's heading, where focus goes as the list opens. */
  headingRef?: Ref<HTMLHeadingElement>;
};

export function OnThisPage({ words, summary, map, children, headingRef }: OnThisPageProps) {
  return (
    <Card look="list" data-on-this-page="">
      <CardHead>
        {/* The list's heading, focusable from script: focus lands here as the list opens. */}
        <h2 tabIndex={-1} ref={headingRef} data-view-heading="">
          {words.onPage.title}
        </h2>
        <Meta>{summary}</Meta>
      </CardHead>
      {map}
      <ul data-on-this-page-rows="" aria-label={words.onPage.rows}>
        {children}
      </ul>
    </Card>
  );
}
