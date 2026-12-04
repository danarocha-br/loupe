// Copy Proposal in the footer (ADR 0002; Paper's "Copy flow v2 · A", 2026-11-22): a round
// button that opens into a split while the pointer is over it, focus is within it, or the
// details or the refused card stand. Its main half copies in one click, under the title given
// so far or the suggested one; its chevron opens a small popover over the footer for a title
// and a designer, and focus goes back to the chevron as it closes, or on to the card a refusal
// of the details' copy brings. Copied, the button shows a tick and a toast says what went, in
// the footer's bar slot, over the undo bar when one stands.
// Refused, it shows a warning, and a card at the top of the middle, before the notices, says
// why, holds the Proposal's text to copy by hand, and tries again: focus moves to its heading,
// and it stands until a copy lands or its × or Esc closes it, when focus goes back to Copy.
// Nothing here is modal: the page and the panel stay usable while the popover or the card stands.
//
// What it draws is the Copy flow's patterns' (patterns/copy-flow/), in panel-view's words
// (`COPY_WORDS`). This keeps the state machine: running a copy, where focus goes, the timers,
// the form's text and what is announced. The panel holds it (`useCopyFlow`), since its two
// places, the footer and the middle, are drawn apart.

import { type RefObject, useEffect, useRef, useState } from "react";
import { useEscape } from "./escape.js";
import { activeIn } from "./focus-return.js";
import { type CopyDetails, CopyFailed, copyForm, copyProposal, formDetails, suggestTitle } from "./copy.js";
import { COPY_WORDS } from "./panel-view/index.js";
import { CopySplit, CopyToast, DetailsForm, NotCopied } from "@loupe/patterns";
import { focusField, Popover, PopoverPanel, useAnnounce } from "@loupe/ui";
import { DURATION } from "@loupe/ui/tokens";

/** How long the button shows its tick and says Copied, and the toast stays. */
const COPIED_MS = 2500;
const TOAST_MS = 4000;

type From = "copy" | "details";
type Failure = { reason: string; text: string; from: From };
/** The last copy that landed; `at` tells two copies of the same title apart, so each restarts the timers. */
export type Landed = { title: string; at: number };

/** Copy Proposal's state, held by the panel for the footer's button and the middle's card. */
export type CopyFlowState = ReturnType<typeof useCopyFlow>;

