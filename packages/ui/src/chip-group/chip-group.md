# ChipGroup

Choosing one value from a set, as chips: a prop's options, a flag's options, the select tools' mode in the header and the start tiles.

A radio group wherever it appears (ADR 0003), on UI SDK's `@ui-sdk/react/radio`, behind Loupe's own interface: 28px chips in a `sunk` fill and a `hairline` ring, the chosen one in `chosen`, each mark of a value drawn on its chip.

## Usage

```tsx
<ChipGroup label="variant" value={checked} onChoose={(value) => write(value)}>
  <Chip value="solid" appValue description="the app’s value">solid</Chip>
  <Chip value="ghost" count={3}>ghost</Chip>
  <Chip value="link" isDefault description="the design system’s default">link</Chip>
  <Chip value="text" mixed description="on some">text</Chip>
</ChipGroup>
```

The group owns the keys, the tab stop and the ARIA. Each Chip's content is the caller's.

## Properties

`ChipGroup`, the group:

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `label` | `string` | | The group's accessible name. |
| `value` | `string` `null` | | The checked chip's value, or `null` to check none, for a group whose value is decided elsewhere (a flag while the app decides). |
| `onChoose` | `(value) => void` | | A chip was chosen, by a click, Space or Enter, on any chip, the checked one included. The group is controlled: nothing is checked until the caller passes the new `value`. |
| `variant` | `chips` `bare` | `chips` | `chips` draws the option chips; `bare` leaves the look to the caller's `className` and lays a chip's content out as its own children (the select tools, the start tiles). |
| `travel` | `boolean` | `true` for `chips` | The chosen fill travels to the chip chosen (Motion, below). A `bare` group turns it on once its caller draws the fill, as the header's select tools do. |
| `busy` | `boolean` | `false` | A choice is on its way. It is said on the group (`aria-busy`), and the chips stay usable, so focus is never dropped. |

`Chip`, one value:

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `value` | `string` | | A caller with other values keys them: by type and value (`string:ghost`), or by place in the list. |
| `appValue` | `boolean` | `false` | The app's own value under an Override: a dashed `changed` ring and `changed-text` words. The chip draws no word of its own, so the mark is said once, by `description`. |
| `isDefault` | `boolean` | `false` | The design system's default: a dot after the label. |
| `mixed` | `boolean` | `false` | A value some Instances hold and others don't ("on some"): the `mixed` fill in its `mixed-edge` ring. |
| `count` | `number` | | A number after everything else (Instances showing this value at a scope), in Mono Small. |
| `description` | `string` | | What the marks mean, read after the label by a screen reader. A mark is only seen, so each says what it means here. |
| `onClick`, `onKeyDown` | `(event) => void` | | Run before the chip's own, so a Tooltip around a chip passes its own (a press closes it). |
| `data-*` | | | Passed through to the button (`data-option`, `data-scope`, `data-armed`). |

`focusChipGroup(group)` moves focus into the group drawn as `group` (its element, `[data-chip-group]`), onto the chip that holds its tab stop, where Tab would land. It goes through UI SDK's radio controller (`focus()`), never the chips' `tabindex`. It returns `false`, and moves nothing, for any other element or a group that has unmounted, so the caller can fall back: a prop's Reset moves focus to its row's chips or else its switch or field; a flag's Clear to that flag's chips, or else the card's first control.

## States

Every state is an attribute on the chip, and `chip-group.css` styles the attributes, not Loupe's classes:

| Attribute | Set by | Meaning |
| --- | --- | --- |
| `data-checked` / `data-unchecked` | UI SDK | The value that shows now: `chosen` with `on-chosen` text, at the weight a plain chip has. |
| `data-disabled` | UI SDK | Not used by any call site yet (45% opacity). |
| `data-app-value` | Chip | The app's own value under an Override: a 1px dashed `changed` ring and `changed-text` words. Chosen wins. |
| `data-default` | Chip | The design system's default: a 4px `default` dot after the label, `on-chosen-muted` once chosen. |
| `data-mixed` | Chip | On some Instances: `mixed` fill, `mixed-edge` ring, `ink` words. Chosen wins. |
| `[data-part="count"]` | Chip | The count in Mono Small: `faint`, `muted` on a mixed chip, `on-chosen-muted` once chosen. |
| `:focus-visible` | the browser | The surface's focus ring: a 1px `focus` outline and its `focus-halo` (UI SDK's radio has no focus attribute). |

