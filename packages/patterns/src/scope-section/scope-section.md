# ScopeSection

Select multiple's scope (DESIGN.md "Scope (Select multiple)"): who a group or page change reaches. It draws `panelView()`'s `MembersView` in the Inspector's words. `ScopeReset`, Reset this scope, is a row of the card's own, which the Inspector sets after the props.

```tsx
<ScopeSection
  members={body.members}
  selected={body.id}
  words={inspectorWords}
  nameLang={appLang()}
  onScope={setScope}
  onToggle={(action, ids) => ids.forEach((id) => debug[action](id, scope))}
  onHover={outline}
/>
…
<ScopeReset reset={body.members.reset} words={inspectorWords} onReset={(target) => dropUndoably(debug, target)} />
```

## Interface

- `members`: its `name` and `nameTitle`, `hue` (the component's place among the map's hues, `GroupItem.hue`, for the meter; null, and its dots draw in ink), `reach` (its `lead`, `countText`, `moreText`, `serverText`, and `included` of `page` for the meter), `widen` (where the selection can move: `{ scope, text, title }`), `instancesText`, `pickedText` ("3 of 4 picked"), `members`, `sites` (at the page, each with `allIn`: `true`, `false` or `"mixed"` while some of the call site is left out), `server`, `outUnmounted` and `reset` (`target`, `enabled`, and `meta`, what the record holds: "1 change · 3 Instances", or for one that only leaves Instances out, "1 left out").
- `selected`: the Instance in hand, read at 500 and followed by "picked", a faint mono word (Marks' `Meta` `mono`). `words`: `instances`, `untick`, `picked`, `resetScope`, `serverRendered`, `leftOutUnmounted`. `nameLang`: the app's language, for the names it wrote.
- `onScope(scope)`, `onToggle(action, ids)`, `onHover(ids)`.
- `ScopeReset` (`reset`, the `MembersView`'s, `words`, `onReset(target)`): nothing while `reset.enabled` is false.
- `ScopeMoveButton` (`move`, `onScope`): Widen or Narrow, also drawn by the view where Select multiple can't group an Instance.

## States and ARIA

| Attribute | Draws |
| --- | --- |
| `data-scope-section` | The Collapsible: open by default while one Instance is left out. |
| `data-scope-head`, `data-scope-title`, `data-scope-lead` | The head, padded 14px: the layers icon, in `icon`, and the scope's name in the title style. |
| `data-scope-meter`, `data-hue` | A 6px `@loupe/ui` Dot for each of the component's Instances on the page (up to 12): `current`, filled in the component's hue, for those the scope reaches; `current-ring` for one left out; `dashed`, a dashed `stroke` ring, for one rendered on the server; `off`, an empty ring, for the rest, beyond a call site's scope. Hidden: the words say it. When the reach changes, the dots fill or empty in turn (Dot's `step`), outwards from where it ended; another component's meter is drawn as it is. |
| `data-scope-reach`, `data-scope-actions`, `data-scope-count` | "Reaches **3 of 4** · 3 more on this page", and at the page "Reaches **5 of 6** · +1 on the server" (`serverText`: the Instances no Override reaches, counted outside the "of"), `faint` with the count in ink at 500; Widen, and the count that opens the list, "4 Instances ›". Both lines are set in past the icon, 28px. Every count in the section is in tabular figures. |
| `data-scope-move` | Widen or Narrow: Button's `select` variant at `md`, 28px, with `wrap`, since a scope's name can be long: its words wrap inside the card. |
| `data-scope-members`, `data-scope-part`, `data-scope-glyph`, `data-scope-body` | Opened, on the nest wash under a line: its parts, padded 14px, each glyph in the 18px column in `icon`, its content in the body's. |
| `data-scope-instances`, `data-scope-instances-head`, `data-scope-list`, `data-scope-row`, `data-scope-who`, `data-out`, `data-picked`, `data-scope-hint` | At a call site: a rows glyph, "Instances" (a level-4 heading) with "3 of 4 picked" at its right, then a 32px row per Instance, `2xs` apart, each `@loupe/ui`'s Checkbox (`data-member` on it) filling the row and padded to 32px round its first line, so the whole row is its target; left out, its name `faint` (`GrayText` under forced colours, as an unmounted one's id is). The hint at the foot. |
| `data-scope-site`, `data-scope-count-of`, `data-scope-chips`, `data-scope-chip` | At the page, a fieldset per call site, a line between them: its legend a file glyph and a Checkbox (`data-site`) with its box at the end, the file and line in Code Name and its count in faint Mono Small, mixed while some of the site is left out; under it, its Instances as chips, each `@loupe/ui`'s Toggle on Button's soft variant, unmarked (its pressed fill off), with `wrap`, since an Instance's name can be long, edged here: `sunk` in a 1px `hairline` edge, given as Button's `--button-edge` so a one-line chip stays 28px, Small `ink-soft`, no wider than the card; pressed while it is in the scope; pressed out (`data-out`), no fill, a dashed `stroke` edge and `faint` words (`GrayText`, its edge `ButtonText`, under forced colours). No hint: a chip says itself that it presses. |
| `data-scope-server-list`, `data-scope-server`, `data-scope-out-list`, `data-scope-out` | A server-rendered Instance, a row after the rest under a line: a server glyph in `faint`, its name in `muted` Body Strong, its tag's words in faint Mono Small at the right. An unmounted Instance still left out: its id in mono, tagged. |
| `data-scope-reset`, `data-scope-reset-glyph` | `ScopeReset`: a row padded 12px and 14px, a reset glyph in `faint` in the 18px column, "Reset this scope" in Body Strong `ink-soft`, what it drops in faint Mono Small at the right; the pointer over it draws `hover`. |

The scope's name is a level-3 heading, "Instances" a level-4 one. The count is the Collapsible's trigger, a button with `aria-expanded`. Each Instance at a call site is a checkbox named by its visible name and its tags; a call site's box is its fieldset's legend, `aria-checked="mixed"` while some of it is left out, and ticking it brings those back. At the page each Instance is a toggle button named by its visible name, `aria-pressed` while it is in; the picked one is `aria-current="true"` too, since its weight alone says nothing to a screen reader. The pointer or focus on a row, a chip or a site's box outlines its Instances on the page. The server-rendered and the left-out-unmounted lists are named lists. Reset this scope is a button named by its words and what it drops.

## Keys

Tab reaches Widen, the count, then each box or chip, then, past the props, Reset this scope. Space ticks a box; Enter or Space presses a chip, opens or closes the list on the count, and resets on Reset this scope.
