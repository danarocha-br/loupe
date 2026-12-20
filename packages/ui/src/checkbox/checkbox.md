# Checkbox

Ticked, not, or mixed: a row that puts something in or leaves it out, such as one member of a list, or a group whose members are some in and some out.

A button with the `checkbox` role on UI SDK's `@ui-sdk/react/checkbox`, behind Loupe's own interface: a 16px box, `chosen` with a tick or a dash. It ticks as a drop spreading to the box's walls and unticks as the fill lets go of them, the collapsed pill's liquid. A label wraps the box and its words, so the whole row is the target, and the words name the box.

## Usage

```tsx
<Checkbox checked={group.allIn} onCheckedChange={(next) => write(next)}>
  {group.label} <span>· {group.count}</span>
</Checkbox>
```

## Properties

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `checked` | `true` `false` `"mixed"` | | The caller keeps it: nothing ticks until the caller passes the new value, so the box shows what the app shows. Only the caller sets `mixed`. |
| `onCheckedChange` | `(checked) => void` | | A click on the box or its words, or Space, asks for the other value: `true` from unticked or mixed, `false` from ticked. It never asks for `mixed`. |
| `children` | `ReactNode` | | The words beside the box, which name it. Any content: a name, a count, a tag. |
| `boxAt` | `start` `end` | `start` | `start` puts the box before its words; `end` puts it after them, at the row's end, the words filling the row up to it (a call site's box at All on page). The words come first in the source too, so the order read is the order seen. |
| `disabled` | `boolean` | `false` | On the label, the row. |
| `className`, `data-*` | | | On the label, the row. |

## Parts

| Attribute | On | Is |
| --- | --- | --- |
| `data-checkbox` | `label` | The row: the box and its words, the target. Flex, the box on the first line and the words wrapping beside it, `xl` apart, in `body` and `ink`. The caller may set that gap on this row, as well as its type and colour, and size and pad it, so a taller row is the target too. |
| `data-checkbox-box` | `button` | The box UI SDK renders, with `role="checkbox"`. |
| `data-checkbox-tick` | `span` | UI SDK's indicator, inside the box, kept while unticked so the mark has somewhere to leave from. |
| `data-checkbox-mark` | `svg` | The mark, inside the indicator: `tick`, or `dash` while mixed. One path of two segments, 12px, its stroke 1.25 at any text size, as a glyph's is. |
| `data-checkbox-goo` | `svg` | The liquid, inside the box, 32px on its 16, drawn only while it moves. With `data-checkbox-ring` (the walls, on the border), `data-checkbox-fill` (the drop) and `data-checkbox-across` and `data-checkbox-down` (the groups that spread it each way). |
| `data-checkbox-text` | `span` | The words. |

## States

| Attribute | On | Set by | Draws |
| --- | --- | --- | --- |
| `data-unchecked` | the box, the tick | UI SDK | 16px with `xs` corners and a 1.5px `stroke` border, nothing to see inside. |
| `data-checked` | the box, the tick | UI SDK | `chosen`, border and fill, with a 12px tick in `on-chosen`. |
| `data-indeterminate` | the box, the tick | UI SDK | `chosen`, with an 8px dash in `on-chosen`. |
| `data-disabled` | the label, the box | Checkbox, UI SDK | The box at 45% opacity; the row's cursor the default. The words stay as they are. |

The box grows with the reader's text size, as its tick does, and sits centred on the words' first line. Its border is a border, never an inset shadow, so forced colours keep it. Under forced colours the unticked box is the system's border colour, and ticked or mixed it is `Highlight`, with its tick or dash in `HighlightText`. Focus is the stylesheet's `:focus-visible` ring, on the box.

UI SDK renders a hidden native checkbox beside the box, for forms. It is absolutely positioned against the label, 1px, and takes no room in the row.

## Motion

The collapsed pill's liquid (LauncherPill), at a box's size: the goo is a ring on the box's border and a fill, through a 1.4 blur and a sharp alpha cut, so the two run together through a neck when they come within about 2px, and the shapes themselves are laid back over the result, so only what joins them is liquid. The state changes at once; the motion follows it.

| Moment | What moves | Timing |
| --- | --- | --- |
| Pressed | The box gives to 0.91, and springs back when let go. Not while disabled. | `--duration-hover` `--ease-out`; back over `--duration-check` `--ease-elastic` |
| Ticked | The walls turn `chosen`. A drop grows from the centre to them, down a little slower than across, a little past them and back, its corners going from `md` to `xs`. | `--duration-check` `--ease-elastic` |
| | The tick is wiped on from the left, a quarter of the way in. | `--duration-toast` `--ease-land` |
| Unticked | The tick is wiped off first. | three quarters of `--duration-hover`, `--ease-in` |
| | The fill pulls away from the walls at once, slowing as it goes, pinches to a dot and is gone. | `--duration-uncheck` `--ease-out` |
| | The walls fade to the `stroke` border over its last moments. | `--duration-hover`, linear, ending with the fill |
| Ticked to mixed, and back | The tick's path turns into the dash, where the browser transitions a path's `d` (not Safari, which swaps it). | `--duration-check` `--ease-elastic` |

All are transitions, so a press in the middle of one turns it round from where it is. A box drawn ticked or mixed is simply there, with nothing moving. At rest the box is its own border and background: the goo is hidden once the drop has settled, or has gone.

Unticked from mixed, it is the dash that is wiped off. Under reduced motion nothing grows or is wiped: the fill and the mark fade over `--duration-fade`, with no goo and no press. Under forced colours nothing moves.

## ARIA

A `button` with `role="checkbox"` and `aria-checked` (`true`, `false` or `mixed`), named by the label that wraps it. Disabled, it is `disabled` and `aria-disabled`, out of the tab order. The mark and the goo are `aria-hidden`.

## Keys

- **Space** ticks it, or unticks it; a mixed box ticks.
- **Enter** does nothing: a checkbox leaves it to a form, as UI SDK's does.
- **Tab** moves to the next one.

## Tests

`checkbox.test.tsx` draws it inside a real shadow root, by role, with `user-event` and axe. `checkbox.browser.test.tsx` holds its motion in Chromium: still as it mounts, the durations, turning round mid-way, and reduced motion. Loupe's `forced-colors.test.ts` holds its Highlight under forced colours.