/** Runs Copy Proposal: its copies, the details, a refusal's card, the timers, focus and what is said. */
export function useCopyFlow() {
  const [details, setDetails] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [copied, setCopied] = useState<Landed | null>(null);
  const [toast, setToast] = useState<Landed | null>(null);
  const [busy, setBusy] = useState(false);
  // State lags a second click in the same frame; the ref doesn't.
  const running = useRef(false);
  // Whether the details closed on a refusal of their copy, read after the render that closed
  // them: focus then moves on to the card, not back to the chevron.
  const closedOnRefusal = useRef(false);
  const split = useRef<HTMLDivElement>(null);
  const chevron = useRef<HTMLButtonElement>(null);
  const main = useRef<HTMLButtonElement>(null);
  const titleField = useRef<HTMLInputElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const cardHeading = useRef<HTMLHeadingElement>(null);
  const announce = useAnnounce();
  // Where the details hand focus as they close: the chevron, or the card a refusal from them brought.
  // A getter, not a plain ref: UI SDK reads it as the details close, in the commit that mounts the
  // card and before any effect of the panel's could write the card's heading into a ref. Read then,
  // the getter finds the heading set already: the card comes before the footer in the panel, so its
  // refs are set first.
  const [detailsReturn] = useState<{ readonly current: HTMLElement | null }>(() => ({
    get current() {
      return closedOnRefusal.current ? cardHeading.current : chevron.current;
    },
  }));

  useEffect(() => {
    if (copied === null) return;
    const timer = setTimeout(() => setCopied(null), COPIED_MS);
    return () => clearTimeout(timer);
  }, [copied]);
  useEffect(() => {
    if (toast === null) return;
    const timer = setTimeout(() => setToast(null), TOAST_MS);
    return () => clearTimeout(timer);
  }, [toast]);

  /**
   * Takes the card away, and focus back to Copy: always from its ×, which WebKit doesn't focus
   * as it is pressed; from Esc, only when focus was in the Toolbar, since an Esc pressed in the
   * app's page may have been meant for the app, and focus stays there.
   */
  const closeCard = (from: "button" | "escape") => {
    const copyButton = main.current;
    setFailure(null);
    if (copyButton && (from === "button" || activeIn(copyButton) !== null)) copyButton.focus();
  };
  /** The chevron: opens the details, or closes them and keeps focus on it. */
  const toggleDetails = () => {
    if (!details) {
      closedOnRefusal.current = false;
      return setDetails(true);
    }
    setDetails(false);
    chevron.current?.focus();
  };
  // The popover takes Escape itself (ui/popover) and hands focus back; the card's Esc is this
  // one's. Claimed while either stands (escape.ts), so the selection beneath keeps the key.
  useEscape("copy", details || failure !== null, () => {
    if (!details) closeCard("escape");
  });

  const run = (from: From, copyDetails: CopyDetails) => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    copyProposal(copyDetails).then(
      ({ title }) => {
        running.current = false;
        setBusy(false);
        // Focus in the card, on Try again, goes back to Copy as the card goes; closing the
        // details with focus inside hands it back to the chevron.
        const box = card.current;
        if (box?.contains(activeIn(box))) main.current?.focus();
        setFailure(null);
        setDetails(false);
        const landed = { title, at: Date.now() };
        setCopied(landed);
        setToast(landed);
        // Once per copy, the same title twice included: the toast itself is for the eye.
        announce(COPY_WORDS.copiedText(title));
      },
      (error: unknown) => {
        running.current = false;
        setBusy(false);
        console.warn("[loupe] Copy Proposal failed:", error);
        closedOnRefusal.current = true;
        setDetails(false);
        setCopied(null);
        setToast(null);
        const failed = {
          reason: error instanceof Error ? error.message : String(error),
          text: error instanceof CopyFailed ? error.proposal : "",
          from,
        };
        setFailure(failed);
        // Focus moves to the card's heading, which says nothing of why: the reason is said now.
        announce(notCopiedText(failed), { politeness: "assertive" });
      },
    );
  };

  /** The details closed by the popover itself: Escape or a press outside. It hands focus back. */
  const closeDetails = () => setDetails(false);

  return { details, toggleDetails, closeDetails, failure, copied, toast, busy, split, chevron, main, titleField, card, cardHeading, detailsReturn, run, closeCard };
}

/**
 * The footer's part: the button and the details' popover. `nothingToCopy`, the
 * tooltip that says so while there is nothing to copy, else null; `over`, what the popover
 * stands over: the footer, or its bar slot while an undo bar stands there. Read as the details
 * open, and again whenever it changes while they stand.
 */
export function CopyFlow({ flow, nothingToCopy, over }: { flow: CopyFlowState; nothingToCopy: string | null; over: RefObject<HTMLElement | null> }) {
  const { details, toggleDetails, closeDetails, failure, copied, busy, split, chevron, main, titleField, detailsReturn, run } = flow;
  // The warning stands while the refusal does, whichever half it came from.
  const state = failure !== null ? "failed" : copied !== null ? "copied" : "idle";
  return (
    <>
      <CopySplit
        ref={split}
        mainRef={main}
        chevronRef={chevron}
        state={state}
        busy={busy}
        nothingToCopy={nothingToCopy}
        expanded={details}
        open={details || failure !== null}
        words={COPY_WORDS}
        onCopy={() => run("copy", formDetails())}
        onDetails={toggleDetails}
      />
      {/* A press on the split is its own: the chevron toggles, the main half copies again. */}
      <Popover open={details} onOpenChange={(open) => !open && closeDetails()} inside={split}>
        <PopoverPanel label={COPY_WORDS.details} anchor={over} returnFocus={detailsReturn} initialFocus={titleField}>
          <Details titleField={titleField} busy={busy} onCopy={(copyDetails) => run("details", copyDetails)} />
        </PopoverPanel>
      </Popover>
    </>
  );
}

/**
 * The footer's bar slot's part: the toast, for 4 seconds after a copy lands, while neither a
 * refusal nor the details stand. The announcer has said the copy already. As it goes it is kept
 * while it fades, `leaving`, then taken out: at once under reduced motion, and when another
 * copy's toast replaces it.
 */
