# Row

A line inside a card: a prop in the Inspector, a prop or a value under Inspect only, a feature flag, a notice's module, an Instance's note, a row of a list card.

An optional glyph in a column of its own, then a line of a name, what qualifies it, a value, its meta and an action, then whatever sits under the line (chips, a field, a notice). Presentational, with four variants, one for each card it stands in.

## Usage

```tsx
<Row glyph={<ResizeIcon size={18} />} data-prop="size">
  <RowLine>
    <Badge n={2} label="Change 2" />
    <RowName>size</RowName>
    <Tag>State prop</Tag>
    <RowValue>"md"</RowValue>
    <RowMeta>Same on all 4</RowMeta>
    <RowAction>
      <Button>Reset</Button>
    </RowAction>
  </RowLine>
  <ChipGroup label="Size" …>…</ChipGroup>
</Row>
```

## Properties

`Row`, the root:

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `variant` | `inset` `ruled` `pair` `item` | `inset` | How it is padded and ruled, for the card it stands in, each variant below. |
| `glyph` | `ReactNode` | | An icon of up to 18px, or a small mark such as a Swatch, in an 18px column of its own, 10px before the content, so the names line up 42px into an `inset` row whatever the glyph. It sits centred on the row's first line: a name that wraps grows the row below it, not around it. Hidden from assistive technology. |
| `as` | `div` `li` | `div` | `li` in a list. |
| `role` | `AriaRole` | | The view's, when the row is more than a line (an Instance's note is a `note`). |
| `className`, `data-*` | | | Passed through (`data-prop`, `data-flag`, a test's `data-testid`). |
| `children` | `ReactNode` | | Its RowLine, then whatever sits under the line. |

- `inset`: padded 14px at the top and sides and 13px at the foot, so its glyph stands 15px under the hairline above it, as Paper draws it; what is under the line 13px apart. For a card with no padding of its own, the `divided` Card, which draws the hairline.
- `ruled`: a 1px `rule` hairline above, 8px above and below, nothing at the sides; what is under the line 8px apart. For rows on a padded ground: a notice's modules, inside its inset Row.
- `pair`: ruled, 6px above and below, 2px apart; its line is two mono columns, the name (12px, `muted`, 38% of the line and at least 96px) and the value (12px, ink), then what comes after the value, at the line's right. The value is no wider than what the name's column leaves, and wraps there; what doesn't fit beside the two, such as a long reason, goes to a line under them rather than squeeze it. A tag before the value sits beside the name, and a value that no longer fits beside both takes the next line. Nothing pads its right, so its rule runs out to the right edge, as a card's dividers do; a caller whose pairs sit in from that edge sets `--row-end` on what holds them, and the pairs pad their right by it while their rules still run out.
- `item`: a 1px `rule` hairline above, padded 8px above and below and 14px at the sides; what is under the line 2px apart. For a `list` Card, whose rows run edge to edge. A caller with its own rhythm sets `--row-gap` and the padding above and below.

`RowLine`, the line: a flex row that wraps, its parts 6px apart, at least 20px tall.

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `children` | `ReactNode` | | Its parts, in the order the line reads: the name, what qualifies it, the value, the meta, the action. |
| `className`, `data-*` | | | Passed through. |

`RowName`, the name as written in code (a prop, a flag, a call site), in Code Name (13px/18px mono at 500). It has no gap to break at when it is camelCase, so it breaks anywhere (`overflow-wrap: anywhere`) rather than past the line; a caller may put a `<wbr>` where a word ends.

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `children` | `ReactNode` | | The name. |
| `title` | `string` | | More on hover: a prop's label goes there. |
| `className`, `data-*` | | | Passed through. |

`RowValue`, the value: 12px mono in ink, taking the line's free space and set at its right; figures tabular.

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `children` | `ReactNode` | | The value. |
| `title` | `string` | | More on hover. |
| `className`, `data-*` | | | Passed through. |

`RowMeta`, what the row says about its value ("Same on all 4", "Set in code", a file path): 11px mono `faint`, at the line's right. When the line is full, as a prop's is at a 20px default text size, it wraps under the name, and breaks anywhere if it must.

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `children` | `ReactNode` | | What it says. |
| `title` | `string` | | More on hover. |
| `className`, `data-*` | | | Passed through. |

`RowAction`, what acts on the row: at the line's right edge, its parts 8px apart.

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `children` | `ReactNode` | | A reset, a switch, a Clear. |
| `className`, `data-*` | | | Passed through. |

A tool on the line (a Button `tool`: a prop's Reset, a flag's Clear) is 28px on a 20px line: it takes no more height than the line has, and a line that wraps leaves its box room above it (4px). Where it ends the line, what it draws ends on the row's 14px edge, as a value does: a worded tool's word, past its padding, and an icon-only one's 14px glyph, centred in its box, whether the tool is the line's last part or the last in the line's last part (a prop's `was …` and Reset, kept together). In the action, beside a switch, it stays in its box's place, the switch ending the line.

## States

| Attribute | Draws |
| --- | --- |
| `data-row` | The variant above. |
| `data-glyphed` | Set when a glyph is given: a grid of the 18px glyph column and the content. |
| `data-row-glyph` | The glyph's cell, `--row-glyph` (18px) wide, centred on the first line (`--row-line` tall), in ink. |
| `data-row-line` | The line, `--row-line` (20px) tall at least. |
| `data-row-name` | The name, in Code Name; in a `pair`, 12px mono `muted`. |
| `data-row-value`, `data-row-meta`, `data-row-action` | The value, the meta and the action, at the line's right. |

`--row-glyph`, the glyph column's width, is declared on the host, so a part beside the rows lines up with their names without being a Row: Feature flags' opened "Previews off" and its failure's dot.

A switch at the line's end is 22px: the row reads it from Switch's own `[data-switch]`, so `--row-line` grows to 22px, the glyph stays centred on the switch, the row's foot pads 14px, and the line stops wrapping, the name giving way instead.

Under forced colours the hairlines are borders and the glyph is ink, both drawn in `CanvasText`.

## ARIA and keys

- No role of its own: a Row is read in the order of its parts, name, what qualifies it, value, meta, action. In a list it is the list item (`as="li"`).
- The glyph is `aria-hidden`: it repeats in a picture what the name says.
- No keys of its own. Its action's keys are the action's: a Reset is a Button, a switch a Switch. The row is never focusable.

## Tests

`row.test.tsx` draws each variant inside a real shadow root, reads a line in order, finds the list item, the note and the action's switch by role, turns the switch from the keyboard, and runs axe.
