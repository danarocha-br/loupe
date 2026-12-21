# FlagsCard and FlagRow

The Feature flags card (DESIGN.md "Notices and status"), the MVP's only rule preview. Each flag the app declares, its options as one radio group, and what shows now at the right of its line; Clear on a flag previewed, and Clear flag previews under them all. While previews are off, one line says so, and why once opened.

```tsx
<FlagsCard
  ref={card}
  flags={flagsCard(current)}
  busy={busy}
  onPreview={(key, value) => preview(key, value)}
  onClear={(key, from) => clear(key, from)}
  onClearAll={(from) => clearAll(from)}
  words={commandWords}
  onCopy={copyToClipboard}
/>
```

It writes nothing. The view (`flags.tsx`) reads the flags store, asks it to preview or clear one write at a time, says a refused write through the announcer, and moves focus on once a Clear has gone, or once a refused write's re-read has taken the pressed option away.

## Interface

- `flags`: `panelView()`'s `FlagsCardView` (`flagsCard(view)`): `title`, `meta`, `loading`, `off` (`{ title, why, reason, fix }`), `empty`, `rows`, `error`, `lasts`, `clearAll` (`{ label, enabled }`).
- Each row, `panelView()`'s `FlagRowView`: `key`, `glyph` (`toggle` for a flag that is on or off, `tag` for one with other options), `previewing`, `description`, `note`, `options` (`{ label, value }`), `checked` (its place in `options`, null while the app decides), `state`, `clear`.
- `busy`: a write is out; Clear and Clear flag previews are off meanwhile, `aria-disabled` and still focusable (Button's `focusableWhenDisabled`), so the one just pressed keeps the keyboard while its write runs. The options stay on: a chip pressed keeps focus the same way. With nothing to clear, Clear flag previews is natively disabled, out of the Tab order.
- `onPreview(key, value)`, `onClear(key, from)`, `onClearAll(from)`: `from` is the button, so the view can move focus on.
- `ref`: the card, for the view's focus. `words` and `onCopy`: the fix's command, as CommandLine takes them.

## States

| Attribute | Draws |
| --- | --- |
| `data-flags` | Card `divided`, its parts on hairlines; its head Card's, led by the flag glyph (18, `icon`), then the title (Title, `ink`) and Marks' `Meta` in mono at the right. |
| `data-flag` (its key), `data-flag-glyph`, `data-previewing` | A Row: its glyph in the glyph column (a toggle, or a tag whose hole is `changed` while previewed), the key in mono, then its dot (`changed` while previewed, an `off` ring otherwise); washed in `changed-wash` while previewed. |
| `data-flag-state` | What shows now, a Row's meta at the line's right: `faint` mono, `changed-text` while previewed. |
| `data-flag-clear` | Clear, as a prop's Reset is: its word in `changed-text`, its glyph in `changed`; a Row's tool on the line, its word ending on the row's 14px edge. |
| `data-flag-options` | The flag's ChipGroup: placed 10px under what precedes it; the chips' own size is the primitive's. |
| `data-flags-muted` | What says more: Small, muted at 400. |
| `data-flags-off`, `data-flags-why`, `data-flags-reason` | A part of its own: the lock in the glyph column, "Flag previews are off · why" in Title, the chevron; opened, why (Small, `muted`) and the fix, 8px apart, in the text's column, past a Row's glyph column (`--row-glyph`) and 10px. |
| `data-flags-error` | A part on `error-wash`: an 8px `error` dot centred in a Row's glyph column (`--row-glyph`), the words in Body Strong and `ink`. |
| `data-flags-lasts`, `data-flags-clear-all` | A Row with the clock (`muted`) in its glyph column: how long a preview lasts, 12px muted, and Clear flag previews under it, Button `secondary` at `lg`, at its own width at the column's right. |

A flag's options (`data-flag-options`) sit 10px under what precedes them. Their widths and wrapping are ChipGroup's: each chip at its own width, 6px apart, onto lines of their own, none narrowing past its longest word.

## ARIA and keys

- The title is a level-2 heading, as every list card's is.
- A flag's options are a radio group named by its key, one Tab stop; arrows move between them. Nothing is checked while the app decides.
- Clear and Clear flag previews are buttons named by their words; their icons, and each flag's glyph, are hidden.
- Previews off is a Collapsible: a button with `aria-expanded`.
- A refused write is shown under the flags and said, assertively, by the view.

## Tests

`flags-card.test.tsx`: the radio groups and what shows now, previewing and clearing through the callbacks, a refused write and `busy`, previews off and its fix, reading and no flags, and axe ready and off. The view's own (`flags.test.tsx`) drives the card through the store.
