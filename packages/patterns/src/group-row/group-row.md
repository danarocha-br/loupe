# GroupRow

One component on the page, a row of "On this page" (DESIGN.md "On this page", Rows option B): a swatch in its hue, its name, a bar for its share of the most used component, its count, and under the name only what is exceptional. Opened, its call sites as cards (SiteCard), then the Instances that hold an Override but aren't mounted now.

```tsx
<GroupRow
  group={group}
  lit={lit === group.component}
  words={inspectorWords}
  onPoint={point}
  onSite={(site) => select(site.select, site.ids.length > 1 ? "many" : undefined)}
  onInstance={(id) => select(id)}
  onHover={outline}
/>
```

## Interface

- `group`: `panelView()`'s `GroupItem`: `component`, `count` ("×7"), `share`, `hue`, `inspectOnly` (`ListWords.onPage.inspectOnly`, "inspect only", or null), `verdict`, `statusTitle` (the row's tooltip), `notes` (`not-generated`, `overrides`, `stale`, `not-mounted`), `sitesText`, `sites` and `instances`. The verdict draws no chip: "Not generated yet" is a note, and the command to run is the tooltip.
- `lit`: its component is pointed at, here or on the page map.
- `words`: the Inspector's `change`, for the change numbers an unmounted Instance holds.
- `onPoint(group | null)`, `onSite(site)`, `onInstance(id)`, `onHover(ids)`.

## States

| Attribute | Draws |
| --- | --- |
| `data-group-row`, `data-hue` | The list item, its `--hue` one of the map's: the Swatch's, the bar's share's and the call sites' dots'. |
| `data-lit`, a pointer over the trigger | The `hover` wash in `xl` corners, 2px inside the row, the card's ground ringing it; the whole row stays the target. |
| `:focus-visible` | A button's focus drawn inside the row, lit or not, since the row runs to the card's clipped edges: the 1px `focus` ring 4px in, its `focus-halo` outside it out to the row's edge, with no wash; under the pointer the wash fills inside the ring. Focus lights the component, and the light can go while focus stays, so the lit wash would flip the row between two looks. |
| Collapsible's `data-open` | The chevron, in `tool`, pointing down after the count. No wash and no edge: the opened row lies on the card's white. Closed, no chevron. |
| `data-inspect-only` | The name in `muted`, the swatch and the bar's share at `--opacity-hidden`; an eye in `icon-faint` after the name, and "inspect only" for assistive technology. |
| `data-group-name` | Title, breaking between its words, and within one only where its column is narrower than the word. |
| `data-group-bar` | 56 × 3px on `track` with `2xs` corners, its share in its hue. |
| `data-group-count` | Mono, tabular, `faint`, four figures wide at least, so the closed rows' bars stand in one column; the open row's bar and count move left to make room for its chevron. |
| `data-group-notes`, `data-note` | Under the name, the row's width: Meta, `muted`, wrapping, a `·` after each but the last (drawn with CSS, its alternative text empty). `overrides` in `changed-text`; `not-generated`, `stale` and `not-mounted` neutral, since amber means changed. Hidden while empty. |
| `data-group-sites`, `data-group-sites-head` | Opened: "3 call sites · pick one to inspect" in Small, `faint`, over the cards, 8px apart, 6px in from the row's sides. |
| `data-group-unmounted`, `data-group-site` | An unmounted Instance: its change numbers, its call site and key in 11px mono, its tags, 32px at least; what it holds under it (Marks' `HeldValues`). |

The trigger's grid is `mark name bar count / . notes notes notes`, with a chevron column once open: an 18px swatch column under the card head's glyph, 10px gaps (12 either side of the bar), 12px 14px padding, 42px for a row with no notes. The swatch, the bar, the count and the chevron stand on the name's line, and the notes run under them, so "Not generated yet · Source changed" holds one line. In a row 15em of the panel's body text or narrower, as in a 320px window at twice the default text, the bar and the count take a line of their own under the name, from its left edge, and the notes follow; the chevron stays on the name's line. Under forced colours the wash drops and the swatch is `CanvasText`.

## ARIA and keys

- A list item. Its trigger is the Collapsible's, a button with `aria-expanded`, named by its contents: the name, "inspect only" when it is (an `sr-only` span, since the grey and the eye are the look alone), the count and the notes. Its tooltip, its description, is why it is inspect only, or the command for "Not generated yet". The bar and the eye are hidden: the count and the name say them.
- Pointing at or focusing the trigger calls `onPoint`, which lights the component's blocks on the map and outlines its Instances on the page.
- Enter or Space opens and closes it. An unmounted Instance is a button that inspects it.

## Tests

`group-row.test.tsx`: the name, count and notes, the hue and the hidden swatch, the eye, its name and its reason, the `not-generated` note with no chip and no dot, amber on the changed Instances' note alone, the narrow row's two lines, lit, pointing, opening to the call sites and picking, an unmounted Instance, and axe closed and open.
