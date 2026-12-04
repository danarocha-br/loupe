# PanelFooter

The panel's pinned footer card (DESIGN.md "Layout", "Reset all" and "Undo"). One row: light or dark, ↺ (Reset all), the count of what the Proposal will list, then Copy Proposal in its slot. ↺ asks first: its confirm, `ResetAllConfirm`, stands over the footer until it is answered. Over the card, never in its place, its bar slot: after a reset, a Discard or a Keep, an undo bar, what was done and a round Undo; and above that, while one stands, the view's copied toast.

```tsx
<PanelFooter
  ref={frame}
  footer={view.footer}
  words={footerWords}
  undo={offer?.text ?? null}
  toast={<CopyLanded flow={copy} />}
  theme={theme}
  resetAllRef={resetAll}
  undoRef={undo}
  confirmReturnFocus={confirmReturn}
  onResetAll={standConfirm}
  onConfirm={(reset) => (reset ? resetAllUndoably() : takeConfirmDown())}
  onUndo={takeUndo}
  onTheme={onTheme}
  copy={<CopyFlow nothingToCopy={view.footer.copyEnabled ? null : footerWords.nothingToCopy} frame={frame} />}
/>
```

## Interface

- `footer`: `panelView()`'s `FooterView`: `count`, the count's two parts as drawn (`changes`, "2 changes" or "No changes", and `heldOpen`, "1 held open" or null), `countText`, the same with `words.countSeparator` as one phrase, which the view says, `resetAll` (every record Reset all discards; ↺ is hidden while it is empty), `confirm` (the Reset all confirm, `ResetAllView`, while it stands, else null) and `copyEnabled`, which the view reads for Copy Proposal.
- `words`: `panelView()`'s `FooterWords`: ↺'s name and tooltip, the count's separator ("·"), Undo, the theme's name and tooltips, and the words the confirm and Copy Proposal take ("Cancel", "No changes", "Nothing to copy yet"). The confirm's question and sentence are `words.confirm`'s, which `panelView()` fills in as `confirm.heading` and `confirm.sentence`; its answer that acts is `words.resetAll`.
- `undo`: what the last reset, Discard or Keep did, the undo bar's words beside its Undo; null while there is no offer, and the bar isn't drawn.
- `toast`: the copied toast while it stands, the view's `CopyToast`, drawn in the bar slot above the undo bar.
- `theme`: `light` or `dark`; the theme toggle is pressed in dark.
- `ref`: the footer card, which Copy Proposal's popovers stand over. `resetAllRef` and `undoRef`: the view moves focus between them as an offer comes and goes. `confirmReturnFocus`: where focus goes as the confirm closes, read after its closing render: Undo after Reset all, ↺ after Cancel or Escape, the view's heading when the view takes it down with nothing left to reset. Without one, back to what had focus as it opened.
- `onResetAll()`: ↺ pressed; the view stands the confirm. `onConfirm(reset)`: the confirm answered, Reset all (`true`) or Cancel or Escape (`false`); the view takes it down, and on Reset all resets and keeps the offer.
- `onUndo()`, `onTheme()`: the view puts the records back, and switches the theme.
- `copy`: Copy Proposal, the view's, drawn from the Copy flow's patterns, at the row's end.

## States

