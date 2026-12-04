// PanelFooter (ADR 0003, DESIGN.md "Layout", "Reset all", "Undo"): the panel's pinned footer
// card. One row: light or dark, ↺ (Reset all), the count of what the Proposal will list, then
// Copy Proposal in its slot; and the Reset all confirm over it while ↺'s question stands. Over
// the card, never in its place, its bar slot: after a reset, a Discard or a Keep, an undo bar,
// what was done and a round Undo; and above that, while one stands, the view's copied toast.
//
// It draws `panelView()`'s footer and words (`FooterWords`) and builds none. It writes
// nothing: ↺, the confirm's answer, Undo and the theme call back, and the view keeps the
// confirm and the offer, moves focus between ↺, the confirm and Undo through the refs, and
// says the count as it changes. Two moves are its own: while the confirm stands the footer is
// `data-asking`, and as the confirm closes the footer brings into view what took focus; and
// its bar slot's room eases open and shut as bars come and go, an undo bar fading out as it
// leaves. Copy Proposal is the view's, drawn from the Copy flow's patterns. See footer.md.

import { type ReactNode, type Ref, type RefObject, useEffect, useImperativeHandle, useRef, useState } from "react";
import type { FooterView, FooterWords } from "../view.js";
import { Bar, Button, CheckIcon, HalfCircleIcon, ResetIcon, Toggle } from "@loupe/ui";
import { DURATION } from "@loupe/ui/tokens";
import { ResetAllConfirm } from "./reset-all-confirm.js";

/** Whether the page plays the slot's moves: not under reduced motion, where they snap, nor where nothing plays (a test's DOM). */
const moves = () => typeof matchMedia === "function" && !matchMedia("(prefers-reduced-motion: reduce)").matches;

/** In case a `transitionend` never comes (a hidden tab, transitions turned off). */
const ROOM_MS = DURATION.open + 80;
const LEAVE_MS = DURATION.close + 80;

const heightOf = (element: HTMLElement) => element.getBoundingClientRect().height;
/** A leaving bar (an undo bar, or the view's toast) taken out of the slot once it has faded, and nothing else changed. */
const leavingBarGone = (record: MutationRecord) =>
  record.type === "childList" &&
  record.addedNodes.length === 0 &&
  [...record.removedNodes].every((node) => node instanceof Element && node.hasAttribute("data-leaving"));

/**
 * The bar slot's room eases to what its bars take as they come and go, rather than snapping: on
 * any change of what it holds, its height is set where it stood, then to its new one, which the
 * CSS transitions while `data-moving` stands (`open` or `close`), and let go to auto on the
 * height's `transitionend`. A change mid-move turns it round from where it is. It watches the
 * slot's own DOM, so a toast the view brings or takes moves it too, and keeps the height it
 * stands at between moves as a window or a text size changes it. Snaps under reduced motion.
 */
function useSlotRoom(slot: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const element = slot.current;
    if (!element || typeof MutationObserver !== "function") return;
    let last = heightOf(element);
    // Ends the move under way, its height let go to auto. Null while nothing moves.
    let end: (() => void) | null = null;
    const move = () => {
      // Mid-move, where it stands now; else as it last stood, before this change.
      const from = end ? heightOf(element) : last;
      end?.();
      const to = heightOf(element);
      last = to;
      if (!moves() || Math.abs(to - from) < 1) return;
      // Moving first: an emptied slot stays drawn while its room closes, so it has a first height.
      element.setAttribute("data-moving", to > from ? "open" : "close");
      element.style.height = `${from}px`;
      // Read once at the first height, so the move starts from it.
      heightOf(element);
      element.style.height = `${to}px`;
      const onEnd = (event: TransitionEvent) => {
        if (event.target === element && event.propertyName === "height") end?.();
      };
      const timer = setTimeout(() => end?.(), ROOM_MS);
      element.addEventListener("transitionend", onEnd);
      end = () => {
        end = null;
        clearTimeout(timer);
        element.removeEventListener("transitionend", onEnd);
        element.style.removeProperty("height");
        element.removeAttribute("data-moving");
      };
    };
    // A leaving bar is out of the room's flow, so its going changes nothing: the move it closed goes on.
    const changes = new MutationObserver((records) => !records.every(leavingBarGone) && move());
    changes.observe(element, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ["data-leaving"] });
    // Between moves, a narrower window or a larger text size gives it another height to start from.
    const sizes = typeof ResizeObserver === "function" ? new ResizeObserver(() => !end && (last = heightOf(element))) : null;
    sizes?.observe(element);
    return () => {
      changes.disconnect();
      sizes?.disconnect();
      end?.();
    };
  }, [slot]);
}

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
  /** The bar slot over the card: Copy Proposal's details stand over it while an undo bar stands there. */
  slotRef?: Ref<HTMLDivElement>;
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
  slotRef,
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
  // The undo offer last drawn, kept while its bar leaves: drawn where it stood, inert and hidden, as it fades. At once
  // under reduced motion, and when another offer replaces it.
  const [lastUndo, setLastUndo] = useState(undo);
  // The offer an undo bar still draws as it leaves, once the view has taken it away.
  const [leavingOffer, setLeavingOffer] = useState<string | null>(null);
  if (undo !== lastUndo) {
    setLastUndo(undo);
    setLeavingOffer(undo === null && lastUndo !== null && moves() ? lastUndo : null);
  }
  const offer = undo ?? leavingOffer;
  const leaving = undo === null;
  const slot = useRef<HTMLDivElement>(null);
  useImperativeHandle(slotRef, () => slot.current as HTMLDivElement, []);
  useSlotRoom(slot);
  useEffect(() => {
    const bar = leavingOffer === null ? null : slot.current?.querySelector<HTMLElement>("[data-footer-undo][data-leaving]");
    if (!bar) return;
    const gone = () => setLeavingOffer(null);
    const onEnd = (event: TransitionEvent) => {
      if (event.target === bar && event.propertyName === "opacity") gone();
    };
    const timer = setTimeout(gone, LEAVE_MS);
    bar.addEventListener("transitionend", onEnd);
    return () => {
      clearTimeout(timer);
      bar.removeEventListener("transitionend", onEnd);
    };
  }, [leavingOffer]);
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
       * A leaving undo bar is inert and hidden: nothing reaches it, or reads it, as it fades.
       */}
      <div data-footer-slot="" ref={slot}>
        {toast}
        {offer !== null && (
          <Bar
            data-footer-undo=""
            data-leaving={leaving ? "" : undefined}
            inert={leaving || undefined}
            aria-hidden={leaving || undefined}
            lead={<CheckIcon size={16} />}
            title={offer}
            action={
              <Button
                look="secondary"
                size="lg"
                round
                data-footer-undo-button=""
                ref={leaving ? undefined : undoRef}
                onClick={onUndo}
              >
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
            size="md"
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
