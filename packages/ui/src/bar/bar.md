# Bar

A short line spoken over the panel: what just happened, and the one thing to do about it. The undo offer and the copied toast draw on it.

Loupe's own, not UI SDK's toast: an `inverse` slab at least 48 tall, a lead, a title, a detail under it and an action at the right. It has no live role and no timer, so it says nothing itself and stands until its caller takes it away.

## Usage

```tsx
<Bar lead={<CheckIcon size={16} />} title="Reset 3 Overrides" action={<Button look="secondary" size="lg" round onClick={undo}>Undo</Button>} />
<Bar aria-hidden lead={<BarOk />} title="Copied “Button variant”" detail="Paste it into your coding agent." />
```

## Properties

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `title` | `ReactNode` | | What happened, in one line where it fits. A node, so a caller can wrap part of it (a `bdi` round the app's own words). |
| `detail` | `ReactNode` | | A second line under the title, muted. |
| `lead` | `ReactNode` | | A glyph before the words, or `BarOk`, a tick on a round `ok` badge for something that went right. It is decoration, hidden from a screen reader: the title says it. |
| `action` | `ReactNode` | | A control at the right, the caller's own (a round Undo). Bar places it; the caller names it and runs it. |
| `aria-hidden` | `boolean` | `false` | Hides the whole bar, for a caller whose announcer already says it (the copied toast). |
| `inert` | `boolean` | `false` | Takes the whole bar out of reach, its action included, for a bar on its way out that its caller still draws as it fades (the undo bar). |
| `className`, `data-*` | | | Passed through. |

Where the bar stands, how it comes and goes, and how long it stays are the caller's.

## States

| Attribute | Draws |
| --- | --- |
| `data-bar` | At least 48 tall (`height-xl`), `2xl` corners, `on-inverse` on `inverse` with the `bar` lift (light only; dark separates by fill). 14 in from its start and at least 6 from its top and bottom, less the 1px of its transparent border; the parts 12 apart (`xl`). The title alone is in the Title step (500 14/18). A min, not a size: at a larger default text size or in a narrow window the words wrap and the bar grows; nothing is clipped. |
| `data-with-detail` | The title steps down to Body Strong (500 13/18) over the detail in Small (400 12/17), `on-inverse-muted`, 1px apart (`3xs`): two lines that stand exactly 48. |
| `data-with-action` | The action sits 6 from the bar's end, as far as from its top and bottom: an action up to 36 tall stands inside the 48, and the round Undo (36) fills it. A taller one grows the bar. |
| `data-bar-ok` | `BarOk`: 28 across (`height-md`), round, `ok` with a 14px tick in `on-ok`. In dark, `ok` is the ink of the inverted ground. |

Under forced colours the slab is `Canvas` with its words in `CanvasText`, the detail too, and its transparent border is drawn round it, so it keeps its edge; the lift and the `ok` fill drop, and the tick is drawn in `CanvasText`.

## ARIA and keys

- No role and no live region. A bar that appears says nothing on its own: the caller's announcer says it once (the undo offer, a copy). A live role here would speak it twice, or speak the toast that is `aria-hidden` on purpose.
- No timer. WCAG 2.2.1: an offer with an action stays until it is taken, replaced, or moot. A caller that takes a bar away after a while (the toast, which has no action) keeps that timer itself.
- The lead is `aria-hidden`. The title is plain text in reading order, the detail after it.
- Keys are the action's: Tab reaches it where it stands in the panel, Enter or Space runs it. The bar itself is never focusable, and it never covers a focused control: where it stands is the caller's to keep clear.

## Tests

`bar.test.tsx` draws it inside a real shadow root in each of its states: the title alone, with a detail, with a lead (hidden), with the caller's action (found by its role, focused and pressed), and hidden whole. It checks there is no live role and that the bar is still there after a minute, and runs axe, light and dark. It holds the CSS to the tokens, to its 48 minimum and to its forced colours. Loupe's `forced-colors.test.ts` holds the inverse slabs' row.
