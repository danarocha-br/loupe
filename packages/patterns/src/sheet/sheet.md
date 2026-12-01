# Sheet

The panel's sheet (DESIGN.md "Layout", "Opening and closing"): a grey sheet 8px in from the window's top, right and bottom, in one of two modes. **Docked**, it runs the window's height in the column the page makes room for; **floating**, it stands over the page and hugs its content, up to the window's height less its margins. The header card and its strip at its top and the footer card at its foot stay; the middle between them scrolls, its cards keeping their height. It slides out of the window's right edge as it opens, and back into it on Hide, quicker.

```tsx
<Sheet
  mode={column.mode}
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

The view keeps what moves it: it decides the mode from the one kept in this browser (`loupe:dock`, docked on a first visit) and the window's width (under 720px it floats, whatever was kept), measures the column (`dock.ts`), holds Alt for a peek, and on Hide waits for the drawer's own `transitionend` before the page takes its column back (`index.tsx`). The pattern says it through attributes, and its CSS times the drawer.

## Interface

- `mode`: `docked`, in the column the page makes room for, or `floating`, over the page.
- `peeking`: Alt held, to see through to what runs under the column.
- `closing`: Hide was pressed: the drawer slides out, and the sheet is inert meanwhile.
- `width`: its width in px, the view's: 360, 400 from a 1600px window, never more than the window less its 8px margins.
- `words`: `panelView()`'s `SheetWords`, its name.
- `middleRef`: the middle, which the view scrolls back to the top on a new selection.
- `header`, `footer`, `children`: the header card and its strip, the footer card, and the middle's cards.

## States

| Attribute | Draws |
| --- | --- |
| `data-sheet` | The sheet: fixed 8px in from the window's top, right and bottom, 8px inside, on `--ground`, its left corners `--radius-sheet`, edged by `--edge`. Its text is the panel's base, Body in `--ink`, paragraphs `text-wrap: pretty`. It slides in from the right (`@starting-style`) on `--duration-open` and `--ease-drawer`. |
| `data-mode="docked"` | Docked: the sheet as it is, the window's height. |
| `data-mode="floating"` | Floating: as tall as its content, up to the window's height less 16px, the middle scrolling past that; four `--radius-3xl` corners and the `--lift-window` lift. |
| `data-peek` | Alt held: nearly see-through (0.08) and no pointer. |
| `data-closing` | Hide pressed: out of the right edge on `--duration-close` and `--ease-land`, no pointer. |
| `data-sheet-middle` | The middle: it scrolls, running to the sheet's sides, its cards 8px apart and 8px in, each keeping its height (`flex: none`), with a thin scrollbar in `--rule-strong`. |

Reduced motion fades the drawer in and out (`--duration-fade`) instead of sliding it. Under forced colours, which drop the shadow that edges it, it keeps a transparent border they draw.

## ARIA and keys

- A `section` named "Loupe": a region landmark holding the panel.
- `inert` while it closes, so focus and a click can't land in a drawer on its way out; the view moves focus to the pill.
- The sheet takes no keys of its own. Alt is the view's, on the window.
