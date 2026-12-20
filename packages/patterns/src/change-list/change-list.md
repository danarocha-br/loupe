# ChangeList

The page's numbered changes as the Proposal will list them, on the list with nothing selected (DESIGN.md "Revision marks"). A row each: its number, what it changes from and to, and what it reaches. A row selects what it changed and outlines on the page every Instance it reaches; one whose Instances aren't mounted is off, its number hollow.

```tsx
<ChangeList changes={body.changes} words={listWords} onSelect={select} onHover={outline} />
```

## Interface

- `changes`: `panelView()`'s `ChangeItem`s: `n`, `detail` ('variant "ghost" → "outline"'), `where`, `select` (null while nothing it reaches is mounted), `reached`.
- `words`: `ListWords.changes` (the card's title and what it says of its numbers) and `ListWords.change(n)`, each number's name.
- `onSelect(id)`, `onHover(ids)` (none clears).

Nothing is drawn with no change.

## States

| Attribute | Draws |
| --- | --- |
| `data-change-list` | A `list` Card whose parts sit flush: its head, padded 12px by 14px, then the rows; the last reaches the card's foot. The head is the title (`--font-body-strong`, `ink-soft`) and Marks' `Meta` at the right, on a line of its own where both don't fit. |
| `data-change-items` | An ordered list with no markers: each row's Badge numbers it. A hairline above each row. |
| `data-change` | Each row, a button padded 12px by 14px: its number (Marks' `ChangeKey`, a Badge) in a column of its own, 8px before the rest. Pointed, the `hover` wash in 12px corners 2px inside the row, the card's ground ringing it; focused, a button's focus inside the row: the ring 4px in, its halo outside it out to the edge, the wash inside the ring under the pointer. Off when nothing it reaches is mounted: its words at 45%, its Badge disabled (hollow), not dimmed again. |
| `data-change-what`, `data-change-where` | What it changes in 12px mono, breaking anywhere; what it reaches under it, 12px muted. |

A row is the button itself, so the whole row is the target. Row draws a line, not a control, so it isn't one here.

## ARIA and keys

- The title is a level-2 heading, as every list card's is. The list is an `ol` named by the card's title, "Changes". Each number is an image named "Change n".
- Each row is a button named by its number, what it changes and what it reaches. Pointing or focusing outlines what it reaches; leaving clears it (Marks' `hovering`).
- Tab reaches each row that is on; Enter or Space selects.

## Tests

`change-list.test.tsx`: the list, its rows and their names, selecting and outlining, a change that is off, none, and axe.
