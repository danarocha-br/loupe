# The page's marks: PageOutline, ChangeOutline, PickTag, PickSize

What Loupe draws over the app, outside the panel (DESIGN.md "On the page"). The marks sit on the app, not on the panel, so their colours are fixed, the same in either panel theme. What is selected and what the pointer is on are outlined in the light theme's `select` blue (`--page-select`), since dark's is lost on a light page; what a change reached, in ink (`--page-ink`), since blue is the selection. The blue holds on a light page and a dark one alike; the ink, lost on a dark page, has a 1px opaque white keyline (`--page-halo`) beside it. The stroke says the meaning, with no wash; the selection and what it reaches also take thin corner marks just outside their line, a detail. The selection's tag is the chip that named it while picking, so the name doesn't change looks as it is clicked; both tags and the pointer's size are drawn in the same blues.

```tsx
<PageOutline kind="ring" box={outline(ring)} quiet={false} tag={{ name: label, size: labelSize(ring), ...labelPlace(ring, pageWidth) }} />
<ChangeOutline keys="1 3" box={outline(pin)} quiet={quiet(pin.id)} />
<PickTag ref={tagRef} id={id} name="Button" detail="4 from this call site" place={tagPlace(…)} />
<PickSize ref={sizeRef} size="32 × 32" place={sizePlace(…)} />
```

The view (`highlight.tsx`) reads the page and measures each box, again whenever the page signal says one may have moved; while the page scrolls it moves the marks it drew by the scroll (their `translate`, through each one's `ref`) and measures them again once the scroll settles; it places the tags (`labelPlace`, `tagPlace`, `sizePlace`), and times a change's outlines (they linger, then step back). The patterns draw those boxes and `panelView()`'s words (`OutlineWords`: the size's, "32 × 32"). A pattern never reads the page.

## Interface

- `PageOutline`: `kind` (`ring`, `member`, `out`, `hover`, `pick`), `box` (its place in the window, already stood off the Instance by 3px; on its own edge for `hover` and `pick`), `quiet`, `tag`: the selected Instance's tag (its `name` and its `size`, and whether it goes `below` the outline and ends at its `end`), or null, and `ref`, through which the view moves it with a scroll.
- `ChangeOutline`: `keys` (the numbers of the changes that reach it, "1 3"), `box`, `quiet`, and `ref`, as PageOutline's.
- `PickTag`: `id` (the Instance it names), `name`, `detail` (or null), `place` (its top left), and `ref`, from which the view reads its size and through which it moves the tag with a scroll.
- `PickSize`: `size` (the Instance's size, worded), `place`, and `ref`, as PickTag's.

## States

| Attribute | Draws |
| --- | --- |
| `data-ring="ring"` | The selected Instance: a 2px solid `--page-select` outline, `--radius-md` corners; and 1.5px corner marks 2px outside the line, round its curve alone (10px arms) and concentric with it. The corners are the border of its `::before`, masked to a square at each corner, so the mask leaves its tag standing outside the box. |
| `data-ring="hover"`, `data-ring="pick"` | What the pointer is on, by a row of the panel or picking: a 1px solid `--page-select` line with square corners. |
| `data-ring="member"` | Another Instance the selection reaches: 1.5px **dashed** `--page-select`, and solid 1px corner marks 2px outside it, 9px arms. |
| `data-ring="out"` | Left out of the scope: 1.5px **dotted** `--page-select`, with no corners. |
| `data-mark` | An Instance a change reaches: 1.5px **dashed** `--page-ink`, with a 1px `--page-halo` keyline outside it, since ink is lost on a dark page; the blue lines hold 3:1 on white and on black, and take none. It fades in (`--duration-fold`). |
| `data-quiet` | Stepped back once its change has landed: it fades out over `--duration-quiet`. |
| `data-ring-label` | The selection's tag: the pick tag's chip (below), its `data-tag-name` the component and its `data-tag-detail` the size, in tabular figures, over its top left corner mark, 2px off it and flush with its edge. |
| `data-below`, `data-at-end` | Under the outline near the window's top; ending at its right where starting at its left would run off the page's right edge. |
| `data-pick-tag` | The pick tag, and the selection's: a 20px chip filled `--page-select-text` (a step deeper than `--page-select`, so it carries words), `--radius-sm` corners, its words in `--page-halo`: its `data-tag-name` the component, in Label, and its `data-tag-detail` (when there is one) what a click would do beyond it, in Meta. |
| `data-pick-size` | The size of the Instance under the pointer: a 20px pill, `--page-select-text` in Mono Small on `--page-select-wash`, edged in `--page-select`. |

Reduced motion takes the fades away: marks come and go at once.

Forced colours draw every outline in CanvasText and drop the shadows, the ink outlines' keyline and the tags' fills. The selection's tag, the pick tag and the pick's size keep a 1px border they draw, and the dotted marks turn GrayText so they stay apart from the members' dashes. The pointer's line is told from the selection's by its width.

## ARIA and keys

- Every mark is `aria-hidden`: they are for the eye. The panel says what is selected, what a scope reaches and what a change reached, and the status strip says what picking does.
- None takes a pointer (`pointer-events: none`), so a click goes to the app or to the picker beneath.
