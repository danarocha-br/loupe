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

1. **The line**: the change's number (`ChangeKey`, a Badge), when `item.key` gives one, popping in (Badge's `pop`) when a write from this row is what brought it, and otherwise nothing, a State prop held alone among them: its "State prop" tag names it, the holding notice speaking once the app tries another value; the prop's name as written in code (`children`), with `panelView()`'s `title` in the tooltip (its label, `Text`, and what its reason means when no line under the row says it); "empty" for label text left empty; "State prop"; the value when no control shows it; the counts, when `panelView()` gives them, and the reason, both Row's `RowMeta` (faint mono small); then at the right what it was, `was "ghost"` (`words.was`, a `RowMeta` in `changed-text`), and Reset, kept together; and the switch, last. What it was is on the line only where a control shows the new value (chips, a switch, the field). Reset on the line is its glyph alone. On a switch row both stand before the switch, in its action, and don't wrap: the name gives way, and the counts of a differing one go under the line.
2. **Under the line**: where a control shows the new value and the value comes from a wider scope than the one in view (`item.wider`), "from All in MemberRowMenu". Where no control shows it, the change line instead, 2px under: `"ghost" → "outline"`, the first value in `changed-text`, then "· from All on page" only when `item.wider`.
3. **The control**, 10px under the head: chips (ChipGroup), a value only some Instances hold marked `mixed` (`option.mixed`), a one-line Field, or the reason it gets none, after a lock.
4. **Under the control**: "App value: …", the holding notice with its two values in `code` and Reset, glyph and word (on a switch row the glyph alone), under it, and the note of who keeps their own value.

## States and ARIA

| Attribute | Draws |
| --- | --- |
| `data-prop` | The prop's name: the row, for the view's and the tests' queries. |
| `data-overridden` | Overridden at this scope: the row is washed `changed-wash`, its glyph `changed`, and a 6px `changed` dot follows its name (drawn in the name's padding; `CanvasText` under forced colours). |
| `data-prop-head`, `data-prop-was` | The head, and what it was with Reset at its line's end, wrapping under a long name together; beside a switch, in its action. |
| `data-prop-change`, `data-prop-arrow`, `data-prop-to` | The change line: mono 11px in `changed-text`, the arrow faint, the new value in ink at 500. |
| `data-prop-counts` | A changed switch's counts, on their own line under the head. |
| `data-prop-source` | Where a wider value comes from, muted: on the change line, or on its own line under the head. |
| `data-prop-current`, `data-prop-explain`, `data-prop-refusal`, `data-prop-held`, `data-prop-keeping` | What is under the control: Small text, the held notice among it, its two values in mono ink; the keeping note a `select-text` link, underlined. |
| `data-value` | A value that is the component's default (with its tooltip) or not set: muted. |

Every control is named by the prop's name as the row shows it, so the name a voice command says reaches it. The chips are a radio group named by the prop, one Tab stop: arrow keys move, Space or Enter chooses (manual activation, so a scope is never written on each key). A chip's marks, "the app’s value", "the design system’s default" and "on some", are part of its name. The switch is named by the prop. The field is named by the prop (`children`) and described by its label (`Text`), both hidden (Field's `labelHidden` and `hintHidden`): the row shows the name, with the label in its tooltip. A held value the app pushes back on is announced as it lands.

## Keys

- **Reset** is named by the prop it resets (`reset.name`: "Reset variant", "Reset to group value for variant"), so a card of them doesn't read as one name repeated. On the line, and beside a switch, it is its glyph alone: that name is its hidden text, and its tooltip is `reset.label` ("Reset", "Reset to group value", "Reset to page value"), the words the name starts with. In the held notice it shows `reset.label` beside the glyph, except on a switch row. It keeps focus in the row: it moves to the chips' checked chip, the switch or the field.
- **Enter** in the text field does nothing: label text is one line.
