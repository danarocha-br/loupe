# Tag

A few words that qualify what they sit beside, on a 20px slab: "State prop" on a prop row, "On the server" and "Not visible now" on the Instance, "empty" beside label text left empty. With a mark before its words it is a status chip: "Supported" with its tick, "Not generated yet" with its warning.

A `span` holding its mark and its words, on no UI SDK part: five variants, each a slab with `sm` corners and a 1px edge it colours or dashes, its words `meta`, or `label` with a mark.

## Usage

```tsx
<Tag>State prop</Tag>
<Tag variant="dashed">Not visible now</Tag>
<Tag variant="ok" icon={<CheckIcon size={12} />}>Supported</Tag>
```

Why something is so, or which one is chosen, is not a tag: it is plain words beside what it qualifies, with no tooltip to hide in.

## Properties

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `variant` | `plain` `ok` `idle` `dashed` `empty` | `plain` | `plain`: `sunk`, `muted`, in a 1px `hairline` ring (no ring on a status chip). `ok`: it went right (Supported): `ok-text` on `ok-wash`, its glyph in `ok-text` too. `idle`: set aside (held for review): no fill, a 1px `idle` ring. `dashed`: not there now: no fill, a 1px dashed `stroke` edge. `empty`: nothing written: no fill, a 1px dashed `ink` edge, its word in `ink`. |
| `icon` | `ReactNode` | | A mark before the words, a glyph at 12 or a Dot. Tag sets it in an `aria-hidden` span, `[data-tag-mark]`, so it is never read, whatever it is given. With one, the tag is a status chip: its words in `label` (11px at 500) and `ink-soft`, its glyph in `icon`. Without one, its words are `meta` (11px at 400). |
| `children` | `ReactNode` | | The words. |
| `className`, `data-*` | | | Passed through (a test's `data-testid`). |

## States

| Attribute | Draws |
| --- | --- |
| `data-tag-variant` | The variant above. Every variant is at least 20px high (`--height-sm`), its line's height at a larger default text size, with `sm` corners and 8px either side of its words, and a 1px outline inside its edge: transparent unless the variant colours or dashes it. |
| `data-tag-icon` | Present when it has a mark: a status chip. The mark leads, 4px before the words. |
| `data-tag-mark` | The mark's span, `aria-hidden`, as tall as the mark. |

Tag carries no bare `data-tag`, so no page mark or pattern can mistake it for its own (the page's pick tag is `data-pick-tag`, patterns/page-marks).

Under forced colours the fills drop and the outline, transparent or not, is drawn in `CanvasText`, so every tag keeps its slab, and its glyph is drawn in the words' colour. That is why every edge is an outline and not an inset shadow, which forced colours drop.

## ARIA and keys

- No role: its words are read where they stand, in the reading order of the row. Its mark is never read.
- The variant is never the only signal: "Not visible now" says what the dashes draw, "Supported" what the tick and the teal do.
- No keys, and no tooltip: a tag is never focusable, so a `title` on it would reach neither a keyboard nor a touch screen. What a tag needs to say, it says in its words.

## Tests

`tag.test.tsx` draws each variant, with a mark and without, inside a real shadow root, reads the words by text in place, checks the mark is hidden, and runs axe.
