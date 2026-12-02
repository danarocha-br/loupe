// Copy Proposal's drawn parts (ADR 0002, ADR 0003; Paper's "Copy flow v2 · A"): the copy
// button in the footer, round at rest and split while in play, its main half copying in one
// click and its chevron opening the details; the details' form, a title and a designer; a refused copy's body, why, the
// Proposal's text to copy by hand and another try; and the toast once a copy lands.
//
// They draw `panelView()`'s words (`CopyWords`) and build none. They make no copy: each calls
// back, and the view runs the copy, keeps its state (which half opened the popover, the
// timers that turn the button back and take the toast away, the form's text, whether the
// split stays open), places the popovers and hands focus back, and says each copy and
// refusal. See copy-flow.md.

import { type Ref, useRef } from "react";
import type { CopyWords } from "../view.js";
import { Button, CheckIcon, ChevronIcon, CopyIcon, Field, lookAttributes, ResetIcon, WarningIcon } from "@loupe/ui";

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
  /** The details, or a refusal from the chevron, stand open over the footer: the chevron's `aria-expanded`. */
  expanded: boolean;
  /**
   * The details or a refusal stand, from either half: it stays split, as it does while the
   * pointer is over it or focus is within it.
   */
  open: boolean;
  words: CopyWords;
  /** The split, which a press on stays the popover's own; each half, for focus to go back to. */
  ref?: Ref<HTMLDivElement>;
  mainRef?: Ref<HTMLButtonElement>;
  chevronRef?: Ref<HTMLButtonElement>;
  /** The main half: copy now, under the title given so far or the suggested one. */
  onCopy(): void;
  /** The chevron: open the details, or close what stands open. */
  onDetails(): void;
};

/**
 * At rest, the round 36px ink Button, its glyph alone; split while the pointer is over it,
 * focus is within it or `open`: the main half with its words, a rule, then the chevron. The
 * main half keeps one name in both drawings, its state's; the chevron stays in the Tab order
 * at rest, so Tab from the main half, which opens the split, reaches it next. A press focuses
 * the main half, as WebKit doesn't on a tap: on a touch screen, where nothing hovers, the
 * split that focus opens is how the chevron is reached. And with focus within it, a press
 * inside it leaves focus there: WebKit would take it off the main half as the chevron is
 * pressed, folding the split away under the finger before the click lands. From outside, a
 * press focuses as the browser does, so a mouse brings no focus ring.
 */
export function CopySplit({ state, busy, nothingToCopy, expanded, open, words, ref, mainRef, chevronRef, onCopy, onDetails }: CopySplitProps) {
  const off = nothingToCopy !== null;
  return (
    <div
      ref={ref}
      data-copy-split=""
      data-state={state}
      data-open={open ? "" : undefined}
      data-off={off ? "" : undefined}
      aria-busy={busy || undefined}
      onMouseDown={(event) => {
        const split = event.currentTarget;
        if (split.contains(focusedIn(split))) event.preventDefault();
      }}
    >
      <button
        ref={mainRef}
        type="button"
        {...lookAttributes({ look: "primary", size: "lg", round: true, iconOnly: true })}
        data-copy=""
        aria-label={words[state]}
        aria-disabled={off || undefined}
        title={nothingToCopy ?? words.mainTitle}
        onClick={(event) => {
          // A press brings focus here without a ring; focus already here (the keyboard's) is left as it is, ring and all.
          const main = event.currentTarget;
          if (focusedIn(main) !== main) main.focus({ focusVisible: false });
          if (!off) onCopy();
        }}
      >
        {ICONS[state]}
        <span data-copy-words="">{state === "idle" ? words.idleSeen : words[state]}</span>
      </button>
      <span data-copy-rule="" aria-hidden="true" />
      <button
        ref={chevronRef}
        type="button"
        data-copy-details=""
        aria-disabled={off || undefined}
        aria-expanded={expanded}
        aria-haspopup="dialog"
        title={nothingToCopy ?? words.detailsTitle}
        onClick={off ? undefined : onDetails}
      >
        <ChevronIcon size={12} direction="up" />
        <span className="sr-only">{words.details}</span>
      </button>
    </div>
  );
}

/** What has focus in the document or shadow root a node is drawn in. */
const focusedIn = (node: Node) => (node.getRootNode() as Document | ShadowRoot).activeElement;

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
      <Field ref={titleRef} label={words.title} name="title" required error={missing ? words.titleMissing : undefined} value={title} onValueChange={onTitle} />
      <Field label={words.designer} optional={words.optional} name="designer" placeholder={words.designerHint} value={designer} onValueChange={onDesigner} />
      <Button type="submit" look="primary" data-copy-submit="" aria-disabled={busy || undefined}>
        <CopyIcon size={16} />
        {words.copyWith}
      </Button>
    </form>
  );
}

export type NotCopiedProps = {
  /** Why, as the popover says it (`CopyWords.notCopiedText`). */
  said: string;
  /** The Proposal's text to copy by hand; empty when it wasn't built. */
  text: string;
  busy: boolean;
  words: CopyWords;
  /** Try again, which takes focus as the popover opens. */
  retryRef?: Ref<HTMLButtonElement>;
  onRetry(): void;
};

/** A refused copy: why, the Proposal's text to copy by hand when it was built, and another try. */
export function NotCopied({ said, text, busy, words, retryRef, onRetry }: NotCopiedProps) {
  const field = useRef<HTMLTextAreaElement>(null);
  const hasText = text !== "";
  // Said by the announcer as the refusal lands (the view's); here it is for the eye.
  return (
    <>
      <div data-not-copied="">
        <span data-not-copied-badge="" aria-hidden="true">
          <WarningIcon size={14} />
        </span>
        <div data-not-copied-why="">
          <h3>{words.notCopied}</h3>
          <p>{said}</p>
        </div>
      </div>
      {hasText && <Field ref={field} label={words.proposal} labelHidden look="well" multiline readOnly spellCheck={false} value={text} />}
      <div data-copy-actions="" data-alone={hasText ? undefined : ""}>
        {hasText && (
          <Button
            size="lg"
            onClick={() => {
              field.current?.focus();
              field.current?.select();
            }}
          >
            {words.selectAll}
          </Button>
        )}
        <Button ref={retryRef} look="secondary" aria-disabled={busy || undefined} onClick={onRetry}>
          <ResetIcon size={14} />
          {words.retry}
        </Button>
      </div>
    </>
  );
}

export type CopyToastProps = {
  /** The title the copy went under. */
  title: string;
  words: CopyWords;
};

/** Over the footer once a copy lands: what went, and what to do with it. For the eye: the announcer says it. */
export function CopyToast({ title, words }: CopyToastProps) {
  return (
    <div data-copy-toast="" aria-hidden="true">
      <span data-toast-badge="">
        <CheckIcon size={14} />
      </span>
      <span data-toast-what="">
        <span data-toast-line="">
          {words.copied}
          {words.quote.open}
          {/* `bdi`: the title is the app's words, whatever their direction. */}
          <bdi data-toast-title="">{title}</bdi>
          {words.quote.close}
        </span>
        <span data-toast-sub="">{words.pasteIt}</span>
      </span>
    </div>
  );
}
