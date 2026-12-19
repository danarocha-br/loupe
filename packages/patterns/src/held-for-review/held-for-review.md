# HeldForReview

The records Suspended for review (DESIGN.md "On this page"): a call site's total changed, or an id names more than one Instance. They apply to nothing until kept or discarded, which the pause glyph before the title and the count beside it say. Nothing here opens a menu or a dialog to reach one.

```tsx
<HeldForReview
  items={body.suspended}
  meta={body.suspendedMeta}
  words={listWords}
  onKeep={(target) => keepUndoably(debug, target, …)}
  onDiscard={(target) => dropUndoably(debug, target, …)}
/>
```

## Interface

- `items`: `panelView()`'s held records, each `{ target, label, full, why, values, keepable }`. Nothing is drawn while there are none.
- `meta`: "2 · apply to nothing".
- `words`: `held` (`title`, "Held for review"; `keep`, "Keep"; `keepName(label)`, its name, "Keep All from …"; `discard`, "Discard"; `discardName(label)`, "Discard All from …").
- `onKeep(target)`: Keep pressed, drawn only on a `keepable` record (one held for changed code, with Overrides on: the runtime refuses a record that matches more than one Instance). The view applies it again and offers Undo, which puts it back in review, and moves focus to its heading, since the card may go with its last record. A call site is named by its place among its component's uses, so after one was added or removed before it, a kept value, or a use left out, can land on another one.
- `onDiscard(target)`: Discard pressed. The view drops the record, offers it back, and moves focus to its heading, the same way.

## States

| Attribute | Draws |
| --- | --- |
| `data-held-for-review` | A `list` Card whose parts sit flush: the head, then the records; the last reaches the card's foot. |
| The head | Card's head led by a glyph that wraps (`CardHead glyph wraps`, padded 12px by 14px): the pause glyph (18px, here `changed`) before the title in Title (`--font-title`), and at the right the count in small mono (Marks' `Meta mono`) in `changed-text`, on a line of its own where both don't fit. |
| `data-held-item` | A Row `item` (ui/row/) on `changed-wash`: the hairline above it is the Row's; this card pads it 14px and sets its parts 8px apart. |
| `data-held-target` | What it names in Code Name, breaking anywhere. |
| `data-held-why` | Why it is held, 12px muted (`--font-small`). |
| Marks' `HeldValues` | Under it, what it would set, 12px mono in ink, a line each. |
| `data-held-actions` | The record's foot, at its right: Discard (`soft`, `md`), then Keep (`primary`, `md`) where it can be kept, the primary last, 8px apart, wrapping to the right where both don't fit (DESIGN.md "Buttons", Where the answers sit). |

Forced colours drop the wash and keep the hairlines.

## ARIA and keys

The title is a level-2 heading, as every list card's is; the records are a list. Keep and Discard are `md` Buttons, `primary` and `soft`, that show "Keep" and "Discard" and are each named by the record they answer, in full, its file's path included (`item.full`: "Keep All from app/billing/invite-form.tsx › InviteForm › Button[1]"), since two records' short names can be the same, so a list of them doesn't read as one name repeated; Tab reaches each, Discard before Keep, and Enter or Space presses it.

## Tests

`held-for-review.test.tsx`: the heading and its count, a row per record, Keep only on a keepable record, Keep and Discard through their callbacks, their names, nothing while empty, and axe.
