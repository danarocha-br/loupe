# PanelHeader and StatusStrip

The panel's pinned header card (DESIGN.md "Layout", "Select tools" and "Hide marks"). At its left, what the panel is about: while nothing is selected, the page in its capsule (Loupe's mark, the page's name, its route); with an Instance selected, Back and the component's capsule, in its hue. At its right the select tools as one radio group, Hide marks and Hide. Under it, the status strip says what the page is doing: picking with a tool, a dialog of the app's under the panel, or the marks hidden.

```tsx
<PanelHeader
  view={view.header}
  mode={mode}
  armed={picking}
  marksHidden={marksHidden}
  words={headerWords}
  onTool={onTool}
  onMarks={onMarks}
  onBack={() => select(null)}
  onHide={onHide}
/>
<StatusStrip parts={stripParts({ picking, mode, covered, marksHidden })} />
```

## Interface

- `PanelHeader`:
  - `view`: `panelView()`'s `HeaderView`:
    - `{ kind: "page", name, route }` while nothing is selected;
    - `{ kind: "instance", component, hue, title }` with an Instance selected, also once it is gone: `hue` is its component's place among the map's hues, the list's (kept from the last view once the list no longer has it), null when nothing ever gave it one; `title` its full name.
  - `mode`: the select tool checked; `armed`: picking on the page with it.
  - `marksHidden`: Hide marks pressed.
  - `words`: `panelView()`'s `HeaderWords`: Back's name and tooltip, each tool's name and tooltip (the list's `ListWords.tools`), the group's name, Hide marks' and Hide's.
  - `onTool(mode)`, `onMarks()`, `onBack()`, `onHide()`: the view picks, hides the marks, goes back to the list and hides the panel.
- `StatusStrip`: `parts`, `panelView()`'s `StripPart[]` (words, or `{ key }` drawn in `kbd`), or null.
- The view decides the strip and the line the announcer says, from what `panelView()` decides.

## States

| Attribute | Draws |
| --- | --- |
| `data-header` | The card: 40px high, at the sheet's top, in its 8px padding, 14px of text inset, `--radius-card`. |
| `data-header-lead` | What the panel is about, at the left, 6px between Back and the capsule; it takes what the tools leave. |
| `data-header-capsule="page"` | A 36px header tile (`tile`, `--radius-2xl`, `--lift-card`), 8px in at its left: Loupe's mark, the page's name, its route; the route its tooltip. |
| `data-header-capsule="instance"`, `data-hue` | The same tile, 12px in: a swatch in the component's hue, then its name; the full name its tooltip. No swatch while `hue` is null. |
| `data-header-mark` | Loupe's mark: a 20px `logo` tile, `--radius-sm`, holding the 14px magnifier in `on-logo`. |
| `data-header-name`, `data-header-route` | The name in Title, `ink`; the route in mono, `muted`. Each is cut short with an ellipsis, the route first. |
| `data-header-back` | Back: a 36px square header tile (Button's `secondary`, at `--radius-2xl` on `tile`), a 14px left chevron in `icon`; hover fills `hover`. |
| `data-header-tools` | The tools at the right, 2px apart; they never shrink. |
| `data-select-tools` | The select tools in a pill of `--tools-wash`, 2px inside it. |
| `data-select-tool` with `data-checked` | The mode: `tile`, an `ink` icon, a 1px `stroke` ring (its `::after`'s border). |
| `data-select-tool` with `data-armed` | Armed, waiting for a click on the page: a 1.5px `select` ring, the icon in `select`. |
| `data-header-divider` | A 1px × 16px rule between the select tools and Hide marks. |
| `data-strip-region`, `data-strip` | The strip 8px under the header: a `--shown` well, `--radius-status`, Small. |

Under forced colours the card and the capsule keep a transparent border, which they draw; the mode's ring is 2px `ButtonText`, the armed one's `Highlight`; Back keeps the secondary button's `ButtonText` edge.

## ARIA and keys

- A `header` element: in the panel's `section` it heads that section, and only on its own (as the tests draw it) is it the `banner` landmark. Loupe is named by that section ("Loupe"), not by an image here: the mark is decoration, `aria-hidden`, as every icon in the header is.
- The capsules are static text, not controls; each is read as its words ("Billing /org/acme/settings/billing", "Button"), and its tooltip carries what an ellipsis cut. The swatch is hidden.
- Back is a button named "All components", its tooltip naming its key, Esc, which goes back from anywhere.
- The select tools are one `radiogroup` named "Select": arrows move between the tools, Space or Enter picks one (ChipGroup). Each tool's name is hidden text, its tooltip says what it does. Armed is the page's state, said by the strip, and drawn on the tool.
- Hide marks is a toggle button (`aria-pressed`); Hide is a button, "Hide panel".
- Tab order: Back, the select tools (one stop), Hide marks, Hide panel, then the strip's region and the card under it.
- The strip carries no role: the view says it through the announcer as it changes, as `panelView()`'s `stripText` puts it. Its region stays while it is empty, so the line comes and goes inside it.

## Tests

`header.test.tsx`: the page's capsule (its words, its route as the tooltip, static, the mark hidden, no image), an Instance's Back and capsule in its hue, no swatch without a hue, the Tab order, the radio group and a pick, checked and armed, Hide marks' pressed state and tooltips, Hide, the strip with its key and empty, and axe.
