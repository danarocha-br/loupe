# CopySplit, DetailsForm, NotCopied and CopyToast

Copy Proposal's drawn parts (ADR 0002; Paper's "Copy flow v2 · A"; DESIGN.md "Copy Proposal"). The copy button sits at the end of the footer's row: round at rest, it opens into a split while the pointer is over it, focus is within it, or the details or a refusal stand. Its main half copies in one click, under the title given so far or the suggested one; its chevron opens the details, a title and a designer. A copy that lands shows a tick on the button for a moment and a toast, on Bar in the footer's bar slot, says what went; a refused one shows a warning on it, and a card at the top of the panel's middle says why, holds the Proposal's text to copy by hand, tries again, and closes.

The parts draw and call back. The view (`copy-flow.tsx`) keeps the state machine: it runs the copy, decides which state the button shows and whether the split stays open, whether the card stands, where focus goes, the timers that turn the button back and take the toast away, the form's text, and what the announcer says. It places the details' popover (ui/popover/) over the footer, or over the footer's bar slot (PanelFooter's `slotRef`) while an undo bar stands in it, so they stand clear of it; and the card at the top of the middle, before the notices. The chevron is the popover's trigger (ui/popover/'s `PopoverTrigger`), so `CopySplit` is drawn inside the view's `Popover`, beside the panel: a press on the chevron asks the Popover to open or close the details, and the trigger says whether they stand open. The popover hands focus back to the chevron as it closes, or to the card's heading when a refusal of the details' copy brought the card.

```tsx
<Popover open={details} onOpenChange={askDetails}>
  <CopySplit mainRef={main} chevronRef={chevron} state={state} busy={busy} nothingToCopy={nothingToCopy} open={popoverOpen} words={copyWords} onCopy={copyNow} />
  <PopoverPanel anchor={undoStands ? slot : footer} returnFocus={detailsReturn} initialFocus={titleField}>
    <DetailsForm title={title} designer={designer} missing={missing} busy={busy} words={copyWords} titleRef={titleField} onTitle={…} onDesigner={…} onSubmit={…} />
  </PopoverPanel>
</Popover>
{failure && <NotCopied ref={card} headingRef={cardHeading} said={copyWords.notCopiedText(reason, text !== "")} text={text} busy={busy} words={copyWords} onRetry={tryAgain} onClose={closeCard} />}
// In the footer's bar slot (PanelFooter's `toast`), above the undo bar; kept as it fades, then taken out:
{shown && <CopyToast title={shown.title} leaving={toast === null} words={copyWords} />}
```

## Interface

- Every part takes `words`, `panelView()`'s `CopyWords`.
- `CopySplit`: `state` (`idle`, `copied` or `failed`), `busy`, `nothingToCopy` (`FooterWords.nothingToCopy` while there is nothing to copy, else null), `open` (the details or the refused card stand: the split stays open), `mainRef` and `chevronRef` (for focus to go back to), `onCopy()`. The chevron calls back through the `Popover` it is drawn in (its `onOpenChange`), and takes whether the details stand open from it: drawn alone, outside one, it is a plain button that opens nothing.
- `DetailsForm`: `title`, `designer`, `missing` (copied with no title), `busy`, `titleRef`, `onTitle(title)`, `onDesigner(designer)`, `onSubmit()` (the view checks the title).
- `NotCopied`: `said` (why, `CopyWords.notCopiedText`), `text` (the Proposal's, empty when it wasn't built), `busy`, `ref` (the card), `headingRef` (its heading, for focus to move to), `onRetry()`, `onClose()` (its ×).
- `CopyToast`: `title`, the one the copy went under; `leaving`, while it fades out (the view keeps it that long, then takes it out).

## States

