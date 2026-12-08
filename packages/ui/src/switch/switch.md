# Switch

True or false: a prop row's switch, at the right edge in place of chips.

A button with the `switch` role on UI SDK's `@ui-sdk/react/switch`, behind Loupe's own interface: a 36 × 22 round track, its thumb sliding to the end and the track turning `chosen` when on.

## Usage

```tsx
<Switch label="open" checked={on} onCheckedChange={(next) => write(next)} />
```

## Properties

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `label` | `string` | | The switch's accessible name, the prop it sets (`aria-label`). |
| `checked` | `boolean` | | On now. The caller keeps it: nothing turns until the caller passes the new value, so the switch shows what the app shows. |
| `onCheckedChange` | `(checked) => void` | | A click, Space or Enter asks for the other value. |
| `disabled` | `boolean` | `false` | |
| `title`, `className`, `data-*` | | | Passed through. |

## States

| Attribute | On | Set by | Draws |
| --- | --- | --- | --- |
| `data-unchecked` | the switch, the thumb | UI SDK | A 36 × 22 `full` track in `stroke`, the 18px `thumb` at its start, `2xs` in, casting the `thumb` lift. |
| `data-checked` | the switch, the thumb | UI SDK | The track in `chosen`, the thumb in `on-chosen` slid to the end. It travels over `--duration-toast` on `--ease-thumb`, the colours over `--duration-fold`. |
| `data-disabled` | the switch | UI SDK | 45% opacity. |

The track is 22px tall and its target 24px: a `::before` a pixel taller above and below, so a press just outside the drawn track still turns it.

Under reduced motion the thumb still moves to its place, without travelling there, and the track changes colour at once. Under forced colours, which drop backgrounds and shadows, the two states differ by shape and not by colour alone: off is a `Canvas` track edged in `ButtonText` with a `ButtonText` thumb at the start; on is a `Highlight` track with a `HighlightText` thumb at the end. Focus is the stylesheet's `:focus-visible` ring.

UI SDK renders a hidden native checkbox beside the switch, for forms. It is absolutely positioned, 1px, and takes no room in a row.

## ARIA

A `button` with `role="switch"`, `aria-checked` and `aria-label`.

## Keys

- **Space** turns it.
- **Enter** turns it too. UI SDK's switch leaves Enter to a form; the panel has none, and every other control in it answers Enter. Held down, it turns once.
- **Escape** is not its.

## Tests

`switch.test.tsx` draws it inside a real shadow root, by role, with `user-event` and axe.
