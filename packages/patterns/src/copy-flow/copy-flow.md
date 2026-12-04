# CopySplit, DetailsForm, NotCopied and CopyToast

Copy Proposal's drawn parts (ADR 0002; Paper's "Copy flow v2 · A"; DESIGN.md "Copy Proposal"). The copy button sits at the end of the footer's row: round at rest, it opens into a split while the pointer is over it, focus is within it, or the details or a refusal stand. Its main half copies in one click, under the title given so far or the suggested one; its chevron opens the details, a title and a designer. A copy that lands shows a tick on the button for a moment and a toast, on Bar in the footer's bar slot, says what went; a refused one shows a warning on it, and a card at the top of the panel's middle says why, holds the Proposal's text to copy by hand, tries again, and closes.

The parts draw and call back. The view (`copy-flow.tsx`) keeps the state machine: it runs the copy, decides which state the button shows and whether the split stays open, whether the card stands, where focus goes, the timers that turn the button back and take the toast away, the form's text, and what the announcer says. It places the details' popover (ui/popover/) over the footer, and the card at the top of the middle, before the notices. The popover hands focus back to the chevron as it closes, or to the card's heading when a refusal of the details' copy brought the card.

```tsx
<CopySplit ref={split} mainRef={main} chevronRef={chevron} state={state} busy={busy} nothingToCopy={nothingToCopy} expanded={detailsOpen} open={popoverOpen} words={copyWords} onCopy={copyNow} onDetails={toggleDetails} />
<Popover open={details} …>
  <PopoverPanel label={copyWords.details} anchor={frame} returnFocus={detailsReturn} initialFocus={titleField}>
    <DetailsForm title={title} designer={designer} missing={missing} busy={busy} words={copyWords} titleRef={titleField} onTitle={…} onDesigner={…} onSubmit={…} />
  </PopoverPanel>
</Popover>
{failure && <NotCopied ref={card} headingRef={cardHeading} said={copyWords.notCopiedText(reason, text !== "")} text={text} busy={busy} words={copyWords} onRetry={tryAgain} onClose={closeCard} />}
// In the footer's bar slot (PanelFooter's `toast`), above the undo bar:
{toast && <CopyToast title={toast.title} words={copyWords} />}
```

## Interface

- Every part takes `words`, `panelView()`'s `CopyWords`.
- `CopySplit`: `state` (`idle`, `copied` or `failed`), `busy`, `nothingToCopy` (`FooterWords.nothingToCopy` while there is nothing to copy, else null), `expanded` (the details stand open: the chevron's `aria-expanded`), `open` (the details or the refused card stand: the split stays open), `ref` (the split, which a press on stays the popover's own), `mainRef` and `chevronRef` (for focus to go back to), `onCopy()`, `onDetails()`.
- `DetailsForm`: `title`, `designer`, `missing` (copied with no title), `busy`, `titleRef`, `onTitle(title)`, `onDesigner(designer)`, `onSubmit()` (the view checks the title).
- `NotCopied`: `said` (why, `CopyWords.notCopiedText`), `text` (the Proposal's, empty when it wasn't built), `busy`, `ref` (the card), `headingRef` (its heading, for focus to move to), `onRetry()`, `onClose()` (its ×).
- `CopyToast`: `title`, the one the copy went under.

## States

