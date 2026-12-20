# StartCard

The list's start, with nothing selected (DESIGN.md "Start"): the two select tools as tiles side by side, each showing what its tool does. It has no heading: the list's is On this page's, under it.

```tsx
<StartCard words={listWords} mode={mode} armed={picking} onTool={onTool} />
```

## Interface

- `words`: `start` (`tools`, the tiles' group name, "Start selecting") and `tools` (each mode's `label`, `hint` and `title`). The header's select tools take the same words.
- `mode`: `one` or `many`, the tool in use. `armed`: a tool waits for a click on the page.
- `onTool(mode)`: a tile chosen, or the checked one pressed again (the view stops picking then).
- `ToolPreview` (`mode`): the tile's picture, by itself.

## States

| Attribute | Draws |
| --- | --- |
| `data-start` | A plain Card holding the tiles. |
| `data-start-tools` | Two tiles in two equal columns, 8px apart. |
| `data-start-tool` | A tile: `tile`, `2xl` corners, the card's lift, padded 4px, its name 6px below the thumbnail, its hint 2px under the name and 4px above the padding. Pointed, the tile and its well each step half a shade on, the tile halfway to `sunk` and the well halfway to `hover` (`duration-hover`, `ease-out`), so the well stays a step off the tile in both themes (2026-12-18); it never lifts. |
| `data-checked` | The mode: nothing drawn (2026-12-17). A ring at rest read as focus; the radio says which tool is the mode, and the header's tools likewise draw a box only while picking. Under forced colours it takes off ChipGroup's `ButtonText` outline for a checked bare chip, as they do. |
| `data-armed` | Waiting for a click: a 1.5px `select` ring, no lift. Under forced colours, 2px in `Highlight`. |
| `data-tool-preview`, `data-preview-chip`, `data-preview-pointer` | A 56px `sunk` well, `lg` corners: three 28 × 16px `sketch` blocks (`xs` corners, a `hairline` ring) and a filled pointer; the middle block ringed in `select` 3px off (`ringed`), and for Select multiple the other two dashed (`dashed`). |
| `data-tool-name`, `data-tool-hint` | The tool's name, Body Strong; its hint, Meta, faint. |

## ARIA and keys

- No heading: the list's `h2` is On this page's, where focus lands as the list opens. The tiles sit one Tab stop before the page map and the rows: Shift+Tab from the heading reaches the map, and once more the tiles.
- The tiles are a radio group (ChipGroup) named "Start selecting", one Tab stop; the mode is the checked radio. Armed is a state of the page, said by the status strip, never on the radio.
- The arrow keys move between the tiles, Space or Enter chooses (ChipGroup's manual activation), and pressing the checked tile chooses it again.
- The preview is hidden: the name and hint say it.

## Tests

`start-card.test.tsx`: no heading, the radio group and its tiles, armed, choosing and choosing again, and axe.
