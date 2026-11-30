# Swatch

A small square mark set before words, in the colour it stands for: a component's hue in a list row or the header's capsule, and the legend's marks (what shows now, the app's value, on some Instances, appears on interaction). It is a `span`, always `aria-hidden`.

```tsx
<li data-hue={group.hue}>
  <Swatch />
  Button
</li>
```

## Interface

- `look`: `fill` (the default), `dashed`, `outline` or `half`.
- It draws in `currentColor`: the caller sets `color` on it or on a parent (a component's hue, a role). A swatch has no colour of its own.
- `className` and any `data-*` attribute pass through. Where it sits (a margin, a slot to line it up with other marks) and how faint it is (a hidden component's swatch at `OPACITY.hidden`) are the caller's.

## States

| Attribute | Draws |
| --- | --- |
| `data-swatch="fill"` | 10px, filled. |
| `data-swatch="dashed"` | 10px, a 1.5px dashed border and nothing inside. |
| `data-swatch="outline"` | 10px, a 1.5px solid border and nothing inside. |
| `data-swatch="half"` | 10px, a 1.5px solid border, its left half filled. |

Every look has `2xs` corners. Under forced colours each keeps its own shape: the filled square is filled in `CanvasText`, the dashed and solid borders are borders, which forced colours keep, and the half-filled square keeps its border and fills its left half in `CanvasText`. So the legend's marks stay apart where colour can't tell them apart. That is why the borders are borders and not inset shadows, which forced colours drop.

## ARIA and keys

- Always `aria-hidden`, and never focusable. A swatch is never the only way to say something: the words beside it say it (the component's name, "Shows now", "App's value", "On some", "Appears on interaction"), and the swatch repeats it in colour and shape. A caller with nothing to say in words has nothing to mark.
- No keys.

## Tests

`swatch.test.tsx` draws each look inside a real shadow root, checks that it is hidden from the accessibility tree while the words beside it are read, and runs axe. Loupe's `forced-colors.test.ts` holds the shape each look keeps under forced colours.
