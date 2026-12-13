// OnThisPage (ADR 0003, DESIGN.md "On this page"): the list's main card. "On this page · most
// used first", the list's heading, with its count, then a row per component, most used first.
// The page map is a card of its own just before it in the list's flow (PageMap, which the view
// places there), so the rows are its legend and never move under the pointer: nothing comes or
// goes between them.
//
// It lays out the rows the view gives it (GroupRow), and draws `ListWords` and builds none. See
// on-this-page.md.

import type { ReactNode, Ref } from "react";
import type { ListWords } from "../view.js";
import { Card, CardHead, LayersIcon } from "@loupe/ui";
import { Meta } from "../marks/marks.js";

export type OnThisPageProps = {
  words: Pick<ListWords, "onPage">;
  /** "9 components". */
  summary: string;
  /** A GroupRow per component, most used first. */
  children: ReactNode;
  /** The view's heading, where focus goes as the list opens. */
  headingRef?: Ref<HTMLHeadingElement>;
};

export function OnThisPage({ words, summary, children, headingRef }: OnThisPageProps) {
  return (
    <Card variant="list" data-on-this-page="">
      <CardHead glyph={<LayersIcon size={18} />}>
        {/* The list's heading, focusable from script: focus lands here as the list opens. */}
        <h2 tabIndex={-1} ref={headingRef} data-view-heading="">
          {words.onPage.title}
        </h2>
        <Meta mono>{summary}</Meta>
      </CardHead>
      <ul role="list" data-on-this-page-rows="" aria-label={words.onPage.rows}>
        {children}
      </ul>
    </Card>
  );
}
