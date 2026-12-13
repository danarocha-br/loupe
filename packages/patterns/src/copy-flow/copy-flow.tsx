// Copy Proposal's drawn parts (ADR 0002, ADR 0003; Paper's "Copy flow v2 · A"): the copy
// button in the footer, closed at rest and split while in play, its main half copying in one
// click and its chevron opening the details; the details' form, a title and a designer; a refused copy's card, why, the
// Proposal's text to copy by hand, another try and a close; and the toast once a copy lands,
// on Bar, which the footer's bar slot holds.
//
// They draw `panelView()`'s words (`CopyWords`) and build none. They make no copy: each calls
// back, and the view runs the copy, keeps its state (the timers that turn the button back
// and take the toast away, the form's text, whether the split stays open, whether the
// refused card stands), places the popover and the card and moves focus, and says each copy
// and refusal. See copy-flow.md.

import { type Ref, useRef } from "react";
import type { CopyWords } from "../view.js";
import { Bar, BarOk, Button, Card, CheckIcon, ChevronIcon, CloseIcon, CopyIcon, Field, variantAttributes, PersonIcon, PopoverTrigger, ResetIcon, Tag, Tooltip, TypeIcon, WarningIcon } from "@loupe/ui";

/** The copy button's state: ready, a copy landed (a tick, for a moment), or a copy refused (a warning, while the refusal stands). */
export type CopyState = "idle" | "copied" | "failed";

/** The main half's glyph in each state, on the same ink; its words are `panelView()`'s. */
const ICONS = {
  idle: <CopyIcon size={16} />,
  copied: <CheckIcon size={16} />,
  failed: <WarningIcon size={16} />,
} as const;

export type CopySplitProps = {
  state: CopyState;
  /** A copy is out: said on the split, while the halves stay pressable. */
  busy: boolean;
  /**
   * Nothing to copy: both halves stay focusable but `aria-disabled`, and say this in their
   * tooltip, "Nothing to copy yet"; null while there is something to copy.
   */
  nothingToCopy: string | null;
  /**
   * The details or a refusal stand, from either half: it stays split, as it does while the
   * pointer is over it or focus is within it.
   */
  open: boolean;
  words: CopyWords;
  /** Each half, for focus to go back to. */
  mainRef?: Ref<HTMLButtonElement>;
  chevronRef?: Ref<HTMLButtonElement>;
  /** The main half: copy now, under the title given so far or the suggested one. */
  onCopy(): void;
};

/**
 * At rest, the 36px ink Button, square, its glyph alone; split while the pointer is over it,
 * focus is within it or `open`: the main half with its words, a rule, then the chevron. The
 * main half keeps one name in both drawings, its state's; the chevron stays in the Tab order
 * at rest, so Tab from the main half, which opens the split, reaches it next. A press focuses
 * the main half, as WebKit doesn't on a tap: on a touch screen, where nothing hovers, the
 * split that focus opens is how the chevron is reached. And with focus within it, a press
 * inside it leaves focus there: WebKit would take it off the main half as the chevron is
 * pressed, folding the split away under the finger before the click lands. From outside, a
 * press focuses as the browser does, so a mouse brings no focus ring.
 *
 * The chevron is the details' PopoverTrigger: drawn inside the view's Popover, whose panel is
 * the details, it opens and closes them and says so (`aria-expanded`, `aria-controls`); drawn
 * alone, it opens nothing.
 */
export function CopySplit({ state, busy, nothingToCopy, open, words, mainRef, chevronRef, onCopy }: CopySplitProps) {
  const off = nothingToCopy !== null;
  return (
    <div
      data-copy-split=""
      data-state={state}
      data-open={open ? "" : undefined}
      data-off={off ? "" : undefined}
      aria-busy={busy || undefined}
      onMouseDown={(event) => {
        const split = event.currentTarget;
        if (split.contains(activeIn(split))) event.preventDefault();
      }}
    >
      {/* Its words on hover and focus: in the compact row (a 320px window at a 20px text size) its own words go, and why it's off is said nowhere else. */}
      <Tooltip words={nothingToCopy ?? words.mainTitle}>
        <button
          ref={mainRef}
          type="button"
          {...variantAttributes({ variant: "primary", size: "lg", iconOnly: true })}
          data-copy=""
          aria-label={words[state]}
          aria-disabled={off || undefined}
          onClick={(event) => {
            // A press brings focus here without a ring; focus already here (the keyboard's) is left as it is, ring and all.
            const main = event.currentTarget;
            if (activeIn(main) !== main) main.focus({ focusVisible: false });
            if (!off) onCopy();
          }}
        >
          {ICONS[state]}
          <span data-copy-words="">{state === "idle" ? words.idleSeen : words[state]}</span>
        </button>
      </Tooltip>
      <span data-copy-rule="" aria-hidden="true" />
      <Tooltip words={nothingToCopy ?? words.detailsTitle}>
        <PopoverTrigger ref={chevronRef} data-copy-details="" disabled={off} focusableWhenDisabled>
          <ChevronIcon size={12} direction="up" />
          <span className="sr-only">{words.details}</span>
        </PopoverTrigger>
      </Tooltip>
    </div>
  );
}

/** What has focus in the document or shadow root a node is drawn in. */
const activeIn = (node: Node) => (node.getRootNode() as Document | ShadowRoot).activeElement;

