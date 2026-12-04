# PanelFooter

The panel's pinned footer card (DESIGN.md "Layout", "Reset all" and "Undo"). One row: light or dark, ↺ (Reset all), the count of what the Proposal will list, then Copy Proposal in its slot. ↺ asks first: its confirm, `ResetAllConfirm`, stands over the footer until it is answered. Over the card, never in its place, its bar slot: after a reset, a Discard or a Keep, an undo bar, what was done and a round Undo; and above that, while one stands, the view's copied toast. The room a bar takes eases open and shut, and an undo bar fades out as it goes; both snap under reduced motion.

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
- `ref`: the footer card, which Copy Proposal's popovers stand over. `slotRef`: the bar slot over it, which they stand over instead while an undo bar stands there. `resetAllRef` and `undoRef`: the view moves focus between them as an offer comes and goes. `confirmReturnFocus`: where focus goes as the confirm closes, read after its closing render: Undo after Reset all, ↺ after Cancel or Escape, the view's heading when the view takes it down with nothing left to reset. Without one, back to what had focus as it opened.
- `onResetAll()`: ↺ pressed; the view stands the confirm. `onConfirm(reset)`: the confirm answered, Reset all (`true`) or Cancel or Escape (`false`); the view takes it down, and on Reset all resets and keeps the offer.
- `onUndo()`, `onTheme()`: the view puts the records back, and switches the theme.
- `copy`: Copy Proposal, the view's, drawn from the Copy flow's patterns, at the row's end.

## States

