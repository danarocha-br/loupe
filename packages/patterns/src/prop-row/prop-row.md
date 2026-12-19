# PropRow

One prop of the Inspector, as `panelView()` decided it (DESIGN.md "Property rows"). A Row with the prop's glyph, or under Inspect only a `pair`; then its control, and what qualifies it.

```tsx
<PropRow
  item={item}
  words={inspectorWords}
  onSet={(write, value) => debug.set(write.id, write.prop, value, write.scope)}
  onText={(write, text) => debug.set(write.id, write.prop, text, write.scope)}
  oneLine={singleLine}
  onReset={(write) => debug.reset(write.id, write.prop, write.scope)}
  onSelect={(id) => select(id, "one")}
  onHover={outline}
/>
```

## Interface

- `item`: `panelView()`'s `PropItem`. `words`: `panelView()`'s `InspectorWords`. It draws both and builds no word of its own.
- `variant`: `inset` (the Inspector's card, with the prop's glyph, by `item.glyph`, in the glyph column) or `pair` (Inspect only: name and value side by side, no glyph).
- `item.glyph` draws, by the kind `panelView()` decided: `size` a square with a diagonal arrow, `variant` a half-filled ring, `colour` a drop, `off` a circle struck through, `focus` brackets round a ring, `text` a T, `state` a square with three lines, `toggle` a pill with its knob, `align` an edge with two bars, `side` a square with a band, `layer` a square within a square, `code` braces, `other` sliders. The map is `prop-row`'s, so the glyphs know no Loupe word.
- `onSet(write, value)`: a chip chosen, or a switch turned. `onText(write, text)`: label text as typed, after `oneLine`. `oneLine(text)`: the view's rule for one line (a line break becomes a space); the field shows its result too, so a pasted break never waits in the field for a blur. `onReset(write)`: Reset pressed. `onSelect(id)`: "1 of 4 keeps its own value" pressed. `onHover(ids)`: those Instances outlined while the pointer or focus is on the note; `[]` clears.

## What it draws, in order

1. **The line**: the change's number (`ChangeKey`, a Badge), when `item.key` gives one, popping in (Badge's `pop`) when a write from this row is what brought it, and otherwise nothing, a State prop held alone among them: its "State prop" tag names it, the holding notice speaking once the app tries another value; the prop's name as written in code (`children`), with `panelView()`'s `title` in the tooltip (its label, `Text`, and what its reason means when no line under the row says it); "empty" for label text left empty; "State prop"; the value when no control shows it; the reason, Row's `RowMeta` (faint mono small), but in a `pair` under the name, in its column and under its tooltip, `data-prop-reason`, so every row of the table holds it in the same place whatever its value's length (2026-12-17); then Reset's glyph at the line's end, where the change line says what it was; and the switch, last. Where a control shows the new value (chips, a switch, the field), the line holds no Reset and no "was": what it was and the way back are one action under the name, `item.reset.back`, its glyph and its words, "Reset to false" ("Reset to group value" where it goes back to a wider scope), so the line keeps only the name and the control, and a long name keeps its width (2026-12-18). A scope's counts, when `panelView()` gives them (a switch's once its members differ, a field's, and a row of chips' only while some members hold a value no chip counts), go under the line, from the name's edge: each value beside its count, held together by no-break spaces, so a long run of them wraps between values as a sentence, never as a ragged block at the right (2026-12-17).
2. **Under the line**: where a control shows the new value, the way back first ("Reset to false"), then the counts. Where there is no way back here because the value comes from a wider scope (`item.wider`), "from All in MemberRowMenu · was "md"" instead, what it was in `changed-text`. Where no control shows it, the change line instead, 2px under: `"ghost" → "outline"`, the first value in `changed-text`, then "· from All on page" only when `item.wider`.
3. **The control**, 10px under the head: chips (ChipGroup), a value only some Instances hold marked `mixed` (`option.mixed`), a one-line Field, or the reason it gets none, after a lock.
4. **Under the control**: "App value: …", the holding notice with its two values in `code` and Reset, glyph and word (on a switch row the glyph alone), under it, and the note of who keeps their own value.

## States and ARIA

| Attribute | Draws |
| --- | --- |
| `data-prop` | The prop's name: the row, for the view's and the tests' queries. |
| `data-overridden` | Overridden at this scope: the row is washed `changed-wash`, its glyph `changed`, and a 6px `changed` dot follows its name (drawn in the name's padding; `CanvasText` under forced colours). |
| `data-prop-head`, `data-prop-line-reset` | The head, and Reset's glyph at its line's end where the change line says what it was. |
| `data-prop-back` | The way back under the name: Reset's glyph and "Reset to false", `changed-text`, the glyph on the name's edge; Button's `wrap`, so a long value wraps. |
| `data-prop-from` | What it was beside a wider scope's source, where no way back is here: Mono Small, `changed-text`. |
| `data-prop-change`, `data-prop-arrow`, `data-prop-to` | The change line: mono 11px in `changed-text`, the arrow faint, the new value in ink at 500. |
| `data-prop-counts` | A scope's counts, on their own line under the line, in Mono Small `faint`, tabular. |
| `data-prop-source` | Where a wider value comes from, muted: on the change line, or on its own line under the head. |
| `data-prop-current`, `data-prop-explain`, `data-prop-refusal`, `data-prop-held`, `data-prop-keeping` | What is under the control: Small text, the held notice among it, its two values in mono ink; the keeping note a `select-text` link, underlined. |
| `data-value` | A value that is the component's default (with its tooltip) or not set: muted. In a `pair`, in Small rather than mono: words about the value, not code, so a value the Instance holds stands out (2026-12-17). |

Every control is named by the prop's name as the row shows it, so the name a voice command says reaches it. The chips are a radio group named by the prop, one Tab stop: arrow keys move, Space or Enter chooses (manual activation, so a scope is never written on each key). A chip's marks, "the app’s value", "the design system’s default" and "on some", are part of its name. The switch is named by the prop. The field is named by the prop (`children`) and described by its label (`Text`), both hidden (Field's `labelHidden` and `hintHidden`): the row shows the name, with the label in its tooltip. A held value the app pushes back on is announced as it lands.

## Keys

- **Reset** is named by the prop it resets, so a card of them doesn't read as one name repeated. Under the name it shows what it goes back to, and its name is those words and the prop (`reset.back`: "Reset to false for focusableWhenDisabled", "Reset to group value for variant"). At the line's end it is its glyph alone, named `reset.name` ("Reset variant") in its hidden text, its tooltip `reset.label` ("Reset", "Reset to group value", "Reset to page value"), the words the name starts with. In the held notice it shows `reset.label` beside the glyph, except on a switch row. It keeps focus in the row: it moves to the chips' checked chip, the switch or the field.
- **Enter** in the text field does nothing: label text is one line.