| Attribute | Draws |
| --- | --- |
| `data-copy-split` | At rest, the main half alone: the round 36px ink Button (`primary`, `lg`, round, icon only), its glyph alone. The split's words go, and the rule and the chevron fold away from the eye, the chevron still in the Tab order. |
| `:hover` (where a pointer can hover), `:focus-within`, `data-open` | The split: a 40px ink pill as wide as its words, its main half (its glyph and "Copy" in Body Strong), a 1px rule, the 41px chevron in a wash. Under a pointer, each half washes. |
| `data-off` | Nothing to copy: the button fades to 0.45 as one, round or split, and nothing in it hovers. |
| `data-state` | Styles nothing: the markup changes the glyph alone, the copy icon (`idle`), a tick (`copied`), a warning (`failed`), on the same ink in every state. |
| `data-copy-form`, `data-copy-submit` | The title, the designer and the copy, 12px apart; the copy as wide as the fields. |
| `data-not-copied` | A Card (`plain`), its × (`data-not-copied-close`, Button `tool`) at its top right. |
| `data-not-copied-head`, `data-not-copied-badge`, `data-not-copied-why`, `data-not-copied-tag` | A 24px badge, the warning in `error` on `error-wash`, level with the heading (Body at 600, `ink`); why under it in Small, `muted`; then the "Not copied" Tag. |
| `data-not-copied-text` | "Copy it by hand" (Small at 500, `muted`) over the Proposal's text in Field's `well`. |
| `data-copy-actions` (`data-alone`) | Try again (`secondary`) across, Select all (soft, `lg`) at 112px beside it; alone, Try again across. |
| `data-copy-toast`, `data-toast-title` | A Bar (ui/bar/), hidden whole from a screen reader, rising 4px into place over `--duration-toast`: its lead the `ok` badge (`BarOk`), `Copied “title”` its title, the title in a `bdi`, and what to do with it as its detail. The footer's bar slot holds it, above the undo bar when one stands. |

Under forced colours the button keeps one `ButtonText` edge, drawn inside it, so it stays 36px round and 40px split. Under reduced motion the toast appears in place.

## ARIA and keys

- The halves are buttons. The main half is named by its state's words ("Copy Proposal", "Copied", "Not copied"), the same name round and split; split, its words start that name ("Copy", WCAG 2.5.3). Tab reaches it round, which opens the split, and the next Tab reaches the chevron; Shift+Tab into the chevron opens it too. A press focuses the main half, which WebKit doesn't do for a tap, so on a touch screen, where nothing hovers, the first tap copies and opens the split, and the chevron is a tap away. That focus draws no ring; focus already on it, as the keyboard leaves it, is left as it is, ring and all. With focus within the button, a press inside it leaves focus there, so pressing the chevron doesn't take focus off the main half and fold the split before the click lands; from outside, a press focuses as the browser does. The chevron is named by hidden text, "Copy with details", with `aria-haspopup="dialog"` and `aria-expanded` while the details or a refusal from it stand open. A copy out sets `aria-busy` on the split. With nothing to copy both halves stay in the Tab order, `aria-disabled`, their tooltip "Nothing to copy yet", and a press does nothing.
- The details' title is required; copied without one, its error is the form's own (Field's description), never the browser's bubble. Enter in a field submits.
- A refused copy's card isn't a dialog or a live region: its heading is level 3, focusable (`tabindex="-1"`) for the view to move focus to as it comes, out of the Tab order. "Copy it by hand" is a level-4 heading over the Proposal's text, a read-only text box named "The Proposal"; Select all focuses and selects it. Try again is `aria-disabled` while a copy is out, so it keeps focus. The × is a button named "Close", its tooltip the same, last in the Tab order. The view closes the card on Esc too (escape.ts), and hands focus back to Copy when it was in the Toolbar.
- The toast is `aria-hidden`: the view's announcer says each copy once (`CopyWords.copiedText`), and each refusal as an alert.
- The details are Popover's dialog: Escape and a press outside close it, and focus goes back to the chevron, or on to the card a refusal of its copy brings.

## Tests

`copy-flow.test.tsx`: each half and its callback, one name round and split, each state's glyph, words and `aria-expanded`, off and busy, and the CSS that keeps the chevron in the Tab order at rest; the form's fields, edits, submit by button and Enter, and the missing title; the refused card with and without the text, its order, Select all, Try again and its close; the toast's words and its hiding; and axe for each. The flow itself (copying, timers, focus, announcements) is the view's, in `copy.test.tsx`.