export function CopyLanded({ flow }: { flow: CopyFlowState }) {
  const toast = copyLanded(flow);
  const [last, setLast] = useState(toast);
  // The toast still drawn as it fades, once the view has taken it away.
  const [leaving, setLeaving] = useState<Landed | null>(null);
  if (toast !== last) {
    setLast(toast);
    setLeaving(toast === null && last !== null && moves() ? last : null);
  }
  useEffect(() => {
    if (leaving === null) return;
    const timer = setTimeout(() => setLeaving(null), LEAVE_MS);
    return () => clearTimeout(timer);
  }, [leaving]);
  const shown = toast ?? leaving;
  return shown && <CopyToast title={shown.title} leaving={toast === null} words={COPY_WORDS} />;
}

/** Whether the page plays the toast's exit: not under reduced motion, nor where nothing plays (a test's DOM). */
const moves = () => typeof matchMedia === "function" && !matchMedia("(prefers-reduced-motion: reduce)").matches;

/** As long as a leaving toast fades (copy-flow.css), and a frame more. */
const LEAVE_MS = DURATION.close + 80;

/** The copy the toast shows, while it shows one. */
export const copyLanded = ({ toast, failure, details }: CopyFlowState): Landed | null => (failure === null && !details ? toast : null);

/**
 * The middle's part: a refused copy's card, while it stands. Focus moves to its heading as it
 * comes (from the details, they hand it there as they close); a refusal again leaves focus
 * where it is, and says why.
 */
export function CopyRefused({ flow }: { flow: CopyFlowState }) {
  const { failure, busy, card, cardHeading, run, closeCard } = flow;
  const standing = failure !== null;
  useEffect(() => {
    if (standing) cardHeading.current?.focus();
  }, [standing, cardHeading]);
  if (failure === null) return null;
  return (
    <NotCopied
      ref={card}
      headingRef={cardHeading}
      said={notCopiedText(failure)}
      text={failure.text}
      busy={busy}
      words={COPY_WORDS}
      onRetry={() => run(failure.from, formDetails())}
      onClose={() => closeCard("button")}
    />
  );
}

/** Why a copy was refused, as the card says it: with "Your Proposal is below." when it holds the text. */
const notCopiedText = (failure: Failure) => COPY_WORDS.notCopiedText(failure.reason, failure.text !== "");

/** The chevron's popover's state: a title, prefilled from the suggestion until edited, and an optional designer. */
function Details({ titleField, busy, onCopy }: { titleField: RefObject<HTMLInputElement | null>; busy: boolean; onCopy(details: CopyDetails): void }) {
  const announce = useAnnounce();
  const form = copyForm();
  const [title, setTitle] = useState(form.title ?? "");
  const [designer, setDesigner] = useState(form.designer);
  const [missing, setMissing] = useState(false);
  // Each refused submit from outside the field asks for focus once the error is rendered
  // and describes the field, so focus landing there reads it (Devin's review of #78).
  const [titleFocusRequests, setTitleFocusRequests] = useState(0);
  useEffect(() => {
    if (titleFocusRequests > 0) focusField(titleField.current);
  }, [titleFocusRequests, titleField]);
  useEffect(() => {
    let live = true;
    // Prefilled from the first change until the designer writes their own.
    if (copyForm().title === null) {
      suggestTitle().then(
        (suggested) => live && copyForm().title === null && setTitle(suggested),
        () => {},
      );
    }
    return () => {
      live = false;
    };
  }, []);
  return (
    <DetailsForm
      title={title}
      designer={designer}
      missing={missing}
      busy={busy}
      words={COPY_WORDS}
      titleRef={titleField}
      onTitle={(next) => {
        setTitle(next);
        if (next.trim() !== "") setMissing(false);
        copyForm().title = next;
      }}
      onDesigner={(next) => {
        setDesigner(next);
        copyForm().designer = next;
      }}
      onSubmit={() => {
        if (title.trim() === "") {
          setMissing(true);
          // Focus moving to the field reads its error with it, once the error is there (the
          // effect above). Already there (Enter in the field), nothing moves, so the error
          // is said: once either way (field.md).
          const field = titleField.current;
          if (field && activeIn(field) === field) announce(COPY_WORDS.titleMissing, { politeness: "assertive" });
          else setTitleFocusRequests((asked) => asked + 1);
          return;
        }
        onCopy({ title, designer });
      }}
    />
  );
}
