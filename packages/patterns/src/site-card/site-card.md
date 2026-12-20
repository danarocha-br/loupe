# SiteCard

A call site of a component, in an opened row of "On this page" (DESIGN.md "On this page"): where it is written, what its Instances show, and a dot per Instance. The card picks every Instance from the call site; a dot picks one. One of the two things the One Card Deep Rule lets stand lifted inside a card, since it is itself a button.

```tsx
<SiteCard
  site={site}
  onSite={(site) => select(site.select, site.ids.length > 1 ? "many" : undefined)}
  onInstance={(id) => select(id)}
  onHover={outline}
/>
```

## Interface

- `site`: `panelView()`'s `CallSiteItem`: `label` ("member-row-menu.tsx:37"), `names` ("Ana Souza, Bruno Lima +2"), `inspect`, the card's name for a screen reader, `instances` (each `{ id, label, inspect }`), `ids`, and `supported` (false draws the inspect-only eye).
- `onSite(site)`: the card pressed. The view decides the mode: Select multiple when the call site has several Instances.
- `onInstance(id)`: a dot pressed.
- `onHover(ids)`: the card outlines its call site, a dot its one Instance; empty as it is left.

## States

| Attribute | Draws |
| --- | --- |
| `data-site-card` | The card: `raised`, padded 12px, 12px (`xl`) corners, the card's lift (none in dark), a chevron pointing right at its end; `hover` while its button is under the pointer. |
| `data-site-open` | The card's button, lying under its words over the whole card; its focus ring 4px inside its edge, its halo outside the ring out to the edge, as a button's. |
| `data-site-where`, `data-site-file`, `data-site-names` | The file and line in Code Name (13px mono at 500), ink; 2px under it what its Instances show in 12px muted on one line, the eye after it when no Override can reach them. |
| `data-site-dots` | A button per Instance holding a filled 6px Dot (`current`, `small`) in the row's `--hue`, 4px apart, seven to a line. |

## ARIA and keys

- The card's button is named by `site.inspect` ("Inspect member-row-menu.tsx:37: Ana Souza, Bruno Lima +2"); each dot by its Instance's `inspect`, with its name in the tooltip.
- Tab reaches the card, then each dot. Enter or Space presses.
- The Dot inside each button is `aria-hidden`: the button's name says which Instance it is.
- A dot's target is 10 × 20px, under WCAG 2.5.8's 24 × 24. The next dot's begins where it ends, 10px along. On a wrapped line, 10px down, the lines' targets overlap above and below, and each dot's own 10 × 10 cell lies over them all: of two dots, one above the other, a press goes to the nearer.
- It leans on the criterion's exception for an equivalent control: one Instance can also be picked on the page, with Select one. That covers a dot only where its Instance on the page meets 2.5.8 itself, by its size or its spacing. For a small, crowded Instance the dot falls short.

## Tests

`site-card.test.tsx`: the buttons and their names, their dots and targets, picking from the card and a dot, outlining from the pointer, the eye, and axe.
