// PanelFooter (ADR 0003, DESIGN.md "Layout", "Reset all", "Undo"): the panel's pinned footer
// card. One row: light or dark, ↺ (Reset all), the count of what the Proposal will list, then
// Copy Proposal in its slot; and the Reset all confirm over it while ↺'s question stands. Over
// the card, never in its place, its bar slot: after a reset, a Discard or a Keep, an undo bar,
// what was done and a round Undo; and above that, while one stands, the view's copied toast.
//
// It draws `panelView()`'s footer and words (`FooterWords`) and builds none. It writes
// nothing: ↺, the confirm's answer, Undo and the theme call back, and the view keeps the
// confirm and the offer, moves focus between ↺, the confirm and Undo through the refs, and
// says the count as it changes. One move is its own: while the confirm stands the footer is
// `data-asking`, and as the confirm closes the footer brings into view what took focus.
// Copy Proposal is the view's, drawn from the Copy flow's patterns. See footer.md.

import { type ReactNode, type Ref, type RefObject, useEffect, useRef, useState } from "react";
import type { FooterView, FooterWords } from "../view.js";
import { Bar, Button, CheckIcon, HalfCircleIcon, ResetIcon, Toggle } from "@loupe/ui";
import { ResetAllConfirm } from "./reset-all-confirm.js";

export type PanelFooterProps = {
  /** `panelView()`'s footer: the count, what Reset all discards, and its confirm while it stands. */
  footer: FooterView;
  words: FooterWords;
  /** What the last reset, Discard or Keep did, the undo bar's words beside its Undo; null while there is no offer. */
  undo: string | null;
  /**
   * The copied toast while it stands (the view's `CopyToast`): in the bar slot, over the undo
   * bar when there is one, never over it or the card.
   */
  toast?: ReactNode;
  theme: "light" | "dark";
  /** The footer card: Copy Proposal's popovers stand over it. */
  ref?: Ref<HTMLElement>;
  resetAllRef?: Ref<HTMLButtonElement>;
  undoRef?: Ref<HTMLButtonElement>;
  /** Where focus goes as the confirm closes; back to ↺ while it holds nothing. */
  confirmReturnFocus?: RefObject<HTMLElement | null>;
  /** ↺ pressed: the view stands the confirm. */
  onResetAll(): void;
  /** The confirm answered: Reset all (true), or Cancel or Escape (false). */
  onConfirm(reset: boolean): void;
  onUndo(): void;
  onTheme(): void;
  /** Copy Proposal, at the row's end. */
  copy: ReactNode;
};

export function PanelFooter({
  footer,
  words,
  undo,
  toast,
  theme,
  ref,
  resetAllRef,
  undoRef,
  confirmReturnFocus,
  onResetAll,
  onConfirm,
  onUndo,
  onTheme,
  copy,
}: PanelFooterProps) {
  // The confirm last drawn, kept for its closing render: the view takes it down with the answer.
  const [lastConfirm, setLastConfirm] = useState(footer.confirm);
  if (footer.confirm !== null && footer.confirm !== lastConfirm) setLastConfirm(footer.confirm);
  const confirm = footer.confirm ?? lastConfirm;
  // Closed, the footer is back in its place, which a low window may have scrolled away, and the confirm hands focus on
  // without scrolling: what took it, ↺, Undo or the view's heading, is brought into view.
  const asking = footer.confirm !== null;
  const wasAsking = useRef(false);
  const row = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const closed = wasAsking.current && !asking;
    wasAsking.current = asking;
    if (!closed) return;
    const root = row.current?.getRootNode() as ShadowRoot | Document | undefined;
    root?.activeElement?.scrollIntoView?.({ block: "nearest" });
  }, [asking]);
  return (
    <>
      {/*
       * The bar slot: pinned over the card, in the sheet's flow, so a bar takes room from the
       * middle rather than standing over it or the card: nothing focused is ever covered. Empty,
       * it takes none. The toast stacks above the undo bar; Undo comes before the row in Tab
       * order. Each bar is said by the view's announcer, as it comes: the slot has no live role.
       */}
      <div data-footer-slot="">
        {toast}
        {undo !== null && (
          <Bar
            data-footer-undo=""
            lead={<CheckIcon size={16} />}
            title={undo}
            action={
              <Button look="secondary" size="lg" round data-footer-undo-button="" ref={undoRef} onClick={onUndo}>
                {words.undo}
              </Button>
            }
          />
        )}
      </div>
      <footer ref={ref} data-footer="" data-asking={asking ? "" : undefined}>
        <div data-footer-row="" ref={row}>
          {/* Pressed in dark, unmarked: the whole panel says it. */}
          <Toggle
            look="tool"
            size="lg"
            iconOnly
            marksPressed={false}
            data-footer-theme=""
            pressed={theme === "dark"}
            onPressedChange={() => onTheme()}
            title={theme === "dark" ? words.theme.toLight : words.theme.toDark}
          >
            <HalfCircleIcon size={18} />
            <span className="sr-only">{words.theme.label}</span>
          </Toggle>
          {/* Gone while there is nothing to reset: an off glyph would say nothing. */}
          {footer.resetAll.length > 0 && (
            <Button
              look="tool"
              iconOnly
              data-footer-reset=""
              ref={resetAllRef}
              title={words.resetAllTitle}
              aria-haspopup="dialog"
              aria-expanded={asking}
              onClick={onResetAll}
            >
              <ResetIcon size={18} />
              <span className="sr-only">{words.resetAll}</span>
            </Button>
          )}
          {/*
           * The words seen are the words heard, `countText`; the view says them as they change.
           * Each part has its own element, a space apart, so the look can colour what is held
           * open and choose where the count may wrap.
           */}
          <span data-footer-count="">
            <span data-footer-changes="">{footer.count.changes}</span>
            {footer.count.heldOpen !== null && (
              <>
                {" "}
                <span data-footer-held-open="">
                  <span data-footer-separator="">{words.countSeparator}</span>{" "}
                  <span data-footer-held-open-words="">{footer.count.heldOpen}</span>
                </span>
              </>
            )}
          </span>
          {copy}
        </div>
        {/* In the footer, so it stands over it: the rest of the footer and the page behind it go inert. */}
        {confirm !== null && (
          <ResetAllConfirm confirm={confirm} words={words} open={asking} onAnswer={onConfirm} returnFocus={confirmReturnFocus} />
        )}
      </footer>
    </>
  );
}
