# PageMap

The page map in "On this page" (DESIGN.md "On this page", ADR 0006): every component on screen as a block where it sits, fit into a dotted card; the component pointed at lights in its hue, and the rows are its legend. Point to find, click to inspect. It is a card of its own, always shown in the list's flow, under the start's tiles and over OnThisPage, whose rows are its legend: the view places it there. Nothing comes or goes as a row is pointed at, so the rows never move under the pointer.

```tsx
<PageMap
  groups={body.groups}
  boxes={boxes}
  lit={lit}
  words={listWords}
  nameLang={appLang()}
  onPoint={point}
  onSelect={(id) => select(id)}
/>
```

The view measures the page (`page-map.tsx`, `PageMapView`: each mounted Instance's largest box, read when the map opens and again once the page has stayed still for 120ms after a layout change) and passes the boxes in. The pattern reads neither the page nor the runtime.

## Interface

- `groups`: `panelView()`'s `GroupItem`s, most used first. A block is drawn for each Instance with a `block` (mounted) and a box; its tooltip is the group's `mapTitle` ("Button ×7"), its hue the group's `hue`.
- `boxes`: each Instance's box on the page (`MapBox`: left, top, width, height), by id.
- `lit`: the component pointed at, here or on its row. Its blocks take its hue; the rest stay unlit.
- `words`: `onPage.map`, the toolbar's name ("Page map"). `nameLang`: the app's language, for what an Instance shows.
- `onPoint(group | null)`: a block pointed at or focused, and null as the pointer leaves the map or focus a block. `onSelect(id)`: a block pressed.

Nothing is drawn while no Instance has a box: no map, and no empty card where it would be.

## States

| Attribute | Draws |
| --- | --- |
| `data-page-map` | The map's card: 108px tall, `2xl` corners, `card` with a dotted grid every 12px in `grid`, the card's lift (light only) and a transparent outline that forced colours draw. A card in the middle like the others, 8px in from its sides as they are. A stacking context of its own (`isolation: isolate`), so the blocks' ranks stay inside it. |
| `data-map-fit` | The page's own shape (`--ratio`), as large as the card allows 8px in, centred. |
| `data-map-block` (its Instance's id), `data-hue` | A block at its place, `xs` corners, at least 5px: `unlit` with a 1.5px `stroke` ring, which is what it is found by. Drawn in reading order, each stacked (`z-index`) over every block larger than it, so a small block inside a large one stays on top to be pointed at. Among blocks of one size the lit ones are on top: components that render one element share its box, and an opaque unlit block would hide the lit one. |
| `data-map-block[data-lit]` | A component pointed at: its blocks take its hue (`--hue`), a 35% fill and a solid 1.5px ring, over `MAP_DURATION` (140ms, `@loupe/patterns/tokens`). The rest stay unlit. The toolbar says `data-lit` too, while any is lit. |
| `data-map-block[data-over-lit]` | An unlit block inside a lit, larger one, and so stacked over it: its ring and no fill, so the hue under it shows through a wrapper its children nearly fill, or a block drawn at the 5px minimum. |
| `data-map-name` | The block's name, visually hidden. |

## ARIA and keys

- The map is `@loupe/ui`'s RovingGroup (`roving-group.md`), a `toolbar` named "Page map". Its blocks are its buttons, in the DOM in reading order, as a virtual cursor reads them, and one Tab stop between them (a roving tabindex): the block last focused, the first in reading order until then, and the first again should the one last focused go. In the list that stop is between the start's tiles and the rows: Tab from the tiles reaches it, and goes on into the rows.
- Each block is named by its content, not an `aria-label`: Loupe's words ("Inspect Button 2 of 7, ") and then what the Instance shows on screen, with the app's `lang` and `dir="auto"`, or its call site where it shows nothing.
- Right and Down go to the next block in the order a page reads (top, then left), Left and Up to the one before, Home and End to the ends. Nothing past an end; nothing with a modifier (Alt, Control, Meta or Shift), which is the browser's.
- Enter or Space inspects. Focus does what the pointer does: the component's row lights and the page outlines it.
- A focused block keeps focus when the page's layout moves it to another place in reading order, and so in the DOM.

## Forced colours

Every block takes a 1px `CanvasText` border, once the fills and rings go; a lit one is filled and bordered `Highlight`, and so is its focus ring. The card keeps its edge, its transparent outline drawn.

## Tests

`page-map.test.tsx` draws the map from sample boxes inside a real shadow root: the toolbar and its names, the app's language, where a block sits, the one Tab stop, every key, lighting from focus and the pointer, Enter and Space, nothing without a box, which block lies on top and which unlit ones draw no fill, how a block draws unlit and lit, with and without forced colours, and axe.