| Attribute | Draws |
| --- | --- |
| `data-copy-split` | At rest, the round 36px ink button (`primary`, `full`), its glyph alone at its centre: the words' lane, the rule's and the chevron's run to 0 wide inside a pill that clips them (`overflow: clip`), the chevron still in the Tab order. The words (`data-copy-words`) are hidden while their lane is shut, so the round button's tree is its name alone; they show from the moment it opens until it has shut. |
| `:hover` (where a pointer can hover), `:focus-within`, `data-open` | The split: the same 36px pill as wide as its words, its main half (its glyph and "Copy" in Body Strong, 12px in, 10px before the rule), a 1px rule 18 high, the 28px round chevron in `on-primary-wash` 4px (`xs`) from its end. Its width eases open over `land` (220ms) and shut over `drawer` (300ms), and the count's lane moves with it; under reduced motion it snaps. Under a pointer, the main half washes and the chevron's wash deepens. |
| `data-off` | Nothing to copy: the button fades to 0.45 as one, round or split, and nothing in it hovers. |
| `@container footer-row` under 16.5em | Compact: where the footer's row is too narrow for the count's first line and the split side by side, the split lets its words go and keeps its glyph, rule and chevron, so it stays on the row. Its name is the same. |
| `data-state` | Styles nothing: the markup changes the glyph alone, the copy icon (`idle`), a tick (`copied`), a warning (`failed`), on the same ink in every state. |
| `data-copy-form`, `data-copy-part`, `data-copy-glyph`, `data-copy-field`, `data-copy-submit` | The form fills the popover to its edges (it takes the popover's padding), in parts on hairlines: the title and the designer, each 14px in, each with its glyph (`data-copy-glyph`, for the eye: the T and the head and shoulders, 18px in `icon`) 10px before its field (`data-copy-field`), at the top, level with the label's line; then the copy across, 12px from the popover's edges, so its corners are concentric with the popover's. |
| `data-not-copied` | A Card (`divided`: in parts on hairlines), its × (`data-not-copied-close`, Button `tool`, 28px), last in the actions so last in the Tab order, drawn at the card's top right, level with the heading's line, as far from the card's end as from its top. |
| `data-not-copied-head`, `data-not-copied-badge`, `data-not-copied-why`, `data-not-copied-tag` | The head, on `error-wash`, 14px in and clear of the ×: the warning, an 18px glyph in `error`, 10px from the words; the heading in Title, `ink`, with the "Not copied" Tag at the end of its line (it follows the heading in the markup, so a screen reader reads it right after it, and it wraps under the heading where the line runs out); why under them in Small, `muted`, on a line of its own. |
| `data-not-copied-text` | "Copy it by hand" (Title, `ink`) over the Proposal's text in Field's `well`, 8px apart, in the head's words' lane. |
| `data-copy-actions` (`data-alone`) | Try again (`secondary`) and Select all (`primary`), side by side and as wide, 8px apart, 10px from the card's edges; alone, Try again across. |
| `data-copy-toast`, `data-toast-title` | A Bar (ui/bar/), hidden whole from a screen reader, rising 4px into place over `--duration-toast`: its lead the `ok` badge (`BarOk`), `Copied “title”` its title, the title in a `bdi`, and what to do with it as its detail. The footer's bar slot holds it, above the undo bar when one stands. |
| `data-copy-toast[data-leaving]` | Leaving, inert: out of the slot's flow at the room's top, so the room closes on it at once, it sinks 8px and fades over `close` (220ms) on `land`, as a leaving undo bar does, under an undo bar that stays. |

Under forced colours the button keeps one `ButtonText` edge, drawn inside it, so it stays 36px, round or split. Under reduced motion the split snaps, and the toast comes and goes in place.

## ARIA and keys

- The halves are buttons. The main half is named by its state's words ("Copy Proposal", "Copied", "Not copied"), the same name round and split; split, its words start that name ("Copy", WCAG 2.5.3). Tab reaches it round, which opens the split, and the next Tab reaches the chevron; Shift+Tab into the chevron opens it too. A press focuses the main half, which WebKit doesn't do for a tap, so on a touch screen, where nothing hovers, the first tap copies and opens the split, and the chevron is a tap away. That focus draws no ring; focus already on it, as the keyboard leaves it, is left as it is, ring and all. With focus within the button, a press inside it leaves focus there, so pressing the chevron doesn't take focus off the main half and fold the split before the click lands; from outside, a press focuses as the browser does. The chevron is named by hidden text, "Copy with details". It is the details' trigger: Popover's trigger part gives it `aria-haspopup="dialog"`, `aria-expanded` while the details stand open, and `aria-controls` naming them while they do; it names their dialog too. A copy out sets `aria-busy` on the split. With nothing to copy both halves stay in the Tab order, `aria-disabled`, their tooltip "Nothing to copy yet", and a press does nothing (the chevron is a disabled trigger, `focusableWhenDisabled`: it opens nothing).
- The details' glyphs are `aria-hidden` and drawn before each field: the field's label says what the section is, so nothing of them is read.
- The details' title is required; copied without one, its error is the form's own (Field's description), never the browser's bubble. Enter in a field submits. While a copy is out, Copy with these details is disabled and focusable, as Try again is: it keeps focus, and a press does nothing.
- A refused copy's card isn't a dialog or a live region: its heading is level 3, focusable (`tabindex="-1"`) for the view to move focus to as it comes, out of the Tab order; the "Not copied" tag is read right after it, then why. "Copy it by hand" is a level-4 heading over the Proposal's text, a read-only text box named "The Proposal"; Select all focuses and selects it. Try again is disabled while a copy is out, and focusable (Button's `focusableWhenDisabled`): `aria-disabled`, drawn at 45%, it keeps focus and a press does nothing. The × is a button named "Close", its tooltip the same, last in the Tab order. The view closes the card on Esc too (escape.ts), and hands focus back to Copy when it was in the Toolbar.
- The toast is `aria-hidden`: the view's announcer says each copy once (`CopyWords.copiedText`), and each refusal as an alert.
- The details are Popover's dialog, named by the chevron: the chevron opens and closes them, Escape and a press outside close them, and focus goes back to the chevron, or on to the card a refusal of its copy brings. The main half is outside them: a press on it closes the details, as any press outside does, and copies under the title typed there so far.

## Tests

`copy-flow.test.tsx`: each half and its callback (the chevron's through the Popover it is drawn in, and a plain button alone), one name round and split, each state's glyph, words, `aria-expanded` and `aria-controls`, off and busy, and the CSS that keeps the chevron in the Tab order at rest, eases the split's width and lets its words go where the row is narrow; the form's fields, their glyphs (from the icon set, hidden), edits, submit by button and Enter, and the missing title; the refused card with and without the text, its reading order (heading, tag, why), Select all, Try again and its close; the toast's words, its hiding and its leaving; and axe for each. The flow itself (copying, timers, focus, announcements) is the view's, in `copy.test.tsx`.
