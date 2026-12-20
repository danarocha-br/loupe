# Toggle

A button that stays pressed: Hide marks in the header, Hold open at a scope, light or dark in the footer.

A native button with `aria-pressed` on UI SDK's `@ui-sdk/react/toggle`, behind Loupe's own interface. It draws with Button's variants at rest, and pressed in `chosen`, or in the changed wash with a lock.

## Usage

```tsx
<Toggle variant="tool" iconOnly pressed={marksHidden} onPressedChange={toggleMarks}>
  {marksHidden ? <EyeOffIcon size={18} /> : <EyeIcon size={18} />}
  <span className="sr-only">Hide marks</span>
</Toggle>
```

## Properties

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `pressed` | `boolean` | | Pressed now. The caller keeps it: nothing changes until the caller passes the new value. |
| `onPressedChange` | `(pressed) => void` | | A press asks for the other state. |
| `variant`, `size`, `iconOnly` | | | Button's (`button.md`). They draw it at rest; pressed draws over them. |
| `marksPressed` | `boolean` | `true` | Whether the button itself shows it's pressed. The theme toggle passes `false`: the whole panel turning dark says it. |
| `wrap` | `boolean` | `false` | Button's `wrap` (`button.md`): its words wrap rather than run past its slot, for a label that can be long, an Instance's name on a scope's chip. It narrows to its slot, grows from its height, pads its first line as a one-line toggle's, and centres an icon, at its own size, on that line. Icon only, it stays square. |
| `tone` | `changed` | | `changed` when what it holds is a change (Hold open). Pressed, it draws the changed wash in place of `chosen`, with a 12px lock before its children. |
| `disabled`, `ref`, `title`, `aria-*`, `data-*` | | | Passed through, with the other button props. |

## States

| Attribute | Set by | Draws |
| --- | --- | --- |
| `data-pressed` | UI SDK | `chosen` with `on-chosen` words and glyph, no ring, whatever the variant; the pointer over it changes nothing (Hide marks). |
| `data-tone="changed"` | Toggle | Nothing at rest. Pressed: `changed-wash-strong` with `changed-text` words, and a 12px `LockIcon` in `changed` before them. |
| `data-unmarked` | Toggle | Pressed draws nothing on the button, in either tone: no fill, no lock. |
| `data-wrap` | Toggle | Button's: words that wrap, free to narrow to its slot, at least its height and growing past it, its first line padded as a one-line toggle's (`button.css`, which draws it on any `[data-button]`). With `data-icon-only` it stays a square. A pattern that holds one sizes its slot (a `max-width`) and edges it, and lays out none of this. |

Under forced colours a marked pressed toggle is `Highlight` on `HighlightText`, its lock too, so pressed stays visible when the fills drop.

## ARIA and keys

- A native `button` with `aria-pressed`. Keep its name the same in both states: a screen reader says pressed or not, and a name that changed with the state would say it twice, or contradict it. Hold open reads "Hold open" held or not; its wash and lock say it holds, and the lock is decoration.
- **Enter** and **Space** press it. **Escape** is not its.

## Tests

`toggle.test.tsx` draws it inside a real shadow root, by role (`pressed`), with `user-event` and axe.
