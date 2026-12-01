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
| `data-start-tool` | A tile: `card`, 14px corners, the tile shadow, padded 4px 4px 12px; raised under the pointer. |
| `data-checked` | The mode: a 1px `stroke` ring. |
| `data-armed` | Waiting for a click: a 1.5px coral ring, raised. |
| `data-tool-preview`, `data-preview-chip`, `data-preview-pointer` | A 56px `sunk` well, 10px corners: three 28 × 16px controls and a pointer; the middle one ringed in coral 3px off (`ringed`), and for Select multiple the other two dashed (`dashed`). |
| `data-tool-name`, `data-tool-hint` | The tool's name, 13px at 600; its hint, 11px on a 15px line, faint. |

## ARIA and keys

- No heading: the list's `h2` is On this page's, where focus lands as the list opens. The tiles sit one Tab stop before the page map and the rows, and Shift+Tab from the heading reaches them.
- The tiles are a radio group (ChipGroup) named "Start selecting", one Tab stop; the mode is the checked radio. Armed is a state of the page, said by the status strip, never on the radio.
- The arrow keys move between the tiles, Space or Enter chooses (ChipGroup's manual activation), and pressing the checked tile chooses it again.
- The preview is hidden: the name and hint say it.

## Tests

`start-card.test.tsx`: no heading, the radio group and its tiles, armed, choosing and choosing again, and axe.
