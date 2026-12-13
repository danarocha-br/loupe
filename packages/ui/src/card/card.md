# Card

The surface the sheet's content stands on: the status strip under the header, the start card, the notices, the change list, Held for review, On this page, Appears on interaction, Feature flags, and the Inspector.

A `div` in the card's white with `2xl` corners (14) and the `card` lift, padded by its variant: three variants, for the three ways its padding meets its rows. Its head, CardHead, is a `div` that lays out a title and what counts it; the heading inside is the view's.

## Usage

```tsx
<Card variant="list">
  <CardHead>
    <h3>Changes</h3>
    <span className="meta">numbered as in the Proposal</span>
  </CardHead>
  <ol className="keylist" aria-label="Changes">…</ol>
</Card>
```

## Properties

`Card`, the root:

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `variant` | `plain` `list` `divided` | `plain` | How its padding meets its rows, each variant below. |
| `ref` | `Ref<HTMLDivElement>` | | The card's element, for a view that moves focus within it (Feature flags finds the next control once one is disabled). |
| `className`, `data-*` | | | Passed through (a view's `data-testid`). |
| `children` | `ReactNode` | | The card's parts. |

- `plain`: padded 14px on top and at the sides and 12px at the foot, its parts 6px apart.
- `list`: no side padding, so the rows in it run edge to edge and their hover and hairlines reach both edges; 14px on top, 12px at its foot, its parts 6px apart. Its CardHead keeps the text's 14px from the left and sits 4px over the first row.
- `divided`: no padding, its parts flush and each after the first on a 1px `rule` hairline. Each part pads itself (a Row's `inset` variant, the identity).

`CardHead`, its head:

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `children` | `ReactNode` | | The title at the left and what counts it at the right, on one baseline, 12px apart at least. |
| `glyph` | `ReactNode` | | An Icon of up to 18px, which hides itself, leading the head as Paper's card heads do (On this page, Held for review, Feature flags): the glyph in `icon`, the title 10px after it and what counts it at the right, centred on one line, the title giving way so the count never wraps. The head is then a part of its own, padded 12px over and under and 14px in, for a card whose parts sit flush: a `divided` card, or a `list` card its pattern sets flush. `null` or `false` leads with nothing, and the head stays plain. |
| `wraps` | `boolean` | `false` | With a glyph, the count goes 2px under the title where both don't fit (Held for review's). |
| `className`, `data-*` | | | Passed through. |

A pattern may colour the glyph and the count, and set the title's words and how they break.

## Which variants are a variant, and which stay the view's

- **A variant:** `.section, .card` became `plain`; `.section.list-card` and the change list (`.section.changes`) became `list`; the Inspector's `.inspector` became `divided`. Each is a way the card's padding meets its rows, with no domain word in it.
- **The view's:** the notice card is a `plain` card whose parts sit 8px apart (`.notice-card`): a dot and a title, a paragraph, ruled rows and a command are a composition, the notices' pattern. On this page is a `list` card whose head and rows sit flush, each row on a hairline (OnThisPage's); Gone's identity is a `plain` card padded as the Inspector's identity is (`.identity`). The status strip is a `plain` card laid out and padded by its pattern, its words in their own steps.
- **Not a card:** the note an Instance can carry (`.note-card` before) sits inside the Inspector, and the One Card Deep rule keeps a card off a card: it is a Row with a glyph.

## States

| Attribute | Draws |
| --- | --- |
| `data-card` | The variant above. Every variant has `2xl` corners (14, as everything in the window's corners has), the `card` fill, the `card` lift (light only; dark sets a card apart by its fill), ink text in the body style, and a 1px outline inside its edge, transparent. |
| `data-card-head` | A flex row on one baseline, its ends apart. |
| `data-card-head="glyph"` | Led by a glyph: centred on one line, the glyph `icon` and 10px before the title, what counts it at the right; padded 12px by 14px. |
| `data-card-head="glyph wraps"` | The same, what counts it wrapping 2px under the title where both don't fit. |

Under forced colours the fill and the lift drop, and the transparent outline is drawn in `CanvasText`, so every card keeps its edge.

## ARIA and keys

- No role and no heading. A card is not a landmark: the view names what it holds with its own `h2` or `h3`, at the level the view's outline needs, inside CardHead or anywhere in the card. A head can hold no heading at all (a notice's title is words beside a dot, read in order).
- Never focusable, no keys.

## Tests

`card.test.tsx` draws each variant inside a real shadow root, finds the view's heading by role, checks the card adds none, leads a head with its glyph (and marks one that wraps), and runs axe.
