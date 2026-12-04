// HeldForReview (ADR 0003, DESIGN.md "On this page"): the records Suspended for review:
// a call site's total changed, or an id names more than one Instance. They apply
// to nothing until discarded, which the pause glyph before the title and the count's
// words say. A row each: what it names and Discard, why it is held, and what it would
// set. Nothing here opens a menu or a dialog to reach one.
//
// It draws `panelView()`'s held records and `ListWords`, and builds none: Discard goes out
// through `onDiscard`, which makes the write in the view. See held-for-review.md.

import type { HeldItem, ListWords, ScopeTarget } from "../view.js";
import { Button, Card, CardHead, PauseIcon, Row } from "@loupe/ui";
import { HeldValues, Meta } from "../marks/marks.js";

export type HeldForReviewProps = {
  items: HeldItem[];
  /** "2 · apply to nothing". */
  meta: string;
  words: Pick<ListWords, "held">;
  /** Discard pressed on a record: drop it. */
  onDiscard(target: ScopeTarget): void;
};

export function HeldForReview({ items, meta, words, onDiscard }: HeldForReviewProps) {
  if (items.length === 0) return null;
  return (
    <Card look="list" data-held-for-review="">
      <CardHead>
        <PauseIcon size={18} />
        <h2>{words.held.title}</h2>
        <Meta mono>{meta}</Meta>
      </CardHead>
      <ul role="list" data-held-list="">
        {items.map((item) => (
          <Row key={JSON.stringify(item.target)} as="li" look="item" data-held-item="">
            <div data-held-target="">
              <span>{item.label}</span>
              {/* Named by what it drops, in full: each record's Discard would read the same. */}
              <Button aria-label={words.held.discardName(item.full)} onClick={() => onDiscard(item.target)}>
                {words.held.discard}
              </Button>
            </div>
            <div data-held-why="">{item.why}</div>
            <HeldValues values={item.values} />
          </Row>
        ))}
      </ul>
    </Card>
  );
}