A chip is 28px (`md`) at Small, a `sunk` fill in a `hairline` ring; the ring is a border, so a dashed one can replace it.

A chip sits at its own width (`flex: none`, `min-width: auto`) and never narrows past its longest word, so a label breaks only between words. A word wider than the group still breaks, in its chip (`max-width: 100%`, `overflow-wrap: break-word`). The group wraps its chips onto lines of their own, and the caller places the group.

Under forced colours every chip keeps a solid `ButtonText` border, the checked chip is `Highlight` on `HighlightText`, the app's value a dashed border and a mixed chip a dotted one, so each stands apart from a plain chip and from chosen; the dot is `CanvasText`, and focus a `Highlight` outline above everything else. A `bare` chip is the caller's to draw, and its fill goes: the checked one keeps a 2px `ButtonText` outline inside its edge, `Highlight` while it carries `data-armed`.

## Motion

With `travel` (on for `chips`) the chosen fill travels from the chip it was on to the one it is on now. Its leading edge springs ahead (`--ease-elastic`) and the other catches up (`--ease-out`), over `--duration-flip`, so it stretches on the way and settles. On the option chips it passes over them and under their words, and the chosen chip's words turn as it arrives. Choosing another chip mid-way turns it round from where it is.

- The chips draw their own fill at rest. `travel.ts` adds a fill (`[data-chip-fill]`, `aria-hidden`) to the group only while it moves, with `data-filling` on the group, and takes it away as it lands.
- On a `bare` group the fill runs under the chips and has no paint of its own: the caller paints `[data-chip-fill]` and, under `[data-filling]`, keeps its chips' own marks clear of it.
- Nothing travels onto another line, from or to no chosen chip, without `travel`, under `prefers-reduced-motion: reduce` or under forced colours. There the chips' colours change as they always did: a `--duration-hover` fade, and none under forced colours.
- Nothing moves as the group mounts.
- There is no goo here, unlike the Checkbox and the Switch: one fill stretches, so it stays whole over any distance.

## ARIA

- The group is `role="radiogroup"` with `aria-label`, and carries `data-chip-group` (and its `data-variant`): the attribute a caller finds it by, to hand to `focusChipGroup`. Each chip is `role="radio"` with `aria-checked`.
- With nothing checked, every chip is `aria-checked="false"`.
- `aria-busy="true"` on the group while `busy`.

## Keys

This is the manual-activation form of the radio pattern:
- **Arrow keys** move focus to the next or previous chip, and wrap. They choose nothing. At a group or page scope, choosing as focus moves would write an Override to many Instances on every press, and a flag would make a server write.
- **Space** or **Enter** chooses the focused chip. Held down, Enter chooses once.
- **Tab** reaches the group once: the checked chip holds the tab stop, or the first chip while none is checked. Once focus moves inside the group, the stop moves with it.
- **Escape** is not the group's. It is never prevented or stopped, so the app, or Loupe's window-level Esc (`escape.ts`), has it.

UI SDK's radio reports an arrow as a `list-navigation` change and Enter as a form submission. The wrapper cancels the first and handles the second itself, and it also chooses when the checked chip is pressed again, since UI SDK reports no change then. These three answer ADR 0003's open question: the primitive adds manual activation.

Every change UI SDK reports is cancelled, since the caller decides the value and may take it later (a flag's write): UI SDK warns of a controlled value not taken within a second, and asks for `details.cancel()` instead. An arrow's `list-navigation` stops there. A press (`item-press`) and a write through the group's API (`imperative`: its controller, or an agent's) reach `onChoose`; a form's `reset` and `restore` don't, as no group sits in a form. Since the write is cancelled, the controller's `setValue` answers `false` though `onChoose` has the value: the caller's choice shows once it passes it back.

## Tests

`chip-group.test.tsx` draws the group inside a real shadow root (`surface/render.fixture.tsx`), queries it by role with Testing Library, presses keys with `user-event`, and runs axe.
