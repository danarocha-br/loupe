// PanelFooter (ADR 0003, DESIGN.md "Layout", "Undo"): the panel's pinned footer card. One row:
// light or dark, ↺ (Reset all), the count of what the Proposal will list, then Copy Proposal
// in its slot; and, after a reset, what it dropped and Undo.
//
// It draws `panelView()`'s footer and words (`FooterWords`) and builds none. It writes
// nothing: Reset all, Undo and the theme call back, and the view keeps the offer, moves
// focus between Reset all and Undo through the refs, and says the count as it changes.
// Copy Proposal is the view's, drawn from the Copy flow's patterns. See footer.md.

import type { ReactNode, Ref } from "react";
import type { FooterView, FooterWords } from "../view.js";
import { Button, HalfCircleIcon, ResetIcon, Toggle } from "@loupe/ui";

export type PanelFooterProps = {
  /** `panelView()`'s footer: the count, and what Reset all discards. */
  footer: FooterView;
  words: FooterWords;
  /** What the last reset dropped, said beside its Undo; null while there is no offer. */
  undo: string | null;
  theme: "light" | "dark";
  /** The footer card: Copy Proposal's popovers stand over it. */
  ref?: Ref<HTMLElement>;
  resetAllRef?: Ref<HTMLButtonElement>;
  undoRef?: Ref<HTMLButtonElement>;
  onResetAll(): void;
  onUndo(): void;
  onTheme(): void;
  /** Copy Proposal, at the row's end. */
  copy: ReactNode;
};

export function PanelFooter({ footer, words, undo, theme, ref, resetAllRef, undoRef, onResetAll, onUndo, onTheme, copy }: PanelFooterProps) {
  return (
    <footer ref={ref} data-footer="">
      <span data-footer-undo="">
        {undo !== null && (
          <>
            <span data-footer-undo-what="">{undo}</span>
            <button type="button" data-footer-undo-button="" ref={undoRef} onClick={onUndo}>
              {words.undo}
            </button>
          </>
        )}
      </span>
      <div data-footer-row="">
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
          <Button look="tool" iconOnly data-footer-reset="" ref={resetAllRef} title={words.resetAllTitle} onClick={onResetAll}>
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
    </footer>
  );
}
