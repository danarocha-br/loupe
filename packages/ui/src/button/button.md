# Button

Runs an action: Reset all, Discard, a prop's Reset, Widen, Copy, the header's Hide panel, Back.

A native button on UI SDK's `@ui-sdk/react/button`, behind Loupe's own interface, with the looks DESIGN.md's "Buttons" names: five looks at two heights, round or not.

## Usage

```tsx
<Button onClick={discard}>Discard</Button>
<Button look="select" onClick={widen}>
  <ArrowsOutIcon size={12} />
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

## Properties

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `look` | `primary` `secondary` `soft` `select` `tool` | `soft` | What the action is: the main one, a way out, a quiet one, a change to the selection, or a bare glyph. Each look's fill and hover are under States. |
| `size` | `md` `lg` | `lg` for primary and secondary, else `md` | Its height: `md` 28px, `lg` 36px. A corner and a type step follow it: `md` has `md` corners and Control words, `lg` has `lg` corners and Body Strong words. |
| `round` | `boolean` | `false` | Fully round corners at any width: Undo, the round copy button, a switch row's Reset. |
| `iconOnly` | `boolean` | `false` | Square, its width its height. It doesn't imply round: pass `round` too for a circle. Name it with an `sr-only` span or `aria-label`. |
| `type` | `button` `submit` | `button` | |
| `disabled` | `boolean` | `false` | Presses do nothing. Natively disabled, out of the tab order, unless `focusableWhenDisabled`. |
| `focusableWhenDisabled` | `boolean` | `false` | Disabled, it stays focusable and in the tab order, `aria-disabled` instead of the native attribute (UI SDK's option). For a button that turns disabled as it is pressed: a flag's Clear while its write runs, Copy Proposal's Copy with these details and Try again while a copy is out. A natively disabled button that has focus drops it to the page; this one keeps it. |
| `onClick` | `(event) => void` | | What a press does. Its return value is ignored, so a press is never left pending: UI SDK would hold a button whose handler returns a Promise (the command's Copy returns the clipboard's), and Loupe's actions say their own progress. |
| `ref`, `title`, `aria-*`, `data-*` | | | Passed through, with the other button props. |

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

Any look, at either size, also takes:

| Attribute | Draws |
| --- | --- |
| `data-round` | `full` corners. |
| `data-icon-only` | A square at its height. |
| `data-disabled` | 45% opacity, and no hover. UI SDK's own, natively disabled or focusable. |
| `data-pending` | Never shows: a press is never left pending. UI SDK's own. |
| `:focus-visible` | The stylesheet's focus ring. |

Under forced colours every look with a fill or a ring (all but `tool`) keeps a `ButtonText` edge.

A pattern that gives a button its own background (`[data-command-copy]`, `[data-header-back]`) restates its hover: the patterns' rules come after the `primitives` layer, so their background would beat the layer's hover.

## ARIA and keys

A native `button`, named by its text. **Enter** and **Space** press it. **Escape** is not its. Disabled, it is `disabled`, or with `focusableWhenDisabled` `aria-disabled="true"` and still a tab stop, where a click, Enter and Space neither run it nor submit its form.

## Tests

`button.test.tsx` draws it inside a real shadow root, by role, with `user-event` and axe.
