# OnThisPage

The list's main card (DESIGN.md "On this page"): the layers glyph, "On this page · most used first", the list's heading, and its count, then a row per component, most used first, each on a hairline. The page map is no part of it: PageMap is a card of its own just before it, always shown in the list's flow under the start's tiles, and these rows are its legend. Nothing comes or goes as a row is pointed at, so the rows never move under the pointer. It lays out the rows the view gives it, so the view composes GroupRow and places PageMap before it.

```tsx
<PageMap … />
<OnThisPage words={listWords} summary={body.summary} headingRef={heading}>
  {body.groups.map((group) => <GroupRow key={group.component} group={group} … />)}
</OnThisPage>
```

## Interface

- `words`: `onPage` (`title`, "On this page · most used first"; `rows`, the list's name, "Components on this page").
- `summary`: "9 components", the components alone, at the head's right (Marks' `Meta`, mono).
- `children`: a GroupRow per component.
- `headingRef`: the view's heading, where focus goes as the list opens.

## States

| Attribute | Draws |
| --- | --- |
| `data-on-this-page` | A `list` Card whose parts sit flush (no gap, no padding) and whose last row reaches its foot. Its head is Card's led by a glyph (`CardHead glyph`, padded 12px by 14px): the layers glyph (18, `icon`, hidden) 10px before the heading in Body Strong and `ink-soft`, and the count in Mono Small, `faint`, at the right. |
| `data-on-this-page-rows` | The rows' list, no bullets, each row under a 1px `rule` hairline. |

## ARIA and keys

- The title is the list's level-2 heading (`data-view-heading`, which the Toolbar finds it by), focusable from script (`tabIndex={-1}`): focus lands on it as the list opens. Its name says the rows' order. Focus that lands on it by keyboard draws the ground's `:focus-visible` ring, as the Inspector's heading does; a click that opens the list draws none.
- The page map's one Tab stop (PageMap's roving tabindex) comes before the card, between the start's tiles and the rows: Tab from the tiles reaches it, then the rows; from the heading, where the list opens, Shift+Tab reaches it and Tab the rows.
- The list's other cards are headed at level 2 too, the notices' included, a flat outline. The map and then the start's tiles are above it, and the notices and Held for review above them.
- The rows are a list named "Components on this page". No keys of its own.

## Tests

`on-this-page.test.tsx`: the heading, its name and its count, its ref and focus, the rows after it, no map of its own, axe, and its CSS in the patterns layer, with no anchor and nothing out of the list's flow.
