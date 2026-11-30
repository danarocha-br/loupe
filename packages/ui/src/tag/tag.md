# Tag

A few words that qualify what they sit beside, as a pill: "State prop" on a prop row, "On the server" and "Not visible now" on the Instance, "empty" beside label text left empty. It is a `span` holding its words.

```tsx
<Tag>State prop</Tag>
<Tag look="dashed">Not visible now</Tag>
```

A prop's reason ("set by the library") and the member that is "picked" are not tags: they are faint words in small mono (patterns' Marks, `Meta`), with what a reason means in words beside it or in the row's tooltip.

## Interface

- `look`, `plain` by default:
  - `plain`: a `sunk` pill, 11px/16px sans, `muted`.
  - `amber`: out of date: `warn-bg`, `warn-fg`.
  - `ring`: held aside: no fill, a 1px `held` pencil ring.
  - `dashed`: not there now: no fill, a 1px dashed `rule-strong` edge.
  - `empty`: nothing written: no fill, a 1px dashed `ink` edge, its word in `ink`.
- `className`, and any `data-*` attribute (a test's `data-testid`).
- `children`: the words.

## States

| Attribute | Draws |
| --- | --- |
| `data-tag-look` | The look above. Every look is a full pill (`--radius-pill`), 1px by 8px of padding, with a 1px outline inside its edge: transparent unless the look colours or dashes it. |

Tag carries no bare `data-tag`, so no page mark or pattern can mistake it for its own (the page's pick tag is `data-pick-tag`, patterns/page-marks).

Under forced colours the fills drop and the outline, transparent or not, is drawn in `CanvasText`, so every tag keeps its pill. That is why the ring is an outline and not an inset shadow, which forced colours drop.

## ARIA and keys

- No role: its words are read where they stand, in the reading order of the row.
- The look is never the only signal: "Not visible now" says what the dashes draw, "Source changed" what the amber does.
- No keys, and no tooltip: a tag is never focusable, so a `title` on it would reach neither a keyboard nor a touch screen. What a tag needs to say, it says in its words.

## Tests

`tag.test.tsx` draws each look inside a real shadow root, reads the words by text in place, and runs axe.
