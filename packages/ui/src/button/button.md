# Button

Runs an action: Reset all, Discard, a prop's Reset, Widen, Copy, the header's Hide panel, Back. It is a native button on UI SDK's `@ui-sdk/react/button`, behind Loupe's own interface, with the looks DESIGN.md's "Buttons" names.

```tsx
<Button onClick={discard}>Discard</Button>
<Button look="select" onClick={widen}>
  <ArrowIcon size={14} />
  Widen to All on page · 7
</Button>
<Button look="secondary" onClick={cancel}>Cancel</Button>
<Button look="primary" type="submit">Copy with these details</Button>
<Button round size="lg" onClick={undo}>Undo</Button>
<Button look="tool" iconOnly onClick={hide} title="Hide the panel">
  <CloseIcon size={18} />
  <span className="sr-only">Hide panel</span>
</Button>
```

## Interface

- `look`: `primary`, `secondary`, `soft` (the default), `select` or `tool`.
- `size`: `md` (28px) or `lg` (36px). A corner and a type step follow the height: `md` has `md` corners and Control words, `lg` has `lg` corners and Body Strong words. Primary and secondary are `lg` unless given, the rest `md`.
- `round`: fully round corners at any width (Undo, the round copy button, a switch row's Reset).
- `iconOnly`: square, its width its height. It no longer implies round: pass `round` too for a circle. Name it with an `sr-only` span or `aria-label`.
- `type`: `button` (the default) or `submit`.
- `disabled`: natively disabled, out of the tab order.
- `onClick(event)`: what a press does. Its return value is ignored, so a press is never left pending: UI SDK would hold a button whose handler returns a Promise (the command's Copy returns the clipboard's), and Loupe's actions say their own progress.
- `ref`, `title`, `aria-*`, `data-*` and the other button props pass through. A caller's `aria-disabled` stays (Copy Proposal's popover keeps its buttons focusable while a copy runs).

## States

Every state is an attribute, and `button.css` styles the attributes:

| `data-look` | Draws | Hover |
| --- | --- | --- |
| `primary` | The `primary` fill, `on-primary` words. Copy with these details, a held record's Keep. | Brightens in light (1.3), dims in dark (0.92). |
| `secondary` | `raised`, `ink` words, the card's lift in light and an `edge` ring in dark. Cancel, Try again, Clear flag previews. | `hover`. |
| `soft` | A `sunk` fill, `ink` words. Discard, Reset this scope. | `hover`. |
| `select` | `select-wash`, a `select-edge` ring, `select-text` words. Widen, Narrow. | Its wash laid twice. |
| `tool` | A bare glyph in `tool`, in its box (28px at `md`, past the 24px target); or a glyph and its word, as a prop's Reset carries in its held notice and a flag's Clear on its line. | `hover`, the glyph `ink`. |

| `data-size` | Height | Corners | Words |
| --- | --- | --- | --- |
| `md` | 28px (`height-md`) | `md` 8 | `--font-control` (12/500) |
| `lg` | 36px (`height-lg`) | `lg` 10 | `--font-body-strong` (13/500) |

`data-round` gives `full` corners; `data-icon-only` makes it square at its height. `:disabled` (the browser's) drops it to 45% opacity; `data-pending` (UI SDK's) never shows, since a press is never left pending. Focus is the stylesheet's `:focus-visible` ring. Under forced colours every look with a fill or a ring (all but `tool`) keeps a `ButtonText` edge.

A pattern that gives a button its own background (`[data-command-copy]`, `[data-header-back]`) restates its hover: the patterns' rules come after the `primitives` layer, so their background would beat the layer's hover.

## ARIA and keys

A native `button`, named by its text. **Enter** and **Space** press it. **Escape** is not its.

## Tests

`button.test.tsx` draws it inside a real shadow root, by role, with `user-event` and axe.
