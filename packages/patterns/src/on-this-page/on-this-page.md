# OnThisPage

The list's main card (DESIGN.md "On this page"): "On this page · most used first", the list's heading, with its count, the page map flush under the head, then a row per component, most used first. It lays out what the view gives it, so the view composes PageMap and GroupRow and measures the page for the map.

```tsx
<OnThisPage words={listWords} summary={body.summary} headingRef={heading} map={<PageMapView … />}>
  {body.groups.map((group) => <GroupRow key={group.component} group={group} … />)}
</OnThisPage>
```

## Interface

- `words`: `onPage` (`title`, "On this page · most used first"; `rows`, the list's name, "Components on this page").
- `summary`: "9 components", the components alone, at the head's right (Marks' `Meta`).
- `map`: the page map, or nothing.
- `children`: a GroupRow per component.
- `headingRef`: the view's heading, where focus goes as the list opens.

## States

| Attribute | Draws |
| --- | --- |
| `data-on-this-page` | A `list` Card whose parts sit flush (no gap) and whose last row reaches its foot; the head centred, with nothing under it. |
| `data-on-this-page-rows` | The rows' list, no bullets. |

## ARIA and keys

- The title is the list's level-2 heading (`data-view-heading`, which the Toolbar finds it by), focusable from script (`tabIndex={-1}`): focus lands on it as the list opens. Its name says the rows' order. Focus that lands on it by keyboard draws the ground's `:focus-visible` ring, as the Inspector's heading does; a click that opens the list draws none.
- The list's other cards are headed at level 2 too, the notices' included, a flat outline. The start's tiles are one Shift+Tab above it, and the notices and Held for review above them.
- The rows are a list named "Components on this page". No keys of its own.

## Tests

`on-this-page.test.tsx`: the heading, its name and its count, its ref and focus, the map and the rows in order, and axe.