export type DetailsFormProps = {
  title: string;
  designer: string;
  /** Copied with no title: the field says so. */
  missing: boolean;
  busy: boolean;
  words: CopyWords;
  /** The title field, which takes focus as the popover opens and when a copy is refused for want of a title. */
  titleRef?: Ref<HTMLInputElement>;
  onTitle(title: string): void;
  onDesigner(designer: string): void;
  /** Copy with these details: the view checks the title. */
  onSubmit(): void;
};

/** The chevron's popover: a title and an optional designer, and the copy that takes them. */
export function DetailsForm({ title, designer, missing, busy, words, titleRef, onTitle, onDesigner, onSubmit }: DetailsFormProps) {
  return (
    // The title's error is the form's own, in the page: the browser's bubble would sit outside Loupe.
    <form
      data-copy-form=""
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      {/* Each section's glyph is for the eye (Paper 7a): the field's label says what it is. */}
      <div data-copy-part="">
        <span data-copy-glyph="" aria-hidden="true">
          <TypeIcon size={18} />
        </span>
        <div data-copy-field="">
          <Field ref={titleRef} label={words.title} name="title" required error={missing ? words.titleMissing : undefined} value={title} onValueChange={onTitle} />
        </div>
      </div>
      <div data-copy-part="">
        <span data-copy-glyph="" aria-hidden="true">
          <PersonIcon size={18} />
        </span>
        <div data-copy-field="">
          <Field label={words.designer} optional={words.optional} name="designer" placeholder={words.designerHint} value={designer} onValueChange={onDesigner} />
        </div>
      </div>
      <Button type="submit" variant="primary" data-copy-submit="" disabled={busy} focusableWhenDisabled>
        <CopyIcon size={16} />
        {words.copyWith}
      </Button>
    </form>
  );
}

export type NotCopiedProps = {
  /** Why, as the card says it (`CopyWords.notCopiedText`). */
  said: string;
  /** The Proposal's text to copy by hand; empty when it wasn't built. */
  text: string;
  busy: boolean;
  words: CopyWords;
  /** The card, for the view to tell whether focus is in it. */
  ref?: Ref<HTMLDivElement>;
  /** Its heading, which takes focus as the card comes: focusable, out of the Tab order. */
  headingRef?: Ref<HTMLHeadingElement>;
  onRetry(): void;
  /** The ×: the view takes the card away and hands focus back to Copy. */
  onClose(): void;
};

/**
 * A refused copy, as a card at the top of the middle: its heading, its "Not copied" tag, why;
 * then, when the Proposal was built, its text to copy by hand; Try again, and Select all
 * with the text; and a × that closes it. Its words and when it stands are the view's.
 */
export function NotCopied({ said, text, busy, words, ref, headingRef, onRetry, onClose }: NotCopiedProps) {
  const field = useRef<HTMLTextAreaElement>(null);
  const hasText = text !== "";
  // Said by the announcer as the refusal lands (the view's); here it is for the eye. The tag
  // follows the heading in the markup, as it does on the line: it is read right after it.
  return (
    <Card ref={ref} variant="divided" data-not-copied="">
      <div data-not-copied-head="">
        <span data-not-copied-badge="" aria-hidden="true">
          <WarningIcon size={18} />
        </span>
        <div data-not-copied-why="">
          <h3 ref={headingRef} tabIndex={-1}>
            {words.notCopied}
          </h3>
          <Tag data-not-copied-tag="">{words.notCopiedTag}</Tag>
          <p>{said}</p>
        </div>
      </div>
      {hasText && (
        <div data-not-copied-text="">
          <h4>{words.byHand}</h4>
          <Field ref={field} label={words.proposal} labelHidden variant="well" multiline readOnly spellCheck={false} value={text} />
        </div>
      )}
      <div data-copy-actions="" data-alone={hasText ? undefined : ""}>
        <Button variant="secondary" disabled={busy} focusableWhenDisabled onClick={onRetry}>
          <ResetIcon size={14} />
          {words.retry}
        </Button>
        {hasText && (
          <Button
            variant="primary"
            onClick={() => {
              field.current?.focus();
              field.current?.select();
            }}
          >
            {words.selectAll}
          </Button>
        )}
        {/* Last in the Tab order; drawn at the card's top right (copy-flow.css). */}
        {/* Its words are its name: the glyph alone is seen. */}
        <Tooltip words={words.closeCard} names>
          <Button variant="tool" iconOnly data-not-copied-close="" onClick={onClose}>
            <CloseIcon size={14} />
          </Button>
        </Tooltip>
      </div>
    </Card>
  );
}

export type CopyToastProps = {
  /** The title the copy went under. */
  title: string;
  /** Its time is up, or the details or a refusal took its place: it fades where it stood, out of reach. */
  leaving?: boolean;
  words: CopyWords;
};

/**
 * Once a copy lands, on Bar in the footer's bar slot: the `ok` badge, what went, and what to do
 * with it. For the eye: hidden from a screen reader, as the announcer says it. `leaving`, it
 * fades out where it stood, inert, for as long as the view keeps it.
 */
export function CopyToast({ title, leaving = false, words }: CopyToastProps) {
  return (
    <Bar
      data-copy-toast=""
      data-leaving={leaving ? "" : undefined}
      inert={leaving || undefined}
      aria-hidden
      lead={<BarOk />}
      title={
        <>
          {words.copied}
          {words.quote.open}
          {/* `bdi`: the title is the app's words, whatever their direction. */}
          <bdi data-toast-title="">{title}</bdi>
          {words.quote.close}
        </>
      }
      detail={words.pasteIt}
    />
  );
}
