# Field

A text control with its label, an optional hint and marker, and its error: Copy Proposal's Title and Designer, the Proposal's text in a refused copy, a text prop's field in the Inspector. It is UI SDK's `@ui-sdk/react/field` around its `input` or `textarea`, behind Loupe's own interface: plain props, and the caller keeps the value.

```tsx
<Field label="Title" name="title" required error={missing ? TITLE_MISSING : undefined} value={title} onValueChange={setTitle} />
<Field label="Designer" optional="optional" placeholder="Who is asking for this?" value={designer} onValueChange={setDesigner} />
<Field label="children" labelHidden hint="Text" hintHidden look="outline" multiline autoResize rows={1} value={text} onValueChange={set} />
<Field label="The Proposal" labelHidden look="well" multiline readOnly value={proposal} ref={text} />
```

## Interface

- `label`: names the control, shown above it. `labelHidden` keeps it for a screen reader only, where the row around the field already shows the name.
- `optional`: the marker after the label, in the caller's words ("optional"). It is part of the name a screen reader says.
- `hint`: under the control, describing it. `hintHidden` keeps it for a screen reader only: a text prop's field is named by the prop's name, as the row shows it (`children`), and described by its label (`Text`).
- `error`: under the control while it is set. It marks the control invalid and describes it; unset, both go.
- `look`: `filled` (the default), `outline` or `well`.
- `value` and `onValueChange(value)`: the caller keeps the value. UI SDK shows what was typed until the caller's next render, so a caller that refuses a value renders again to put it back.
- `multiline`: a `textarea` instead of an `input`. With it, `autoResize` grows it with its text (`field-sizing: content` where the browser has it, measured where not).
- `focusField(control)`: focuses the control once its error, if it has one, describes it (see ARIA).
- `ref`, `name`, `required`, `readOnly`, `placeholder`, `rows`, `spellCheck`, `onKeyDown`, `onBlur` and the other native props pass to the control. `className` goes on the field around the label and the control.

## States

| Attribute | On | Draws |
| --- | --- | --- |
| `data-look="filled"` | the field | A 36px `sunk` box on a 1px `stroke` ring, 10px corners, `--font-body`. Focused, it turns `card` with a 1.5px `focus` ring and the `focus-wash` (none in dark). |
| `data-look="outline"` | the field | The `card` on a 1px `stroke` border, 12px corners, at least 36px and as tall as its text. Focused, a `focus` border and the `focus-wash` (none in dark). |
| `data-look="well"` | the field | A 130px window (`--field-well-height`) on the `nest` fill with a `popover-edge` ring, its 11px mono text (`--font-mono-small`) fading out at its foot. Focused, a 1.5px inset `focus` ring. |
| `data-invalid` (UI SDK's) | the field | A filled box's ring, an outline's border, turn `alert`. |

The label is `--font-label` in `muted`, the marker `faint`; a hint is `--font-small` in `muted`, an error `--font-small` in `warn-fg`.

Each focus ring is box-shadows beside a transparent 2px outline: forced colours drop the shadows and draw the outline (`Highlight`), and a filled box keeps a `CanvasText` edge. On a touch screen the filled and outline text is 16px or more, so iOS doesn't zoom in on focus.

A view rule may still adjust the control (`.row.overridden .text [data-field-control]` turns a changed prop's edge `shown-edge`): the views' rules come after the `primitives` layer.

## ARIA and keys

- A native `input` or `textarea` (`textbox`), named by its label through `aria-labelledby`, beside a native `<label for>`. Pressing the label focuses it.
- The hint, shown or hidden, and any error describe it through `aria-describedby`; while there is an error, `aria-invalid="true"`.
- **Field announces nothing.** Its error is a description (UI SDK's `FieldDescription`), not UI SDK's `FieldError`, which writes its error into a live region it adds to the host's `document.body`, outside Loupe's shadow root (`announcer.md`). Whoever sets the error moves focus to the control, which reads the error with it, or, when focus is in the control already (Enter pressed in it), announces the error through the surface's announcer, assertively: either way it is said once. Copy Proposal's Title does both. Move focus with `focusField(control)`, not `control.focus()`: UI SDK links a new error to the control a render after the error appears, and `focusField` waits for that link (at most 250ms) so the error is read as focus lands.
- Typing, selection and the browser's editing keys are the element's own. **Enter** in a multiline field adds a line unless the caller stops it (a text prop is one line). **Escape** is not its.

## Tests

`field.test.tsx` draws it inside a real shadow root, by role (`textbox` by name), with `user-event` and axe.
