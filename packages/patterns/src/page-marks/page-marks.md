# The page's marks: PageOutline, ChangeOutline, PickTag

What Loupe draws over the app, outside the panel (DESIGN.md "On the page"). The outlines are marks: they sit on the app, not on the panel, so they are one fixed pair, ink (`--page-ink`) with a 1px opaque white keyline (`--page-halo`) outside it, the same in either panel theme; the stroke says the meaning, with no wash and no hue. The two tags are words, so they draw in the system's roles and follow the panel's theme.

```tsx
<PageOutline kind="ring" box={outline(ring)} quiet={false} tag={{ name: label, size: labelSize(ring), ...labelPlace(ring) }} />
<ChangeOutline keys="1 3" box={outline(pin)} quiet={quiet(pin.id)} />
<PickTag ref={tagRef} id={id} name="Button" detail="4 from this call site" place={tagPlace(…)} />
```

The view (`highlight.tsx`) reads the page and measures each box, again whenever the page signal says one may have moved; while the page scrolls it moves the marks it drew by the scroll (their `translate`, through each one's `ref`) and measures them again once the scroll settles; it places the tags (`labelPlace`, `tagPlace`), and times a change's outlines (they linger, then step back). The patterns draw those boxes and `panelView()`'s words (`OutlineWords`: the size's, "32 × 32"). A pattern never reads the page.

## Interface

- `PageOutline`: `kind` (`ring`, `member`, `out`, `hover`, `pick`), `box` (its place in the window, already stood off the Instance by 3px), `quiet`, `tag`: the selected Instance's size tag (its `name` and its `size`, and whether it goes `below` the outline and from its `start`), or null, and `ref`, through which the view moves it with a scroll.
- `ChangeOutline`: `keys` (the numbers of the changes that reach it, "1 3"), `box`, `quiet`, and `ref`, as PageOutline's.
- `PickTag`: `id` (the Instance it names), `name`, `detail` (or null), `place` (its top left), and `ref`, from which the view reads its size and through which it moves the tag with a scroll.

## States

| Attribute | Draws |
| --- | --- |
| `data-ring="ring"` | The selected Instance: a 2px solid `--page-ink` outline, `--radius-ring` corners, a 1px `--page-halo` keyline outside it. |
| `data-ring="pick"` | Picking, what a click would select: the same 2px solid outline as the selection, with no wash. |
| `data-ring="member"`, `data-mark` | Another Instance a selection or a change reaches: 1.5px **dashed** `--page-ink`, the same keyline. A change's outline fades in (`--duration-fold`). |
| `data-ring="out"`, `data-ring="hover"` | Left out of the scope, or named by a row of the panel: 1.5px **dotted** `--page-ink`, the same keyline. |
| `data-quiet` | Stepped back once its change has landed: it fades out over `--duration-quiet`. |
| `data-ring-label` | The size tag: a 24px `tile` with a 1px `edge` ring, `--radius-md` corners and `--page-pick-shadow`, on the outline's top right; its `data-tag-name` in Control and `ink`, its `data-tag-detail` (the size) in Small, `muted`, tabular figures, 6px apart. |
| `data-below`, `data-at-start` | Under the outline near the window's top; from its left where ending at its right would run off the left edge. |
| `data-pick-tag` | The pick tag: the same tile as the size tag, its `data-tag-name` the component and its `data-tag-detail` (when there is one) what a click would do beyond it. |

Reduced motion takes the fades away: marks come and go at once.

Forced colours draw every outline in CanvasText and drop the shadows, the keyline and the tags' fills. The size tag and the pick tag keep a 1px border they draw, and the dotted marks turn GrayText so they stay apart from the members' dashes.

## ARIA and keys

- Every mark is `aria-hidden`: they are for the eye. The panel says what is selected, what a scope reaches and what a change reached, and the status strip says what picking does.
- None takes a pointer (`pointer-events: none`), so a click goes to the app or to the picker beneath.
