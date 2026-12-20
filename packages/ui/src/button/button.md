# Button

Runs an action: Reset all, Discard, a prop's Reset, Widen, Copy, the header's Hide panel, Back.

A native button on UI SDK's `@ui-sdk/react/button`, behind Loupe's own interface, with the variants DESIGN.md's "Buttons" names: five variants at two heights.

## Usage

```tsx
<Button onClick={discard}>Discard</Button>
<Button variant="select" onClick={widen}>
  <ArrowsOutIcon size={12} />
  Widen to All on page · 7
</Button>
<Button variant="secondary" onClick={cancel}>Cancel</Button>
<Button variant="primary" type="submit">Copy with these details</Button>
<Button variant="secondary" onClick={undo}>Undo</Button>
<Button variant="tool" iconOnly onClick={hide} title="Hide the panel">
  <CloseIcon size={18} />
  <span className="sr-only">Hide panel</span>
</Button>
```

## Properties

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `variant` | `primary` `secondary` `soft` `select` `tool` | `soft` | What the action is: the main one, a way out, a quiet one, a change to the selection, or a bare glyph. Each variant's fill and hover are under States. |
| `size` | `md` `lg` | `lg` for primary and secondary, else `md` | Its height: `md` 28px, `lg` 36px. A corner and a type step follow it: `md` has `md` corners and Control words, `lg` has `lg` corners and Body Strong words. |
| `iconOnly` | `boolean` | `false` | Square, its width its height, its corners its size's. Name it with an `sr-only` span or `aria-label`. |
| `wrap` | `boolean` | `false` | Its words wrap rather than run past its slot, for a label that can be long: Widen or Narrow naming a scope, a prop's way back ("Reset to …"). It narrows to its slot, grows from its height, pads its first line, inside its edge, as a one-line button's, and centres an icon, at its own size, on that line. Icon only, it stays square. |
| `type` | `button` `submit` | `button` | |
| `disabled` | `boolean` | `false` | Presses do nothing. Natively disabled, out of the tab order, unless `focusableWhenDisabled`. |
| `focusableWhenDisabled` | `boolean` | `false` | Disabled, it stays focusable and in the tab order, `aria-disabled` instead of the native attribute (UI SDK's option). For a button that turns disabled as it is pressed: a flag's Clear while its write runs, Copy Proposal's Copy with these details and Try again while a copy is out. A natively disabled button that has focus drops it to the page; this one keeps it. |
| `onClick` | `(event) => void` | | What a press does. Its return value is ignored, so a press is never left pending: UI SDK would hold a button whose handler returns a Promise (the command's Copy returns the clipboard's), and Loupe's actions say their own progress. |
| `ref`, `title`, `aria-*`, `data-*` | | | Passed through, with the other button props. |

## States

Every state is an attribute, and `button.css` styles the attributes:

| `data-variant` | Draws | Hover |
| --- | --- | --- |
| `primary` | The `primary` fill, `on-primary` words. Copy with these details, Select all, Reset all in its confirm, a held record's Keep (`md`), the copy button. | Brightens in light (1.3), dims in dark (0.92). |
| `secondary` | `raised`, `ink` words, the card's lift in light and an `edge` ring in dark. Cancel, Try again, Clear flag previews, Undo, Back. | `hover`. |
| `soft` | A `sunk` fill, `ink` words. Discard, Reset this Instance, a command's Copy. | `hover`. |
| `select` | `select-wash`, a `select-edge` ring, `select-text` words. Widen, Narrow. | Its wash laid twice. |
| `tool` | A bare glyph in `tool`, in its box (28px at `md`, past the 24px target); or a glyph and its word, as a prop's Reset carries in its held notice and a flag's Clear on its line. | `hover`, the glyph `ink`. |

| `data-size` | Height | Corners | Words |
| --- | --- | --- | --- |
| `md` | 28px (`height-md`) | `md` 8 | `--font-control` (12/500) |
| `lg` | 36px (`height-lg`) | `lg` 10 | `--font-body-strong` (13/500) |

Any variant, at either size, also takes:

| Attribute | Draws |
| --- | --- |
| `data-icon-only` | A square at its height. |
| `data-wrap` | Words that wrap, started at the edge: free to narrow to its slot (it shrinks in a flex row, to `max-width: 100%`), at least its height and growing past it, padded inside its edge so its first line sits where a one-line button's does: a one-line wrapping button is its height, edged or not. Its icon keeps its own size and is centred on the first line. With `data-icon-only` it has no words to wrap, and stays a square. A pattern that holds one sizes its slot (a margin, a `max-width`) and lays out none of this. |
| `data-disabled` | 45% opacity, and no hover. UI SDK's own, natively disabled or focusable. |
| `data-pending` | Never shows: a press is never left pending. UI SDK's own. |
| `:focus-visible` | The stylesheet's focus ring. |

Under forced colours every variant with a fill or a ring (all but `tool`) keeps a 1px `ButtonText` edge.

A button's edge is a border, its width `--button-edge` (none unless set). A slot that edges a button sets `--button-edge` on the button itself (every button resets it, so neither a container nor the app's page gives it one), with the border's style, without which it draws no edge and still pads inside one, and its colour; never a `border` shorthand or a `border-width`, and `--button-edge: 0px` to take one away: a wrapping button pads its first line inside that width, so it stays its height (ScopeSection's chips: `--button-edge: 1px`, `solid`, `hairline`). The forced colours' edge is set the same way.

A pattern that gives a button its own background (`[data-command-copy]`, `[data-header-back]`) restates its hover: the patterns' rules come after the `primitives` layer, so their background would beat the layer's hover.

## ARIA and keys

A native `button`, named by its text. **Enter** and **Space** press it. **Escape** is not its. Disabled, it is `disabled`, or with `focusableWhenDisabled` `aria-disabled="true"` and still a tab stop, where a click, Enter and Space neither run it nor submit its form.

## Tests

`button.test.tsx` draws it inside a real shadow root, by role, with `user-event` and axe.