| Attribute | Draws |
| --- | --- |
| `data-footer-slot` | The bar slot, over the card and never in its place: in the sheet's flow, so a bar takes its room from the middle and stands over no control. The toast above the undo bar, 8px apart and 8px over the card. Empty, it takes no room. |
| `data-footer-undo`, `data-footer-undo-button` | The undo bar, a Bar (ui/bar/): a tick, what was done as its title, and a round Undo (Button `secondary`, `lg`) as its action. |
| `data-footer` | The card: at the sheet's foot, in its 8px padding, 14px inside, `--radius-card`. |
| `data-footer-row` | The theme, ↺, the count, then Copy Proposal, 8px apart, on one line. The count takes what the others leave, its words wrapping in it as Copy opens into its split; where even its longest word can't fit beside the open split (in a 320px window, whose footer card is 288px wide), Copy wraps to a line of its own: nothing clips. |
| `data-footer-theme` | The theme: Toggle's `tool` look, icon only, a bare glyph in a 36px (`lg`) box, level with the round copy button; pressed in dark, unmarked. |
| `data-footer-reset` | ↺: Button's `tool` look, icon-only, 28px. Not drawn while there is nothing to reset. |
| `data-footer-count` | The count in Title, `--ink`, tabular figures, filling what the row leaves. |
| `data-reset-confirm` | The Reset all confirm, an AlertDialog in the popover's look. It stands on the footer (its anchor, `--footer`), 8px in from each side and 10px over it, as tall as what it lists up to 8px under the window's top; past that its list scrolls and its answers stay pinned. Where anchor positioning is missing, the browser centres it, 8px clear of the window's edges, and its list scrolls past that. A word too long for its line, a long route's, breaks rather than run out of the box. While it stands the footer is `data-asking`. |
| `data-asking` | On the footer while the confirm stands: it sticks to the sheet's foot (`position: sticky`), so in a window too low for the panel, where the whole sheet scrolls, no scroll or shrinking window carries the confirm's anchor, and the confirm, out of view. As the confirm closes the footer goes back to its place, and what took focus (↺, Undo, or the view's heading) is brought into view, since the confirm hands focus on without scrolling. |
| `data-reset-sentence` | The sentence, inside AlertDialog's: its counts in tabular figures. |
| `data-reset-confirm-reset` | Its answer that acts, Reset all, beside Cancel: a hook for the view's tests and `pnpm visual`'s recorder, which tell it from ↺, named the same. |
| `data-reset-items`, `data-reset-item` | What it drops, a row each by kind (`change`, `held-open`, `review`), 4px apart: `data-reset-component`, the component in Code Name, breaking only where its words meet (`Breakable`), mid-word only when one word is wider than the box; `data-reset-elsewhere`, the route a change or a record is on when it isn't this page's ("on /settings"), in Small `muted`; `data-reset-mark`, a change's prop glyph, the lock for a state held open, or review's idle ring, 16px, in `icon`; and `data-reset-text`, what it is in Mono, or why a record is held, in Small `muted` on a line of its own. |
| `data-footer-changes`, `data-footer-held-open` | Its two parts, a space apart: the changes, then what is held open, `data-footer-separator` ("·") and `data-footer-held-open-words` a space apart. Each takes the count's look; each space is its own, so the look can choose where the count may wrap. |

Under forced colours the card keeps a transparent border, which they draw.

## ARIA and keys

- A `footer` element: in the panel's `section` it closes that section, and only on its own (as the tests draw it) is it the `contentinfo` landmark.
- The count is its own visible words, with no hidden copy: its two parts read as `countText`, the phrase the view announces once as it changes.
- ↺ is a button named "Reset all" by hidden text, its tooltip "Reset all…", `aria-haspopup="dialog"`, and `aria-expanded` while its confirm stands. With nothing to reset it isn't drawn, since an off glyph says nothing.
- The confirm is a modal `alertdialog`, named by its question ("Reset everything on /billing?", or "Reset everything?" when anything it lists is on another route) and described by its sentence ("2 changes, 1 held-open state and 1 held for review go back to the app’s values."). It opens on Cancel; everything behind it is inert, the rest of the footer and the dimmed list included, and the host's page with them. What it lists is a `list`, each row read as the component, then what it drops; the marks are `aria-hidden`. Once the list scrolls it is a tab stop too, after the answers. Escape or Cancel close it, dropping nothing, and focus goes back to ↺; Reset all closes it and acts, and ↺ goes, so focus moves to Undo; when Undo is taken, back to ↺, or to the view's heading while ↺ stays hidden. Should the view take it down because nothing is left to drop, ↺ is gone too, and focus goes to the view's heading. A press outside it does nothing.
- The bar slot has no live role, and neither has a bar: the view's announcer says the undo offer once as it comes, and each copy once (the toast is `aria-hidden`). The undo bar's tick is `aria-hidden`; its Undo is a button named "Undo". The offer has no timer (WCAG 2.2.1): it stands until it is taken, replaced, or the Overrides move on.
- Tab goes Undo (while an offer stands), theme, ↺, then Copy Proposal (and its ⌃): the document's order. Nothing in the slot stands over a control, so focus is never covered by it.
- The theme is a toggle button named "Dark theme" (`aria-pressed`); its tooltip says the theme a press switches to.

## Tests

`footer.test.tsx`: the count drawn in its two parts as the phrase it says, "No changes" with no held-open part; ↺ named Reset all, its tooltip and callback, and hidden with nothing to reset; the undo bar, its words and round Undo, and the slot empty without it; the toast stacked above the undo bar, the slot before the card; the theme's pressed state and tooltips; the row's order and its Tab order; and axe.

`reset-all-confirm.test.tsx`: ↺'s `aria-haspopup` and `aria-expanded`; the dialog's name, description and modality, its rows in order with their marks, and its answers; Cancel first, also when the list scrolls; the rest of the footer and the list inert; Cancel and Escape dropping nothing with focus back on ↺; Reset all answering with focus on the Undo the same render draws; `data-asking` only while it stands, and what takes focus after it brought into view, outside the footer too; the static drawing, short and long; and axe, open and static. Axe in Chromium (`pnpm visual`'s `states/<theme>/reset-confirm`) proves `inert` exempts the dimmed list from colour contrast.
