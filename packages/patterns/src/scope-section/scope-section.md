# ScopeSection

Select multiple's scope (DESIGN.md "Scope (Select multiple)"): who a group or page change reaches. It draws `panelView()`'s `MembersView` in the Inspector's words.

```tsx
<ScopeSection
  members={body.members}
  selected={body.id}
  words={inspectorWords}
  nameLang={appLang()}
  onScope={setScope}
  onReset={(target) => dropUndoably(debug, target)}
  onToggle={(action, ids) => ids.forEach((id) => debug[action](id, scope))}
  onHover={outline}
/>
```

## Interface

- `members`: its `name` and `nameTitle`, `reach` (its `lead`, `countText`, `moreText`, and `included` of `page` for the meter), `widen` (where the selection can move: `{ scope, text, title }`), `reset`, `instancesText`, `members`, `sites` (at the page, each with `allIn`: `true`, `false` or `"mixed"` while some of the call site is left out), `server` and `outUnmounted`.
- `selected`: the Instance in hand, read at 500 and followed by "picked", a faint mono word (Marks' `Meta` `mono`). `words`: `untick`, `picked`, `resetScope`, `serverRendered`, `leftOutUnmounted`. `hue`: the component's place among the map's hues (`GroupItem.hue`, which the view takes from the header), for the meter; without one its dots draw in ink. `nameLang`: the app's language, for the names it wrote.
- `onScope(scope)`, `onReset(target)`, `onToggle(action, ids)`, `onHover(ids)`.
- `ScopeMoveButton` (`move`, `onScope`): Widen or Narrow, also drawn by the view where Select multiple can't group an Instance.

## States and ARIA

| Attribute | Draws |
| --- | --- |
| `data-scope-section` | The Fold: open by default while one Instance is left out. |
| `data-scope-head`, `data-scope-title`, `data-scope-lead` | The head, padded 14px: the layers icon, in `icon`, and the scope's name in the title style. |
| `data-scope-meter`, `data-hue` | A 6px `@loupe/ui` Dot for each of the component's Instances on the page (up to 12): `current`, filled in the component's hue, for those the scope reaches; `current-ring` for one left out; `off`, an empty ring, for the rest: beyond a call site's scope, or rendered on the server. Hidden: the words say it. |
| `data-scope-reach`, `data-scope-actions`, `data-scope-count` | "Reaches **3 of 4** · 3 more on this page", `faint` with the count in ink at 500; Widen, Reset this scope, and the count that opens the list, "4 Instances ›". Both lines are set in past the icon, 28px. Every count in the section is in tabular figures. |
| `data-scope-move` | Widen or Narrow: Button's `select` look at `md`, 28px. |
| `data-scope-members`, `data-scope-list`, `data-scope-site`, `data-scope-row`, `data-scope-who`, `data-out`, `data-picked` | Opened, on the nest wash: a 32px row per Instance on `@loupe/ui`'s Checkbox (`data-member` on its row), set in under the body, its box and words the target; left out, its name `faint` (`GrayText` under forced colours, as an unmounted one's id is); at the page, a fieldset per call site, a line between them, its legend a Checkbox (`data-site`) under the icon with the file and line in mono, mixed while some of the site is left out. |

The scope's name is a level-3 heading. The count is the Fold's trigger, a button with `aria-expanded`. Each Instance is a checkbox named by its visible name and its tags; a call site's box is its fieldset's legend, `aria-checked="mixed"` while some of it is left out, and ticking it brings those back. The pointer or focus on a row outlines its Instances on the page. The server-rendered and the left-out-unmounted lists are named lists.

## Keys

Tab reaches Widen, Reset this scope, the count, then each box. Space ticks a box; Enter or Space on the count opens or closes the list.
