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
  - `where`: `{ file, line }`, after a file icon, the line set apart; or one line of words. `whereTitle`, `id` (null once gone);
  - `note` (once gone), `tags`, `chips`, `held` (what a gone Instance still holds), `notGenerated` (`{ tag, command }`);
  - `crumbs`, nearest first.
- `words`: `inside`, `run` and `fromRootToReadProps`, `change(n)` for its change numbers.
- `onCrumb(id)` for an Instance in Inside.
- `nameLang`: the app's language, given to the headline only when `ownName`. `heading`: its ref, for the view that moves focus to it.
- `actions`: the view's buttons (Hold open, Reset this Instance), set on a line 10px under the rest. `children`: the view's, after the actions (NoGroup).

## States and ARIA

| Attribute | Draws |
| --- | --- |
| `data-identity` | The block, padded 10px over its first line and 10px to its left; `data-inside` when Inside closes it, flush at its foot. |
| `data-identity-title`, `data-identity-status` | The first line: where it is written, then the verdict at the right, each centred in a 28px line (`height-md`). Top-aligned, so a where line that wraps leaves the verdict at its top. Left out when it has neither. |
| `data-identity-where`, `data-identity-line` | 11px mono, muted, the line in `line-faint`. |
| `data-identity-headline`, `data-identity-name` | The headline, 17px at 600, balanced, in full however long: the name, then the change numbers (Marks' `Keys`, a Badge each). Before numbers the name is inline, so they flow after its last word and wrap with it, and its focus ring hugs it; with none it is a block, its ring as wide as the line. `dir="auto"` on the line, so it takes the name's direction. |
| `data-identity-tags`, `data-identity-held`, `data-identity-warn`, `data-identity-actions`, `data-identity-note` | The exceptions, each 10px under what is above. |
| `data-identity-inside` | Inside, edge to edge in the nest wash: a 42px label column, each Instance a step in with an elbow, the parent in `tree-ink`, the Instance itself in ink at 500. |

The headline is the view's level-2 heading (`data-view-heading`, which the Toolbar finds it by), `tabindex="-1"` so focus can land on it, with the app's `lang` for a name the app wrote; its line is `dir="auto"`. The change numbers are images named "Change n", after the heading and outside it, so the heading's name is the Instance's alone. Inside's Instances are buttons in an ordered list.

## Keys

Tab reaches the actions and each Instance in Inside, in that order; Back is the header's, before them. Esc is the Toolbar's (it goes back to the list), not this block's.
