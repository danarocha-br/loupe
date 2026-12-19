# PanelHeader and StatusStrip

The panel's pinned header (DESIGN.md "Layout", "Select tools" and "Hide marks"). At its left, what the panel is about: while nothing is selected, the page in its capsule (Loupe's mark, the page's name, its route); with an Instance selected, Back and the component's capsule, in its hue. At its right the select tools as one radio group, Hide marks, Float panel (where the window is wide enough to dock) and Hide. Under it, the status strip says what the page is doing: picking with a tool, a dialog of the app's under the panel, or the marks hidden, each with its glyph, its line, an aside at the line's right and, for the marks, a second line.

```tsx
<PanelHeader
  view={view.header}
  mode={mode}
  armed={picking}
  marksHidden={marksHidden}
  dock={column.dockable ? { floating: column.mode === "floating" } : null}
  words={headerWords}
  onTool={onTool}
  onMarks={onMarks}
  onDock={onDock}
  onBack={() => select(null)}
  onHide={onHide}
/>
<StatusStrip view={stripView({ picking, mode, covered, marksHidden })} />
```

## Interface

- `PanelHeader`:
  - `view`: `panelView()`'s `HeaderView`:
    - `{ kind: "page", name, route }` while nothing is selected;
    - `{ kind: "instance", component, hue, title }` with an Instance selected, also once it is gone: `hue` is its component's place among the map's hues, the list's (kept from the last view once the list no longer has it), null when nothing ever gave it one; `title` its full name.
  - `mode`: the select tool checked, read by assistive tech and not drawn; `armed`: picking on the page with it, the one tool drawn with a box.
  - `marksHidden`: Hide marks pressed.
  - `dock`: Float panel, `{ floating }` pressed while the sheet floats over the page; null where the window is too narrow to dock (under 720px, the view's call), and the tool isn't drawn.
  - `words`: `panelView()`'s `HeaderWords`: Back's name and tooltip, each tool's name and tooltip (the list's `ListWords.tools`), the group's name, Hide marks', Float panel's and Hide's.
  - `onTool(mode)`, `onMarks()`, `onDock()`, `onBack()`, `onHide()`: the view picks, hides the marks, docks or floats the sheet (taking or giving back the page's column in the press, and keeping the choice in `loupe:dock`), goes back to the list and hides the panel.
- `StatusStrip`: `view`, a `StripView` decided by panel-view's `stripView()` from the view's own state, or null while there is nothing to say:
  - `kind`: `pick` (a select tool armed), `covered` (a dialog of the app's under the panel) or `marks-hidden` (Hide marks pressed). It chooses the glyph, and nothing else.
  - `text`: its line ("Click an Instance on the page", "A dialog runs under the panel", "Outlines are hidden on the page").
  - `aside`: what sits at the line's right, words or `{ key }` drawn in `kbd` ("**Esc** cancels", "hold **Alt**"); empty for none.
  - `detail`: a second line under it ("The selection stays."), or null.
- The view decides the strip and the line the announcer says, from what `panelView()` decides.

## States

| Attribute | Draws |
| --- | --- |
| `data-header` | The header row, at the sheet's top, in its 8px padding: no card, the lead and the tools straight on the ground, the tools 8px in from its end. |
| `data-header-lead` | What the panel is about, at the left, 6px between Back and the capsule; it takes what the tools leave. |
| `data-header-capsule="page"` | A header tile at least 36px high (`tile`, `--radius-2xl`, `--lift-card`), 8px in at its left: Loupe's mark, the page's name, its route; the route its tooltip. |
| `data-header-capsule="instance"`, `data-hue` | The same tile, 12px in: a swatch in the component's hue, then its name; the full name its tooltip. No swatch while `hue` is null. |
| `data-header-mark` | Loupe's mark: a 20px `logo` tile, `--radius-sm`, holding Loupe's lens (`LoupeLens`, lens/, the pill's brand mark) 14px wide in `on-logo`, centred, as on the pill. Both grow with the reader's text size. |
| `data-header-name`, `data-header-route` | The name in Title, `ink`; the route in mono, `faint`. One line, cut short from its end with an ellipsis, so the route goes first, then the name. |
| `data-header-back` | Back: a 36px square header tile (Button's `secondary`, at `--radius-2xl` on `tile`), a 14px left chevron in `icon`; hover fills `hover`. |
| `data-header-tools` | The tools at the right: 28px `md` boxes 4px apart, each an 18px glyph, hover filling `hover` and inking it. They never shrink or wrap. A focused one draws its ring and halo inside its box (`-1px`, its `focus-halo` inset), as the rows do, so it never meets the next tool. The armed tool, whose own ring is on its edge, takes its focus ring 1px outside it instead: a double ring. |
| `data-select-tools` | The select tools, two boxes of the row, 4px apart as the rest, with no wash or divider of their own. |
| `data-select-tool` with `data-checked` | The mode: nothing drawn. At rest both tools are bare glyphs, since either one arms its own mode; the start's tile says the mode. |
| `data-select-tool` with `data-armed` | Armed, waiting for a click on the page: a `select-wash` box in a 1.5px `select` ring (its `::after`'s border), the icon in `select`. |
| `data-chip-fill` with `data-filling` on the group | Only while the other tool is chosen during picking (ChipGroup's `travel`, on only while armed): the armed box stretching across under both glyphs, while the tools draw none. From rest the box appears on the tool pressed. Not under reduced motion or forced colours, where it changes where it is. |
| `data-dock` | Float panel: a tool with `PaneIcon`, the same glyph in both states; pressed (`data-pressed`), Toggle's `chosen`. |
| `data-strip-region`, `data-strip` | The strip 8px under the header: a Card (`@loupe/ui`'s, `plain`), padded 12px by 14px; `data-strip` is its kind. Glyph, line and aside on one row, 10px apart. |
| `data-strip-glyph` | The kind's glyph: `WindowsIcon` for `covered` and `EyeOffIcon` for `marks-hidden`, in an 18px box, in `icon`; Dot `current` for `pick`, in `select`, in a column its own 8px wide, 12px before the line. |
| `data-strip-text`, `data-strip-aside` | The line, which wraps: Title in `ink`, and picking, a hint, Body in `ink-soft`. The aside at its right, Small in `faint`, never wrapping, its keys in `kbd`. |
| `data-strip-detail` | The second line, 2px under the line, Small in `faint`; the glyph centres on the two lines. |

The tiles (the capsules, Back and the mark) and the tool boxes are minimum heights that follow the reader's text size, never under their token; the tool boxes keep their 28px width.

Under forced colours the capsules keep a transparent border, which they draw, the swatch draws in `CanvasText` in place of its hue, and the strip keeps Card's outline; the armed tool's ring is 2px `Highlight`, and the mode at rest draws nothing, not even ChipGroup's outline for a bare chip checked, unless it has focus; Back keeps the secondary button's `ButtonText` edge; a pressed toggle is `Highlight`.

## ARIA and keys

- A `header` element: in the panel's `section` it heads that section, and only on its own (as the tests draw it) is it the `banner` landmark. Loupe is named by that section ("Loupe"), not by an image here: the mark is decoration, `aria-hidden`, as every icon in the header is.
- The capsules are static text, not controls; each is read as its words ("Billing /org/acme/settings/billing", "Button"), and its tooltip carries what an ellipsis cut. The swatch is hidden.
- Back is a button named "All components", its tooltip naming its key, Esc, which goes back from anywhere.
- The select tools are one `radiogroup` named "Select": arrows move between the tools, Space or Enter picks one (ChipGroup). Each tool's name is hidden text, its tooltip says what it does. Armed is the page's state, said by the strip, and drawn on the tool.
- Hide marks is a toggle button (`aria-pressed`); Hide is a button, "Hide panel".
- Float panel is a toggle button named "Float panel" in both states, `aria-pressed` while the sheet floats: the press says nothing more, its pressed state is the announcement, and it stays in the same spot in both modes, so focus stays on it. Its tooltip says what a press does: "Float the panel over the page", or "Dock the panel beside the page". When the window narrows past docking while it has focus, focus goes to Hide marks, never to Hide panel, where a stray Enter would close the panel.
- Tab order: Back, the select tools (one stop), Hide marks, Float panel, Hide panel, then the strip's region and the card under it.
- The strip carries no role: the view says it through the announcer as it changes, as panel-view's `stripText` puts it, one message: the line, the aside after " · ", each key by name, then the second line ("Outlines are hidden on the page. The selection stays."). The glyph is `aria-hidden`: the words say the kind. Read in place, the line and the aside are apart (a hidden space), and the second line is its own line. Its region stays while it is empty, so the strip comes and goes inside it.

## Tests

`header.test.tsx`: Loupe's lens in the page's tile (its three filled arcs, hidden, none of the pill's parts), the page's capsule (its words, its route as the tooltip, static, the mark hidden, no image), an Instance's Back and capsule in its hue, no swatch without a hue, the Tab order, the radio group and a pick, checked and armed, Hide marks' pressed state and tooltips, Float panel's pressed state, glyph and tooltips, left out at `dock={null}`, focus on it moving to Hide marks as it goes (and nowhere when it hadn't focus), Hide, the strip in each kind (its glyph hidden, its line, its aside with its key, the marks' second line) and empty, and axe. In the CSS: the lens 14px wide, its height from its box, the tools as `md` boxes 4px apart, a focused one's ring inside its box, the tiles' and boxes' heights following the text size, the capsule's words cut short from their end, the strip on Card, each tile's and box's scaled height held to its `HEIGHT` step, and what forced colours keep.
