# Swatch

A small square mark set before words, in the colour it stands for: a component's hue in a list row or the header's capsule, and a legend's marks.

A `span`, always `aria-hidden`, on no UI SDK part: a 10px square with `2xs` corners, filled, dashed, outlined or half filled, in `currentColor`.

## Usage

```tsx
<li data-hue={group.hue}>
  <Swatch data-row-swatch="" />
  Button
</li>
```

```css
/* The caller gives it its colour: here the row's hue. A filled swatch says CanvasText again under forced colours. */
[data-row-swatch] { color: var(--hue); }
@media (forced-colors: active) { [data-row-swatch] { color: CanvasText; } }
```

## Properties

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `variant` | `fill` `dashed` `outline` `half` | `fill` | Its shape, each drawn under States. |
| `className`, `data-*` | | | Passed through. |

It draws in `currentColor`: the caller sets `color` on it or on a parent (`var(--hue)`, a role). A swatch has no colour of its own, and a `[data-hue]` sets only `--hue`, not `color`. Where it sits (a margin, a slot to line it up with other marks) and how faint it is (an inspect-only component's swatch at `OPACITY.hidden`) are the caller's too.

## States

| Attribute | Draws |
| --- | --- |
| `data-swatch="fill"` | 10px, filled. |
| `data-swatch="dashed"` | 10px, a 1.5px dashed border and nothing inside. |
| `data-swatch="outline"` | 10px, a 1.5px solid border and nothing inside. |
| `data-swatch="half"` | 10px, a 1.5px solid border, its left half filled. |

Every variant has `2xs` corners. Every variant draws in `currentColor`, and 1.5px is its one stroke width. Under forced colours each keeps its own shape: the dashed and solid squares are borders, which forced colours keep in `CanvasText`; the filled and half-filled squares opt out of forced colours (which would drop their fills) and take `CanvasText` as their colour. So a legend's marks stay apart where colour can't tell them apart. That is why the borders are borders and not inset shadows, which forced colours drop. A `color` a caller sets on a filled or half-filled swatch itself, from a later layer, beats that `CanvasText`, and the opt-out leaves it on the reader's canvas, so the caller says `color: CanvasText` again under forced colours.

## ARIA and keys

- Always `aria-hidden`, and never focusable. A swatch is never the only way to say something: the words beside it say it (the component's name, a legend's words), and the swatch repeats it in colour and shape. A caller with nothing to say in words has nothing to mark.
- No keys.

## Tests

`swatch.test.tsx` draws each variant inside a real shadow root, checks that it is hidden from the accessibility tree while the words beside it are read, and runs axe. Loupe's `forced-colors.test.ts` holds the shape each variant keeps under forced colours.