| Attribute | Draws |
| --- | --- |
| `data-footer-slot` | The bar slot, over the card and never in its place: in the sheet's flow, so a bar takes its room from the middle and stands over no control. The toast above the undo bar, each 8px over what's under it, the card included. Empty, it takes no room, but while its room closes on the last bar to go. While an undo bar leaves from under the toast, the toast keeps to the room's top, so it sinks with the room, standing over the fading bar; a leaving toast keeps to the room's top itself (copy-flow.css), under an undo bar that stays. |
| `data-moving` | On the slot while its room eases to a bar's coming or going: `open` over `--duration-close` on `--ease-land`, `close` over `--duration-open` on `--ease-drawer`, the copy split's pair. The slot is measured (`useSlotRoom`), whatever changes in it, the toast's own state too, and while it moves it clips only what rises above it, so a bar's lift still shows at its sides and foot. At rest it lets go of its height. Under reduced motion, and where the browser has no `matchMedia`, it snaps. |
| `data-footer-undo`, `data-footer-undo-button` | The undo bar, a Bar (ui/bar/): a tick, what was done as its title, and a round Undo (Button `secondary`, `lg`) as its action. It fades in over `--duration-toast`. |
| `data-leaving` | An undo bar on its way out (its offer taken, replaced, or let go): kept where it stood, out of the slot's flow, `inert` and `aria-hidden`, as it fades and drops 8px over `--duration-close` on `--ease-land` and the room closes under it; then it goes, on its opacity's `transitionend` or the time's end. A new offer takes it back, live. Not under reduced motion: there it goes at once. |
| `data-footer` | The card: at the sheet's foot, in its 6px padding, at least 48px (`--height-xl`) tall, 6px inside on the right, top and bottom, 8px on the left, `--radius-2xl`, the `tile` ground and the `lift-card` lift. |
| `data-footer-row` | The theme, then ↺ and the count together, centred in what the theme and Copy Proposal leave, then Copy Proposal, 8px apart. The count is as narrow as its break after "·" lets it be, and grows to its one line where the row has room; as the row runs out (a 320px window, whose footer card is 288px wide, a larger text size, the open split) "· N held open" goes under the changes and the row grows. The row is a container, `footer-row`: narrower than 16.5em of its own text size, Copy's split lets its words go (copy-flow.css), so at 288px it stays on the row at a 20px text size too. Where even that can't fit (a long state's words, "Not copied", in a narrow window), Copy wraps to a line of its own: nothing clips. |
| `data-footer-theme` | The theme: Toggle's `tool` look, icon only, an 18px glyph in a 28px (`md`) box; pressed in dark, unmarked. |
| `data-footer-reset` | ↺: Button's `tool` look, icon-only, an 18px glyph in a 28px box. Not drawn while there is nothing to reset, and the count stands where it stood. |
| `data-footer-count` | The count in Title, `--ink`, tabular figures; its "· N held open" in `changed-text`. |
| `data-reset-confirm` | The Reset all confirm, an AlertDialog in the popover's look. It stands on the footer (its anchor, `--footer`), 8px in from each side and 10px over it, as tall as what it lists up to 8px under the window's top; past about five rows, and past that height, its list scrolls and its answers stay pinned. The list never gives up more than a row's first line, and a third of the next where there is one: in a window too low for even that (800 × 300 at a 32px text size), the box scrolls as a whole and opens at its end, on the rows and its answers, the question above them, its answers pinned at its foot: AlertDialog's own, in its `.md`. The list is this pattern's, in AlertDialog's body, so it sizes that part and runs it to the box's edges. Where anchor positioning is missing, the browser centres it, 8px clear of the window's edges, and its list scrolls past that. A word too long for its line, a long route's, breaks rather than run out of the box. While it stands the footer is `data-asking`. |
| `data-asking` | On the footer while the confirm stands: it sticks to the sheet's foot (`position: sticky`), so in a window too low for the panel, where the whole sheet scrolls, no scroll or shrinking window carries the confirm's anchor, and the confirm, out of view. As the confirm closes the footer goes back to its place, and what took focus (↺, Undo, or the view's heading) is brought into view, since the confirm hands focus on without scrolling. |
| `data-reset-sentence` | The sentence, inside AlertDialog's: its counts in tabular figures. |
| `data-reset-confirm-reset` | Its answer that acts, Reset all, beside Cancel: a hook for the view's tests and `pnpm visual`'s recorder, which tell it from ↺, named the same. |
| `data-reset-items`, `data-reset-item` | What it drops, a row each by kind (`change`, `held-open`, `review`), running to the box's edges between a `rule` under the sentence and one over the answers, each row on a `rule` of its own, 12px over and under, 14px in: `data-reset-mark`, a change's prop glyph, the lock for a state held open, or review's idle ring, 18px, in `icon`, in an 18px lane at the row's start, level with its first line, 10px before its words; `data-reset-component`, the component in Code Name, breaking only where its words meet (`Breakable`), mid-word only when one word is wider than the box; `data-reset-elsewhere`, the route a change or a record is on when it isn't this page's ("on /settings"), in Small `muted`; and `data-reset-text`, what it is in Mono, or why a record is held, in Small `muted` on a line of its own. A state held open is on the `changed-wash`, its lock in `changed`, its words in `changed-text`. |
| `data-footer-changes`, `data-footer-held-open` | Its two parts, a space apart: the changes, then what is held open, `data-footer-separator` ("·") and `data-footer-held-open-words` a space apart. Each takes the count's look; each space is its own, so the look can choose where the count may wrap. |

Under forced colours the card keeps a transparent border, which they draw.

## ARIA and keys

- A `footer` element: in the panel's `section` it closes that section, and only on its own (as the tests draw it) is it the `contentinfo` landmark.
- The count is its own visible words, with no hidden copy: its two parts read as `countText`, the phrase the view announces once as it changes.
- ↺ is a button named "Reset all" by hidden text, its tooltip "Reset all…", `aria-haspopup="dialog"`, and `aria-expanded` while its confirm stands. With nothing to reset it isn't drawn, since an off glyph says nothing.
- The confirm is a modal `alertdialog`, named by its question ("Reset everything on /billing?", or "Reset everything?" when anything it lists is on another route) and described by its sentence ("2 changes, 1 held-open state and 1 held for review go back to the app’s values."). It opens on Cancel; everything behind it is inert, the rest of the footer and the dimmed list included, and the host's page with them. What it lists is a `list`, each row read as the component, then what it drops; the marks are `aria-hidden`. Once the list scrolls it is a tab stop too, after the answers. Escape or Cancel close it, dropping nothing, and focus goes back to ↺; Reset all closes it and acts, and ↺ goes, so focus moves to Undo; when Undo is taken, back to ↺, or to the view's heading while ↺ stays hidden. Should the view take it down because nothing is left to drop, ↺ is gone too, and focus goes to the view's heading. A press outside it does nothing.
- The bar slot has no live role, and neither has a bar. A leaving undo bar is `inert` and `aria-hidden` as it fades: nothing reaches it or reads it, and `undoRef` holds nothing. The view's announcer says the undo offer once as it comes, and each copy once (the toast is `aria-hidden`). The undo bar's tick is `aria-hidden`; its Undo is a button named "Undo". The offer has no timer (WCAG 2.2.1): it stands until it is taken, replaced, or the Overrides move on.
- Tab goes Undo (while an offer stands), theme, ↺, then Copy Proposal (and its ⌃): the document's order. Nothing in the slot stands over a control, so focus is never covered by it.
- The theme is a toggle button named "Dark theme" (`aria-pressed`); its tooltip says the theme a press switches to.

## Tests

`footer.test.tsx`: the count drawn in its two parts as the phrase it says, "No changes" with no held-open part; ↺ named Reset all, its tooltip and callback, and hidden with nothing to reset; the undo bar, its words and round Undo, and the slot empty without it; the toast stacked above the undo bar, the slot before the card; the theme's pressed state and tooltips; the row's order and its Tab order; axe; the slot's room opening and closing as bars and the toast come and go, a leaving bar kept inert and hidden until its fade or its time ends, taken back by a new offer, and all of it snapping under reduced motion; and the CSS: the slot's easing pairs and its clip only while it moves, the footer sticky while asking, and the confirm's list keeping its rows in a low window, its box opening at its end with its answers pinned.

`reset-all-confirm.test.tsx`: ↺'s `aria-haspopup` and `aria-expanded`; the dialog's name, description and modality, its rows in order with their marks, and its answers; Cancel first, also when the list scrolls; the rest of the footer and the list inert; Cancel and Escape dropping nothing with focus back on ↺; Reset all answering with focus on the Undo the same render draws; `data-asking` only while it stands, and what takes focus after it brought into view, outside the footer too; the static drawing, short and long; and axe, open and static. Axe in Chromium (`pnpm visual`'s `states/<theme>/reset-confirm`) proves `inert` exempts the dimmed list from colour contrast.
