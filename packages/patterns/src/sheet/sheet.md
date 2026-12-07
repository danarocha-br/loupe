# Sheet

The panel's sheet (DESIGN.md "Layout", "Collapsed"): a grey sheet 8px in from the window's top, right and bottom, a window with four round corners and a lift of its own, in one of two modes. **Docked**, it runs the window's height in the column the page makes room for; **floating**, it stands over the page and hugs its content, up to the window's height less its margins. The header and its strip at its top and the footer card at its foot stay; the middle between them scrolls, its cards keeping their height. In a window too low to leave the middle 36px (more with a larger text size) between them, the whole sheet scrolls instead, so nothing is cut off. In either mode it slides out of the window's right edge as it opens, and back into it on Hide, quicker. When Float panel switches its mode while it is open, only its bottom edge moves: its height goes from where it stands to the new mode's.

```tsx
<Sheet
  mode={column.mode}
  restored={restored}
  switching={column.switching}
  peeking={peeking}
  closing={closing}
  width={column.width}
  words={sheetWords}
  middleRef={middle}
  header={<><PanelHeader … /><StatusStrip … /></>}
  footer={<PanelFooter … />}
>
  {cards}
</Sheet>
```

The view keeps what moves it: it says whether the sheet came back with the page's load or a press opened it, decides the mode from the one kept in this browser (`loupe:dock`, docked on a first visit) and the window's width (under 720px it floats, whatever was kept), measures the column (`dock.ts`), holds Alt for a peek, and on Hide waits for the drawer's own `transitionend` before the page takes its column back (`index.tsx`). The pattern says it through attributes, and its CSS times the drawer.

## Interface

- `mode`: `docked`, in the column the page makes room for, or `floating`, over the page.
- `restored`: the sheet was left open and came back with the page as it loaded, so it is simply there in its first frame and doesn't slide or fade in; false (the default) when a press opened it, and the drawer comes in.
- `switching`: the last change of `mode` was a press of Float panel, so the height moves; false (the default) when the window changed it, crossing 720px, and the height is the new mode's at once.
- `peeking`: Alt held, to see through to what runs under the column.
- `closing`: Hide was pressed: the drawer slides out, and the sheet is inert meanwhile.
- `width`: its width in px, the view's: 360, 400 from a 1600px window, never more than the window less its 8px margins.
- `words`: `panelView()`'s `SheetWords`: its name, and the hint it shows while Alt is held (`peek`: the key, "Alt", and "Release to bring it back").
- `middleRef`: the middle, which the view scrolls back to the top on a new selection.
- `header`, `footer`, `children`: the header and its strip, the footer card, and the middle's cards.

## States

| Attribute | Draws |
| --- | --- |
| `data-sheet` | The sheet: fixed 8px in from the window's top, right and bottom, 8px inside, on `--ground`, its four corners `--radius-3xl`, lifted by `--lift-window`, whose ring is its edge. Its text is the panel's base, Body in `--ink`, paragraphs `text-wrap: pretty`. Opened by a press, it slides in from the right (`@starting-style`, its width and 68px out, past the reach of its lift) on `--duration-open` and `--ease-drawer`. |
| `data-mode="docked"` | Docked: the sheet as it is, the window's height. |
| `data-mode="floating"` | Floating: as tall as its content, up to the window's height less 16px, the middle scrolling past that. |
| `data-restored` | Left open, back with the page's load: no starting style, so it is drawn where it ends from its first frame, with no slide and no fade. It changes nothing once the sheet is there. |
| `data-switching` | Float panel pressed while open, set by the pattern itself: the height, set inline from where it stood to the new mode's, moves on `--duration-open` and `--ease-drawer`, the same both ways, beside the slide and the fade; the middle fills it, so the footer rides the bottom edge. Gone, and the height let go to auto, on the height's `transitionend` (or 380ms on, should it never come). |
| `data-peek` | Alt held: the sheet turns to glass over the app, no pointer. Its ground is `--peek-glass` and its edge `--peek-glass-edge` with `--peek-glass-line` outside it (the peek's fixed marks, the same over a light app and a dark one); what it held steps out (`opacity: 0`), and the ghost and the hint take its place. Forced colours would make the glass opaque, so there the sheet fades to 0.08 as it did, without them. |
| `data-peek-ghost` | The ghost, only while peeking, `aria-hidden`: a schematic of the parts, whatever they hold, in `--peek-ghost-edge` rings with `--peek-ghost-line` beside them: `data-peek-head` (the header's tile, 140 × 36, and its three 16px tools), `data-peek-list` (the list's card, with three row lines) and `data-peek-foot` (the footer's card, 48 high). |
| `data-peek-hint` | The hint, only while peeking, `aria-hidden`: a 36px pill in the `inverse` roles like the toast, bottom centre, over the footer's ghost: its `data-peek-key` ("Alt", Mono Small on `--on-inverse` at 16%) and "Release to bring it back" in Small, `--on-inverse-muted`. The status strip says "hold Alt" for a reader; the hint is for the eye. |
| `data-closing` | Hide pressed: back out of the right edge, as far as it came, on `--duration-close` and `--ease-land`, no pointer. |
| `data-sheet-middle` | The middle: it scrolls, running to the sheet's sides, its cards 8px apart and 8px in, each keeping its height (`flex: none`), with a thin scrollbar in `--stroke`. At least 36px high, following the reader's text size; where that doesn't fit, the sheet scrolls. |

Reduced motion fades the drawer in and out (`--duration-fade`) instead of sliding it, and a switch changes the height at once. Under forced colours, which drop the shadow that edges it, it keeps a transparent border they draw.

## The switch's height

The pattern moves the height itself, measured rather than through `interpolate-size`, so every browser moves the same. On a change of `mode` with `switching`, it reads the height it stood at (the last mode's layout, or where a move under way has it, so a second press turns round from there), lets the new mode lay it out to read the target (the window's height less 16px, or its content's, up to that), sets the first, then the second, which `data-switching` transitions, and lets go to auto at the end. It never moves the height otherwise: not on a change of content (a pick, Back, a fold), not when the window crosses 720px, not under reduced motion, not on a first draw. Mid-move, other cards in the middle or a resized window let it go to its new height at once, and reduced motion turned on stops it there, since its transitions apply only where motion is wanted. Hide mid-move stops the height where it is, and the drawer slides out at it, `data-switching` kept so the footer stays on its bottom edge. The page's column isn't the pattern's: the view takes or gives it back in the press itself, so the page jumps in the click and the sheet is what moves.

## ARIA and keys

- A `section` named "Loupe": a region landmark holding the panel.
- `inert` while it closes, so focus and a click can't land in a drawer on its way out; the view moves focus to the pill.
- The sheet takes no keys of its own. Alt is the view's, on the window.
