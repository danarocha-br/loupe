# PanelFooter

The panel's pinned footer card (DESIGN.md "Layout" and "Undo"). One row: light or dark, ↺ (Reset all), the count of what the Proposal will list, then Copy Proposal in its slot. After a reset, what it dropped and Undo stand on a line of their own over the row.

```tsx
<PanelFooter
  ref={frame}
  footer={view.footer}
  words={footerWords}
  undo={offer?.text ?? null}
  theme={theme}
  resetAllRef={resetAll}
  undoRef={undo}
  onResetAll={resetAllUndoably}
  onUndo={takeUndo}
  onTheme={onTheme}
  copy={<CopyFlow nothingToCopy={view.footer.copyEnabled ? null : footerWords.nothingToCopy} frame={frame} />}
/>
```

## Interface

- `footer`: `panelView()`'s `FooterView`: `count`, the count's two parts as drawn (`changes`, "2 changes" or "No changes", and `heldOpen`, "1 held open" or null), `countText`, the same with `words.countSeparator` as one phrase, which the view says, `resetAll` (every record Reset all discards; ↺ is hidden while it is empty), `confirm` (always null: Reset all acts at once) and `copyEnabled`, which the view reads for Copy Proposal.
- `words`: `panelView()`'s `FooterWords`: ↺'s name and tooltip, the count's separator ("·"), Undo, the theme's name and tooltips, and the words the confirm and Copy Proposal take ("Cancel", "No changes", "Nothing to copy yet").
- `undo`: what the last reset dropped, beside its Undo; null while there is no offer.
- `theme`: `light` or `dark`; the theme toggle is pressed in dark.
- `ref`: the footer card, which Copy Proposal's popovers stand over. `resetAllRef` and `undoRef`: the view moves focus between them as an offer comes and goes.
- `onResetAll()`, `onUndo()`, `onTheme()`: the view resets, keeps the offer and puts the records back, and switches the theme.
- `copy`: Copy Proposal, the view's, drawn from the Copy flow's patterns, at the row's end.

## States

| Attribute | Draws |
| --- | --- |
| `data-footer` | The card: at the sheet's foot, in its 8px padding, 14px inside, the undo offer 10px over its row, `--radius-card`. |
| `data-footer-undo`, `data-footer-undo-what`, `data-footer-undo-button` | What a reset dropped, cut short, in Small; then Undo in Control at 600, underlined. Empty, it leaves the layout. |
| `data-footer-row` | The theme, ↺, the count, then Copy Proposal, 8px apart, on one line. The count takes what the others leave, its words wrapping in it as Copy opens into its split; where even its longest word can't fit beside the open split (in a 320px window, whose footer card is 288px wide), Copy wraps to a line of its own: nothing clips. |
| `data-footer-theme` | The theme: Toggle's `tool` look, icon only, a bare glyph in a 36px (`lg`) box, level with the round copy button; pressed in dark, unmarked. |
| `data-footer-reset` | ↺: Button's `tool` look, icon-only, 28px. Not drawn while there is nothing to reset. |
| `data-footer-count` | The count in Title, `--ink`, tabular figures, filling what the row leaves. |
| `data-footer-changes`, `data-footer-held-open` | Its two parts, a space apart: the changes, then what is held open, `data-footer-separator` ("·") and `data-footer-held-open-words` a space apart. Each takes the count's look; each space is its own, so the look can choose where the count may wrap. |

Under forced colours the card keeps a transparent border, which they draw.

## ARIA and keys

- A `footer` element: in the panel's `section` it closes that section, and only on its own (as the tests draw it) is it the `contentinfo` landmark.
- The count is its own visible words, with no hidden copy: its two parts read as `countText`, the phrase the view announces once as it changes.
- ↺ is a button named "Reset all" by hidden text, its tooltip "Reset all…". With nothing to reset it isn't drawn, since an off glyph says nothing. When Reset all acts it goes, so the view moves focus to Undo; when Undo is taken, back to ↺, or to the view's heading while ↺ stays hidden.
- Tab goes theme, ↺, then Copy Proposal (and its ⌃): the document's order.
- The theme is a toggle button named "Dark theme" (`aria-pressed`); its tooltip says the theme a press switches to.

## Tests

`footer.test.tsx`: the count drawn in its two parts as the phrase it says, "No changes" with no held-open part; ↺ named Reset all, its tooltip and callback, and hidden with nothing to reset; the undo offer and Undo; the theme's pressed state and tooltips; the row's order and its Tab order; and axe.
