# OnThisPage

The list's main card (DESIGN.md "On this page"): the layers glyph, "On this page · most used first", the list's heading, and its count, then a row per component, most used first, each on a hairline. The page map sits between the head and the rows in the DOM, so it is one Tab stop before them (ADR 0006), but it draws over the sheet's middle, never in the list's flow, and only while a row or the map is pointed at or focused: the rows never move under the pointer. It lays out what the view gives it, so the view composes PageMap and GroupRow, measures the page for the map, and decides where the map draws.

```tsx
<OnThisPage words={listWords} summary={body.summary} headingRef={heading} map={place} mapRef={mapPlace} onPresence={onPresence} pageMap={<PageMapView … />}>
  {body.groups.map((group) => <GroupRow key={group.component} group={group} … />)}
</OnThisPage>
```

## Interface

- `words`: `onPage` (`title`, "On this page · most used first"; `rows`, the list's name, "Components on this page").
- `summary`: "9 components", the components alone, at the head's right (Marks' `Meta`, mono).
- `map`: where the page map draws, `MapPlace` (the contract's): `"hidden"`, `"top"` or `"bottom"`. The view decides it (`useMapPlace`, Loupe's `page-map.tsx`): shown while a row is pointed at or focused (its head, its opened card's call-site cards and dots) or while the pointer or focus is in the map; at the middle's top, or at its bottom when the row lies under the top. It shows after the pointer rests on a row `DURATION.rest` (150ms), at once on keyboard focus, and goes `DURATION.linger` (300ms) after pointer and focus have left the rows and the map. A frame passes it directly.
- `pageMap`: the page map, or nothing.
- `children`: a GroupRow per component.
- `headingRef`: the view's heading, where focus goes as the list opens.
- `mapRef`: the map's place, for the view to measure its height.
- `onPresence({ by, at })`: the pointer (`by: "pointer"`) or keyboard focus (`by: "focus"`) has come to a row (`at`, the element of the row it is on, for the view to measure where it lies), to the map (`"map"`), or left them (`null`). Focus a press brings (a click on a row's head) isn't the keyboard's: it is left to the pointer, and its delay.

## States

| Attribute | Draws |
| --- | --- |
| `data-on-this-page` | A `list` Card whose parts sit flush (no gap, no padding) and whose last row reaches its foot. Its head, 12px 14px: the layers glyph (18, `icon`, hidden) 10px before the heading in Body Strong and `ink-soft`, and the count in Mono Small, `faint`, at the right. |
| `data-on-this-page` | Also an anchor (`--on-this-page`): the map's place takes its sides from the card, never from the middle's scrollbar. |
| `data-on-this-page-map` | The map's place: out of the list's flow (`position: absolute`), over the sheet's middle, its top or bottom placed against the anchor the Sheet names (`--sheet-middle`), 8px in as a card is. It floats PageMap's card: the `card` ground, the `2xl` corners and a popover's lift are the place's, and what it holds draws no ground, so the ring the lift draws inside the edge in dark stays in sight. A wheel over it scrolls neither it nor the page under the sheet (`overscroll-behavior: contain`). Nothing while the map draws nothing. |
| `data-map="top"` | At the middle's top, over whatever is there (the start's tiles at scroll-top). |
| `data-map="bottom"` | At the middle's bottom, over the footer's edge. |
| `data-map="hidden"` | See-through (`opacity: 0`) and let through by the pointer, but still in the Tab order and read by a screen reader. It fades out where it was over `DURATION.map` (140ms), and only then goes back to the top to wait; shown, it is in its place at once and fades in. |
| `data-on-this-page-rows` | The rows' list, no bullets, each row under a 1px `rule` hairline. |

Where CSS anchor positioning is missing (`@supports not (anchor-name: …)`), the Sheet makes its middle the containing block instead, and the map's place sits 8px in from the middle's sides and top, or from its foot. It is still over the middle, never over the header or in the list's flow, but it scrolls with the middle's content rather than staying at its top.

## ARIA and keys

- The title is the list's level-2 heading (`data-view-heading`, which the Toolbar finds it by), focusable from script (`tabIndex={-1}`): focus lands on it as the list opens. Its name says the rows' order. Focus that lands on it by keyboard draws the ground's `:focus-visible` ring, as the Inspector's heading does; a click that opens the list draws none.
- The page map is one Tab stop (a roving tabindex, PageMap's) before the rows, always in the Tab order: Tab from the start's tiles reaches it, and it shows itself as it takes focus, as a skip link does. Its arrow keys move between blocks; Tab goes on into the rows.
- The list's other cards are headed at level 2 too, the notices' included, a flat outline. The start's tiles are one Shift+Tab above it, and the notices and Held for review above them.
- The rows are a list named "Components on this page". No keys of its own.

## Tests

`on-this-page.test.tsx`: the heading, its name and its count, its ref and focus, the map and the rows in order, the map in each place, one Tab stop before the rows and in the Tab order while hidden, where the pointer and keyboard focus are (a click's focus left to the pointer), the map out of the list's flow in every place, floated on the place's own ground, its fallback without anchor positioning, and axe, hidden and shown.
