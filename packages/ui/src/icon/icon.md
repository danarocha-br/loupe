# Icon

The Toolbar's glyphs: a header tool, a prop's glyph, a chip's tick, a reset, a lock, a file.

Redrawn from Paper's two pages to one rule, so they share one weight: a 16 viewBox and a 1.25 stroke at four steps, as heavy as the Medium words beside them. Each takes its colour from the button, row or line it sits in (`currentColor`), in light, dark and forced colours.

## Usage

```tsx
<Button><ResetIcon size={14} />Reset</Button>
<Row glyph={<ResizeIcon size={18} />}>…</Row>
<ChevronIcon size={12} direction="up" />
```

## Properties

Every glyph, one component each:

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `size` | `12` `14` `16` `18` | `16` | Its step, written in `size()`, so it grows with the reader's text size and its stroke stays 1.25. |

`ChevronIcon` adds:

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `direction` | `right` `down` `left` `up` | `right` | Where it points. Its `svg` carries `data-chevron`, so a Collapsible can turn it. |

The glyphs:

- Tools: `PointerIcon`, `PointerBoxIcon`, `EyeIcon`, `EyeOffIcon`, `PaneIcon`, `CloseIcon`.
- `ChevronIcon`, which turns by its `direction`.
- Actions and states: `ResetIcon`, `CopyIcon`, `CheckIcon`, `LockIcon`, `WarningIcon`, `HalfCircleIcon`, `ClockIcon`, `PauseIcon`.
- Things: `FileIcon`, `FileLinesIcon`, `LayersIcon`, `LayersDashedIcon`, `RowsIcon`, `ServerIcon`, `CardOffIcon`, `PersonIcon`, `FlagIcon`, `TagIcon`, `ToggleIcon`, `WindowsIcon`, `ArrowsOutIcon`, `ArrowsInIcon`.
- A prop's kind: `ResizeIcon`, `TypeIcon`, `CircleSlashIcon`, `FocusIcon`, `StateIcon`, `AlignIcon`, `SideIcon`, `LayerIcon`, `DropIcon`, `BracesIcon`, `SlidersIcon`.

`IconSize` and `ChevronDirection` are the types of the two props.

## The rule

- **One drawing:** a 16 viewBox; a 1.25 stroke with `vector-effect: non-scaling-stroke` on every shape, so it never thins or thickens with the step; round caps and joins; `currentColor`. A fill is allowed as part of a drawing (◐'s half, the tag's hole, the pane, the toggle's knob), never as a filled "on" twin: a state is drawn by the glyph's box, for Hide marks by `EyeIcon` → `EyeOffIcon`, and for a held `changed` Toggle by a `LockIcon` before its words.
- **Four steps:** `size?: 12 | 14 | 16 | 18`, 16 unless the call site says another; there is no `stroke` prop and no glyph has a step of its own. Each step is written in `size()` (`icon.css`), so at a 20px text size they draw 15, 17.5, 20 and 22.5, the stroke still 1.25. A glyph drawn only at 12 (`ArrowsOutIcon`, `ArrowsInIcon`) is drawn with fewer parts, never with a heavier stroke.
- **Dashes are drawings,** not a prop: one dash, 2 on and 2 off as drawn, with butt caps so a round cap doesn't close the gap (`LayersDashedIcon`, `WindowsIcon`).
- **Names say what the glyph draws.** A conventional action name stays where it is the drawing's common name (Copy, Reset, Close, Check, Warning, Lock). Loupe's words never name a glyph (marks, select, panel, inspect, prop, held, scope, change, sheet, pick): a lookup that needs one, such as a prop's glyph by its kind, lives in the pattern that draws it (`prop-row`).
- **One source:** every glyph the Toolbar draws is here. Loupe's lens, its brand mark, is not a glyph: filled, outside this rule, it is the Toolbar's own, drawn above this package.

## States and ARIA

| Attribute | Draws |
| --- | --- |
| `data-icon` | A block that never shrinks in a flex line. |
| `data-size` | Its step, `12`, `14`, `16` or `18`, in `size()`. |
| `data-chevron` | A `ChevronIcon`'s direction. |

Every glyph is `aria-hidden` and `focusable="false"`: the words beside it say what it means, or a hidden label does on an icon-only button. A glyph is never the only way something is said, and never a control's only box: an icon-only control sets its own box, at least 24px.

No keys: a glyph is never a control by itself.

## Why a primitive

Patterns import only `@loupe/ui` (the primitives and the tokens) and the contract's types (Loupe's DESIGN.md "Layers"), and draw a reset, a lock, a file or a prop's glyph. The glyphs know no domain word, so they sit with the primitives.
