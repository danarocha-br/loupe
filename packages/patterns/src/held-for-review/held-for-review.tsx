// HeldForReview (ADR 0003, DESIGN.md "On this page"): the records Suspended for review:
// a call site's total changed, or an id names more than one Instance. They apply
// to nothing until kept or discarded, which the pause glyph before the title and the
// count's words say. A row each: what it names, why it is held, what it would set, and
// its answers: Keep, where `panelView()` says it can be kept, and Discard. Nothing here
// opens a menu or a dialog to reach one.
//
// It draws `panelView()`'s held records and `ListWords`, and builds none: Keep and Discard
// go out through `onKeep` and `onDiscard`, which make the writes in the view. See
// held-for-review.md.

import type { HeldItem, ListWords, ScopeTarget } from "../view.js";
import { Button, Card, CardHead, PauseIcon, Row } from "@loupe/ui";
import { HeldValues, Meta } from "../marks/marks.js";

export type HeldForReviewProps = {
  items: HeldItem[];
  /** "2 · apply to nothing". */
  meta: string;
  words: Pick<ListWords, "held">;
  /** Keep pressed on a record: apply it again. */
  onKeep(target: ScopeTarget): void;
  /** Discard pressed on a record: drop it. */
  onDiscard(target: ScopeTarget): void;
};

export function HeldForReview({ items, meta, words, onKeep, onDiscard }: HeldForReviewProps) {
  if (items.length === 0) return null;
  return (
    <Card variant="list" data-held-for-review="">
      <CardHead glyph={<PauseIcon size={18} />} wraps>
        <h2>{words.held.title}</h2>
        <Meta mono>{meta}</Meta>
      </CardHead>
      <ul role="list" data-held-list="">
        {items.map((item) => (
          <Row key={JSON.stringify(item.target)} as="li" variant="item" data-held-item="">
            <div data-held-target="">{item.label}</div>
            <div data-held-why="">{item.why}</div>
            <HeldValues values={item.values} />
            {/* Each named by the record it answers, in full: every record's buttons would read the same. */}
            <div data-held-actions="">
              {/* At the line's end, the primary last (DESIGN.md "Buttons", Where the answers sit). */}
              <Button aria-label={words.held.discardName(item.full)} onClick={() => onDiscard(item.target)}>
                {words.held.discard}
              </Button>
              {item.keepable && (
                <Button variant="primary" size="md" aria-label={words.held.keepName(item.full)} onClick={() => onKeep(item.target)}>
                  {words.held.keep}
                </Button>
              )}
            </div>
          </Row>
        ))}
      </ul>
    </Card>
  );
}
