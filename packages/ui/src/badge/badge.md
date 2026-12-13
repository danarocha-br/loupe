# Badge

A change's number on a small `inverse` slab: before each row of the change list, before a changed prop's name in the Inspector, and at the end of the identity's headline.

A `span` with `role="img"`, named by its caller, on no UI SDK part: at least 20 × 20, its number tabular on `inverse`, or hollow in a `stroke` ring.

## Usage

```tsx
<Badge n={1} label="Change 1" title="Change 1 in the Proposal" />
<Badge n={2} label="Change 2" disabled />
<Badge n={3} label="Change 3" pop />
```

## Properties

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `n` | `number` | | Required, with `label`: the number. |
| `label` | `string` | | Required, with `n`: the name a screen reader reads ("Change 1"). A bare "1" means nothing without what it numbers, so the caller names it; a primitive knows no domain word. |
| `disabled` | `boolean` | `false` | The hollow look, for a number whose thing isn't on the page now. It is a look, not a state: `aria-disabled` isn't allowed on an image, and nothing about the badge is operable. The words beside it ("Not mounted") or the caller's `label` say why. |
| `pop` | `boolean` | `false` | The number has just arrived where the reader is looking: it pops in (Motion, below). Read as the slab is put in the page. The caller leaves it off a number that was already there when its view opened. |
| `title` | `string` | | More on hover. A tooltip reaches neither a keyboard nor a touch screen, so it is never the only place something is said. |
| `className`, `data-*` | | | Passed through. Where it sits in a row is the caller's. |

## States

| Attribute | Draws |
| --- | --- |
| `data-badge` | At least 20 × 20 (`height-sm`), `sm` corners: the number in the Label step (500 11/16), tabular, `on-inverse` on `inverse`, centred. Two digits fit; at a larger default text size the slab grows with its line rather than spill it. |
| `data-disabled` | Hollow: no slab, a 1px `stroke` ring and the number in `faint`, which reads at 4.5:1 on every ground it sits on. |

Under forced colours the slab is `Canvas` with its number in `CanvasText`, and its transparent border is drawn round it, so it keeps its edge; disabled, the ring and the number are `GrayText`.

## Motion

With `pop`, the slab springs up from 0.4 of its size (`check`, 320ms, `elastic`) and fades in (`hover`), while what follows it slides over to make room (`fold`, `ease-out`). The slide starts from the slab's smallest width plus `--badge-gap`, the caller's gap after it. Once only, as it is put in the page. Under reduced motion it is just there.

## ARIA and keys

- `role="img"` with the caller's `aria-label`; the number inside is its picture, not read on its own.
- No keys. It is never focusable; a row that holds it is.

## Tests

`badge.browser.test.tsx` watches the pop in Chromium, and that there is none without `pop` or under reduced motion. `badge.test.tsx` draws it inside a real shadow root, finds it by its role and name, numbered and disabled, checks it is never focusable, and runs axe. It holds the CSS to the tokens and to its forced colours. Loupe's `forced-colors.test.ts` holds the inverse slabs' row.
