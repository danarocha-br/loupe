# HeldForReview

The records Suspended for review (DESIGN.md "On this page"): a call site's total changed, or an id names more than one Instance. They apply to nothing until discarded, which the pause glyph before the title and the count beside it say. Nothing here opens a menu or a dialog to reach one.

```tsx
<HeldForReview items={body.suspended} meta={body.suspendedMeta} words={listWords} onDiscard={(target) => dropUndoably(debug, target, …)} />
```

## Interface

- `items`: `panelView()`'s held records, each `{ target, label, why, values }`. Nothing is drawn while there are none.
- `meta`: "2 · apply to nothing".
- `words`: `held` (`title`, "Held for review"; `discard`, "Discard"; `discardName(label)`, its name, "Discard All from member-row-menu.tsx:37").
- `onDiscard(target)`: Discard pressed. The view drops the record, offers it back, and moves focus to its heading, since the card may go with its last record.

## States

| Attribute | Draws |
| --- | --- |
| `data-held-for-review` | A `list` Card whose parts sit flush: the head, padded 12px by 14px, then the records; the last reaches the card's foot. |
| The head | The pause glyph (18px, `changed`) before the title in Title (`--font-title`), and at the right the count in small mono (Marks' `Meta mono`) in `changed-text`, on a line of its own where both don't fit. |
| `data-held-item` | A Row `item` (ui/row/) on `changed-wash`: the hairline above it is the Row's; this card pads it 14px and sets its parts 8px apart. |
| `data-held-target` | What it names in Code Name, breaking anywhere, and Discard at the right. |
| `data-held-why` | Why it is held, 12px muted (`--font-small`). |
| Marks' `HeldValues` | Under it, what it would set, 12px mono in ink, a line each. |

Forced colours drop the wash and keep the hairlines.

## ARIA and keys

The title is a level-2 heading, as every list card's is; the records are a list. Discard is a soft `md` Button that shows "Discard" and is named by the record it drops, in full, its file's path included (`item.full`: "Discard All from app/billing/invite-form.tsx › InviteForm › Button[1]"), since two records' short names can be the same, so a list of them doesn't read as one name repeated; Tab reaches each, Enter or Space presses it.

## Tests

`held-for-review.test.tsx`: the heading and its count, a row per record, Discard through its callback, nothing while empty, and axe.
