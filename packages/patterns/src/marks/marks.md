# Marks

The small marks the Inspector's patterns and the list share: a change's number, an Instance's row of them, a verdict's status chip, a tag in `panelView()`'s words, a name that breaks only between its words, a held record's values, a card title that leads with a dot, the count beside a card's title or a word beside a name, and a component's hue. Primitives composed (Badge, Dot, Tag, the status chips' glyphs); each takes `panelView()`'s data and the Inspector's words. And `hovering()`, the handlers a row spreads to outline what it names on the page.

```tsx
<Keys keys={body.keys} words={inspectorWords} />
<StatusChip status={body.verdict.status} />
<TagChip tag={{ kind: "not-visible", text: "Not visible now" }} />
<Breakable text="AlertDialogContent" />
<HeldValues values={item.values} />
<DotTitle tone={NOTICE_DOT[notice.tone]}>{notice.title}</DotTitle>
<Meta>{body.summary}</Meta>
<Meta mono>{inspect.shared.reason}</Meta>
<li data-hue={group.hue}>…</li>
<button {...hovering(onHover, change.reached)}>…</button>
```

## Interface

- `ChangeKey`: `n` and `words` (`change(n)` gives its name, "Change 2", and its tooltip), drawn as a Badge; `disabled`, its hollow look, for a change nothing mounted is reached by. `Keys`: `keys` and `words`, a `ChangeKey` each; nothing when `keys` is empty.
- `StatusChip`: `status` (`{ kind?, text }`: a verdict's kind, or none for a plain status such as "Not on the page now"), drawn as a Tag with a mark: Supported in `ok` with a tick, Not generated with a warning, Inspect only with an eye, a plain status with an `off` Dot, each of the last three `plain`. Not generated is neutral: amber means changed, nothing else.
- `TagChip`: `tag`, one of `panelView()`'s `Tag`s; its kind picks the Tag look.
- `Breakable`: `text`; a `<wbr>` where a lower-case letter or digit meets a capital.
- `HeldValues`: `values`, `panelView()`'s lines for a held record ('variant "outline" · Current "ghost" (last seen)'), a list item each.
- `DotTitle`: `tone` (a Dot tone: `error`, `changed`, `idle`…) and its words, which may be a heading.
- `Meta`: its words, the count at the right of a card's head. `mono`: a word that says why or which, in small mono: a prop's reason ("FUNCTION", "set by the library"), the member that is "picked". Plain text, never a tag, so nothing it says hides in a tooltip.
- `hovering(onHover, ids)`: `onMouseOver` and `onFocus` call `onHover(ids)`; `onMouseLeave` and `onBlur` call it with none. `onMouseOver`, not `onMouseEnter`: React drops an enter that comes straight from an App Router page.
- `[data-hue]`: no component. `data-hue="0"` to `"6"` sets `--hue` to that map hue (`--map-hue-0` …), for a component's row, its call sites' dots and its blocks on the page map.

## States and ARIA

| Attribute | Draws |
| --- | --- |
| `data-keys` | Change numbers side by side, 2px apart, never shrinking in a line. |
| `data-status` | The status chip's kind (`supported`, `not-generated`, `inspect-only`, or `plain` for a status with no kind), on its Tag: a hook for tests and the views, which no CSS reads. Tag draws the chip from its look and its mark. |
| `data-held-values` | A list with no bullets, 11px mono, muted, 6px over what follows. |
| `data-dot-title` | The dot, then the title 8px after it, at 500, on one line with the dot centred. |
| `data-meta` | 11px (`--font-meta`), faint, tabular, on one line. `data-meta="mono"`: 11px mono (`--font-mono-small`). |
| `data-hue` | `--hue`, one of the seven map hues, for what is drawn in it. |

Held values are a list, its items read in order. A change's number is an `img` named for what it numbers ("Change 2"), never a bare number. A held State prop has no mark of its own: no change number, and no empty badge in its place. The status chip's mark is hidden: the word says it. A tag's words are read where they stand.

| Tag kind | Look |
| --- | --- |
| `server`, `left-out`, `stale` | `plain` |
| `suspended` | `idle` |
| `not-mounted`, `left-out-unmounted`, `not-visible` | `dashed` |

No keys: none of them is a control.
