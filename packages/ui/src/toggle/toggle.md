# Toggle

A button that stays pressed: Hide marks in the header, Hold open at a scope, light or dark in the footer. It is a native button with `aria-pressed` on UI SDK's `@ui-sdk/react/toggle`, behind Loupe's own interface, and it draws with Button's looks.

```tsx
<Toggle look="tool" iconOnly pressed={marksHidden} onPressedChange={toggleMarks}>
  {marksHidden ? <EyeOffIcon size={18} /> : <EyeIcon size={18} />}
  <span className="sr-only">Hide marks</span>
</Toggle>
```

## Interface

- `pressed`: pressed now. The caller keeps it: nothing changes until the caller passes the new value.
- `onPressedChange(pressed)`: a press asks for the other state.
- `look`, `size`, `round`, `iconOnly`: Button's (`button.md`). They draw it at rest; pressed draws over them.
- `marksPressed`: whether the button itself shows it's pressed, `true` by default. The theme toggle passes `false`: the whole panel turning dark says it.
- `tone`: `changed` when what it holds is a change (Hold open). Pressed, it draws the changed wash in place of `chosen`, with a 12px lock before its children.
- `disabled`, `ref`, `title`, `aria-*`, `data-*` and the other button props pass through.

## States

| Attribute | Set by | Draws |
| --- | --- | --- |
| `data-pressed` | UI SDK | `chosen` with `on-chosen` words and glyph, no ring, whatever the look; the pointer over it changes nothing (Hide marks). |
| `data-tone="changed"` | Toggle | Nothing at rest. Pressed: `changed-wash-strong` with `changed-text` words, and a 12px `LockIcon` in `changed` before them. |
| `data-unmarked` | Toggle | Pressed draws nothing on the button, in either tone: no fill, no lock. |

Under forced colours a marked pressed toggle is `Highlight` on `HighlightText`, its lock too, so pressed stays visible when the fills drop.

## ARIA and keys

- A native `button` with `aria-pressed`. Keep its name the same in both states: a screen reader says pressed or not, and a name that changed with the state would say it twice, or contradict it. Hold open reads "Hold open" held or not; its wash and lock say it holds, and the lock is decoration.
- **Enter** and **Space** press it. **Escape** is not its.

## Tests

`toggle.test.tsx` draws it inside a real shadow root, by role (`pressed`), with `user-event` and axe.
