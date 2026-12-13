# Field

A text control with its label, an optional hint and marker, and its error: Copy Proposal's Title and Designer, the Proposal's text in a refused copy, a text prop's field in the Inspector.

UI SDK's `@ui-sdk/react/field` around its `input` or `textarea`, behind Loupe's own interface: plain props, and the caller keeps the value. Two variants: a box to type in, and a well onto a long read-only text.

## Usage

```tsx
<Field label="Title" name="title" required error={missing ? TITLE_MISSING : undefined} value={title} onValueChange={setTitle} />
<Field label="Designer" optional="optional" placeholder="Who is asking for this?" value={designer} onValueChange={setDesigner} />
<Field label="children" labelHidden hint="Text" hintHidden multiline value={text} onValueChange={set} />
<Field label="The Proposal" labelHidden variant="well" multiline readOnly value={proposal} ref={text} />
```

## Properties

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `label` | `string` | | Names the control, shown above it. |
| `labelHidden` | `boolean` | `false` | Keeps the label for a screen reader only, where the row around the field already shows the name. |
| `optional` | `string` | | The marker after the label, in the caller's words ("optional"). It is part of the name a screen reader says. |
| `hint` | `ReactNode` | | Under the control, describing it. |
| `hintHidden` | `boolean` | `false` | Keeps the hint for a screen reader only: a text prop's field is named by the prop's name, as the row shows it (`children`), and described by its label (`Text`). |
| `error` | `string` | | Under the control while it is set. It marks the control invalid and describes it; unset, both go. |
| `variant` | `field` `well` | `field` | A box to type in, or a fixed window onto a long read-only text. Each is under States. |
| `value` | `string` | | The caller keeps the value. UI SDK shows what was typed until the caller's next render, so a caller that refuses a value renders again to put it back. |
| `onValueChange` | `(value) => void` | | What was typed. |
| `multiline` | `boolean` | `false` | A `textarea` instead of an `input`. In the `field` variant it grows with its text (UI SDK's `autoResize`: `field-sizing: content` where the browser has it, measured where not); the `well` keeps its height. |
| `rows` | `number` | `1` in the `field` variant | Where UI SDK measures, the height a multiline field starts from; `field-sizing` goes by the text alone. |
| `ref`, `name`, `required`, `readOnly`, `placeholder`, `spellCheck`, `onKeyDown`, `onBlur` | | | Passed to the control, with the other native props. |
| `className` | `string` | | On the field around the label and the control. |

`focusField(control)` focuses the control once its error, if it has one, describes it (see ARIA and keys).

## States

| Attribute | On | Draws |
| --- | --- | --- |
| `data-variant="field"` | the field | A box on the `field` ground in a 1px `stroke` ring, `lg` corners (10px), `--font-body`, at least 36px (`lg`), a multiline one as tall as its text. Focused, a 1.5px `focus` ring and the `focus-wash` (none in dark). |
| `data-variant="well"` | the field | A 130px window (`--field-well-height`) on the `well` ground in an `edge` ring, `lg` corners, its 11px mono text (`--font-mono-small`) fading out at its foot, 1.5px inside its edge, so the ring and the focus ring show over the fade. Focused, a 1.5px inset `focus` ring. |
| `data-invalid` (UI SDK's) | the field | The field's ring turns `error`, 1.5px, and stays so with focus in it, where a 1.5px `focus` ring stands round it, then the wash. |

The label is `--font-label` in `muted`, the marker `faint`; a hint is `--font-small` in `muted`, an error `--font-small` in `ink`: `error` red is a mark's colour and is never set as words, since the dark one is under 4.5:1 on the grounds a field sits on.

A field's ring is its 1px border; focused or invalid, a half pixel of inset box-shadow makes it 1.5px. Each focus ring also keeps a transparent 2px outline: forced colours drop the shadows and draw the outline (`Highlight`), and a field keeps a `CanvasText` edge. On a touch screen a field's text is 16px or more, so iOS doesn't zoom in on focus.

A pattern's rule may still adjust the control: the patterns' rules come after the `primitives` layer.

## ARIA and keys

- A native `input` or `textarea` (`textbox`), named by its label through `aria-labelledby`, beside a native `<label for>`. Pressing the label focuses it.
- The hint, shown or hidden, and any error describe it through `aria-describedby`; while there is an error, `aria-invalid="true"`.
- **Field announces nothing.** Its error is a description (UI SDK's `FieldDescription`), not UI SDK's `FieldError`, which writes its error into a live region it adds to the host's `document.body`, outside Loupe's shadow root (`announcer.md`). Whoever sets the error moves focus to the control, which reads the error with it, or, when focus is in the control already (Enter pressed in it), announces the error through the surface's announcer, assertively: either way it is said once. Copy Proposal's Title does both. Move focus with `focusField(control)`, not `control.focus()`: UI SDK links a new error to the control a render after the error appears, and `focusField` waits for that link (at most 250ms) so the error is read as focus lands.
- Typing, selection and the browser's editing keys are the element's own. **Enter** in a multiline field adds a line unless the caller stops it (a text prop is one line). **Escape** is not its.

## Tests

`field.test.tsx` draws it inside a real shadow root, by role (`textbox` by name), with `user-event` and axe.
