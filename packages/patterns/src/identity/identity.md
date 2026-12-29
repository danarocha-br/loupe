# Identity

The top of the Inspector card, which says what is selected (DESIGN.md "Identity"); the same block heads "Not on the page now". It draws what `panelView()` decided, in the Inspector's words, and places the view's actions. Back and the component are the header's (`PanelHeader`).

```tsx
<Identity
  identity={body.identity}
  words={inspectorWords}
  nameLang={appLang()}
  heading={heading}
  onCrumb={select}
  actions={<ResetInstance … />}
/>
```

## Interface

- `identity`: `panelView()`'s `IdentityView`, the Inspector's or "Not on the page now"'s:
  - `status` (a verdict or a plain status), `keys`;
  - `name`, `nameTitle`, and `ownName`, true when the name is the app's own words;
  - `where`: `{ file, line }`, or one line of words, drawn as one line after a file glyph. `whereTitle`, `id` (null once gone);
  - `note` (once gone), `tags`, `chips`, `held` (what a gone Instance still holds), `notGenerated` (`{ tag, command, toReadProps }`: its last words say where to run the command);
  - `crumbs`, nearest first.
- `words`: `inside`, `run`, `change(n)` for its change numbers.
- `onCrumb(id)` for an Instance in Inside.
- `nameLang`: the app's language, given to the headline only when `ownName`. `heading`: its ref, for the view that moves focus to it.
- `actions`: the view's buttons (Hold open, Reset this Instance), on a line of their own, 6px under the rest. `children`: the view's, after the actions (NoGroup).

## States and ARIA

| Attribute | Draws |
| --- | --- |
| `data-identity` | The block, padded 14px over its first line and at its sides, 12px at its foot, its parts 6px apart; `data-inside` when Inside closes it, flush at its foot. |
| `data-identity-title`, `data-identity-status` | The first line: where it is written, then the verdict at the right, each at least as tall as the where line's first row (its 16px line in `size()` and 2px each side: 20px at the default text size). Top-aligned, so a where line that wraps keeps the verdict beside its first row. Left out when it has neither. |
| `data-identity-where` | A 12px file glyph in `icon-faint`, then 11px mono, `faint`, 2px over and under its lines. |
| `data-identity-headline`, `data-identity-name` | The headline, 15px at 600, balanced, in full however long: the name, then the change numbers (Marks' `Keys`, a Badge each). Before numbers the name is inline, so they flow after its last word and wrap with it, and its focus ring hugs it; with none it is a block, its ring as wide as the line. `dir="auto"` on the line, so it takes the name's direction. |
| `data-identity-tags`, `data-identity-held`, `data-identity-actions`, `data-identity-note` | The exceptions, each a line of its own. |
| `data-identity-not-generated`, `data-identity-not-generated-title`, `data-identity-command` | Not generated yet: a block on `well` in a `hairline` ring, 10px corners. The tag's words as its title, 13px at 500 in `ink`; then 12px `muted` words around the command, in mono and `ink`, its spaces kept. Neutral, and with no mark: the verdict chip on the first line carries the warning. |
| `data-identity-inside` | Inside, edge to edge on `nest`: its label, then the Instances, outermost first, in 13px `faint`; the second nearest in `icon`; the nearest, its parent, in `ink` at 500. Each after the first is a step in from the one above (the row's `--depth`; a step a 13px elbow's room and 4px, after 4px), after an elbow: the row's `::before`, its start and foot borders 1px in `tree` with a 3px corner, its lengths in `size()`. In a tree too deep for that, the steps shrink so that all of them (the list's `--step-count`) take half the list, each behind a shorter elbow. The elbow stretches with a name that wraps, turning just under the row's middle; forced colours keep its borders. |

The headline is the view's level-2 heading (`data-view-heading`, which the Toolbar finds it by), `tabindex="-1"` so focus can land on it, with the app's `lang` for a name the app wrote; its line is `dir="auto"`. The change numbers are images named "Change n", after the heading and outside it, so the heading's name is the Instance's alone. Inside's Instances are buttons in an ordered list.

## Keys

Tab reaches the actions and each Instance in Inside, in that order; Back is the header's, before them. Esc is the Toolbar's (it goes back to the list), not this block's.
