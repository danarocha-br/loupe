# Legend

What a chip's marks mean, said once, on a row of its own under the Inspector's option rows (DESIGN.md "Property rows"): the filled square of what shows now (on all, across several Instances), the ringed one of a value only some of them hold, the dashed one of the app's value once an Override replaces it, and the dot of the design system's default.

```tsx
{legend && <Legend words={inspectorWords} marks={legend} />}
```

## Interface

- `words`: `InspectorWords.legend` (`shown`, `shownAll`, `some`, `app`, `default`).
- `marks`: `panelView()`'s `LegendMarks`, the marks the card's chips draw. `several`: at a scope, so what shows reads `shownAll` ("Shows on all"). `some`, `app` and `default`: each said only when a chip draws it.

## States

| Attribute | Draws |
| --- | --- |
| `data-legend` | A row 34px at least, its words 42px in (under the rows' names), 11px faint, wrapping 2px by 8px. |
| `data-legend-mark="shown"` | A Swatch `fill`, in `chosen`. |
| `data-legend-mark="some"` | A Swatch `outline` in `mixed-edge`, filled `mixed`, as its chip is. |
| `data-legend-mark="app"` | A Swatch `dashed`, in `changed`. |
| `data-legend-mark="default"` | A 4px dot in `faint`, 2px corners. |

Under forced colours each square keeps its own shape (the Swatch's: filled, bordered, dashed), "on some" with a dotted border as its chip has, and the dot is drawn in `CanvasText`.

## ARIA and keys

Hidden from assistive technology: each chip says its own marks, in words, in its name and tooltip. No keys.

## Tests

`legend.test.tsx`: the marks, their Swatch variants and their words, one Instance's and several's, each only when asked, hidden, and axe.
