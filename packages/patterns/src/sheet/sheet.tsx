// Sheet (ADR 0003, DESIGN.md "Layout", "Collapsed"): the panel's sheet, 8px in
// from the window's top, right and bottom. Docked, it runs the window's height in the
// column the page makes room for (dock.ts); floating, it stands over the page and hugs its
// content, up to the window's height less its margins. The header at its top and the
// footer at its foot stay; the middle between them scrolls, its cards keeping their height.
// Only in a window too low to leave the middle its least height does the whole sheet scroll.
//
// It draws what the view says through attributes and builds no word: the view says whether it
// came back with the page's load, and is simply there with no slide in, decides the mode,
// measures the column, holds Alt for a peek, and slides the drawer out on Hide and waits for
// it (index.tsx); the CSS times the drawer from `data-closing`. Its name is `panelView()`'s
// (`SheetWords`). See sheet.md.
//
// The one move it makes itself is its height's, when Float panel switches its mode while it is
// open: only its bottom edge moves, from where it stands to the new mode's height, and then it
// lets go to auto, so its content sizes it again. Measured, not `interpolate-size`, so every
// browser moves the same.

import { DURATION } from "@loupe/ui/tokens";
import { type ReactNode, type Ref, type RefObject, useEffect, useLayoutEffect, useRef } from "react";
import type { SheetMode, SheetWords } from "../view.js";

/** In case a height's `transitionend` never comes (a hidden tab, a theme switch cancelling transitions). */
const SWITCH_MS = DURATION.open + 80;

/** Whether the page plays the switch: not under reduced motion, where the height changes at once, nor where nothing plays (a test's DOM). */
const moves = () => typeof matchMedia === "function" && !matchMedia("(prefers-reduced-motion: reduce)").matches;

const heightOf = (sheet: HTMLElement) => sheet.getBoundingClientRect().height;

/** The sheet's height as `mode` lays it out, read with its mode put back for the read: before the frame is painted, nothing shows it. */
function heightAs(sheet: HTMLElement, mode: SheetMode): number {
  const now = sheet.getAttribute("data-mode");
  sheet.setAttribute("data-mode", mode);
  const height = heightOf(sheet);
  if (now === null) sheet.removeAttribute("data-mode");
  else sheet.setAttribute("data-mode", now);
  return height;
}

/**
 * On a change of `mode` at a press (`switching`), the height moves from where it stands to the
 * new mode's: set to the first, then to the second, which the CSS transitions while
 * `data-switching` stands, and let go to auto on the height's own `transitionend`. Pressed again
 * mid-move, it turns round from where it is. Instant under reduced motion and for any other change
 * of mode (the window crossing 720px); a change of content never moves it, as the height is auto
 * but for the move, and one mid-move (other cards, a resized window) lets it go at once. Hide
 * mid-move stops the height where it is, and the drawer slides out at it.
 */
function useSwitchHeight(sheet: RefObject<HTMLElement | null>, mode: SheetMode, switching: boolean, closing: boolean): void {
  const drawn = useRef(mode);
  // Ends the move under way: its height let go to auto, or kept where it is (`hold`). Null while nothing moves.
  const end = useRef<((hold: boolean) => void) | null>(null);
  useLayoutEffect(() => {
    const was = drawn.current;
    drawn.current = mode;
    const element = sheet.current;
    if (!element || was === mode) return;
    const plays = switching && moves();
    // Mid-move, where the height stands now; else as the last mode laid it out. Read only for a move.
    const from = !plays ? 0 : end.current ? heightOf(element) : heightAs(element, was);
    end.current?.(false);
    if (!plays) return;
    const to = heightOf(element);
    if (Math.abs(to - from) < 1) return;
    element.style.height = `${from}px`;
    // Read once at the first height, so the move starts from it.
    heightOf(element);
    element.setAttribute("data-switching", "");
    element.style.height = `${to}px`;
    const onEnd = (event: TransitionEvent) => {
      if (event.target === element && event.propertyName === "height") end.current?.(false);
    };
    const timer = setTimeout(() => end.current?.(false), SWITCH_MS);
    element.addEventListener("transitionend", onEnd);
    // Mid-move, other cards in the middle (a pick) or a resized window give the sheet another
    // height than the one it moves to: it lets go to that one at once.
    const letGo = () => end.current?.(false);
    const middle = element.querySelector(":scope > [data-sheet-middle]");
    const cards = typeof MutationObserver === "function" && middle ? new MutationObserver(letGo) : null;
    if (middle) cards?.observe(middle, { childList: true });
    const view = element.ownerDocument.defaultView;
    view?.addEventListener("resize", letGo);
    end.current = (hold) => {
      end.current = null;
      clearTimeout(timer);
      element.removeEventListener("transitionend", onEnd);
      cards?.disconnect();
      view?.removeEventListener("resize", letGo);
      // Set to where it stands, the height's transition stops there. Held, `data-switching` stays, so the
      // middle still fills the height and the footer slides out on the bottom edge.
      if (hold) {
        element.style.height = `${heightOf(element)}px`;
        return;
      }
      element.style.removeProperty("height");
      element.removeAttribute("data-switching");
    };
  }, [sheet, mode, switching]);
  const held = useRef(false);
  useLayoutEffect(() => {
    const element = sheet.current;
    if (closing && end.current) {
      end.current(true);
      held.current = true;
    } else if (!closing && held.current) {
      // Shown again before it had gone: its content sizes it again.
      held.current = false;
      element?.style.removeProperty("height");
      element?.removeAttribute("data-switching");
    }
  }, [sheet, closing]);
  useEffect(() => () => end.current?.(false), []);
}

export type SheetProps = {
  /** Docked in the column the page makes room for, or floating over the page, hugging its content. */
  mode: SheetMode;
  /**
   * Left open, the sheet came back with the page as it loaded: it is simply there in its first frame, and doesn't
   * slide or fade in. False (the default) when a press opened it, and the drawer comes in.
   */
  restored?: boolean;
  /**
   * The last change of `mode` was a press of Float panel: the height moves to the new mode's. False when the window
   * changed it (crossing 720px), and the height is the new mode's at once.
   */
  switching?: boolean;
  /** Alt held: the sheet turns to glass, to see what runs under the column. */
  peeking: boolean;
  /** Hide was pressed: the drawer slides back out of the window, and takes nothing meanwhile. */
  closing: boolean;
  /** Its width in px, the view's: 360, 400 from a 1600px window, and never more than the window less its margins. */
  width: number;
  words: SheetWords;
  /** The middle, which scrolls: the view brings it back to the top on a new selection. */
  middleRef?: Ref<HTMLDivElement>;
  /** The header and the strip under it. */
  header: ReactNode;
  /** The footer card. */
  footer: ReactNode;
  /** The middle's cards. */
  children: ReactNode;
};

/**
 * What stands where the panel was while Alt is held: the ghost edges of its three parts (a schematic, whatever
 * they hold) and the hint that says how to bring it back. For the eye only: the status strip says "hold Alt".
 */
function Glass({ words }: { words: SheetWords["peek"] }) {
  return (
    <>
      <div data-peek-ghost="" aria-hidden="true">
        <div data-peek-head="">
          <span data-peek-tile="" />
          <span data-peek-tools="">
            <span data-peek-tool="" />
            <span data-peek-tool="" />
            <span data-peek-tool="" />
          </span>
        </div>
        <div data-peek-list="" />
        <div data-peek-foot="" />
      </div>
      <div data-peek-hint="" aria-hidden="true">
        <span data-peek-key="">{words.key}</span>
        <span>{words.text}</span>
      </div>
    </>
  );
}

export function Sheet({ mode, restored = false, switching = false, peeking, closing, width, words, middleRef, header, footer, children }: SheetProps) {
  const sheet = useRef<HTMLElement>(null);
  useSwitchHeight(sheet, mode, switching, closing);
  return (
    <section
      ref={sheet}
      data-sheet=""
      data-mode={mode}
      data-restored={restored ? "" : undefined}
      data-peek={peeking ? "" : undefined}
      data-closing={closing ? "" : undefined}
      aria-label={words.label}
      inert={closing || undefined}
      style={{ width }}
    >
      {header}
      <div data-sheet-middle="" ref={middleRef}>
        {children}
      </div>
      {footer}
      {peeking && <Glass words={words.peek} />}
    </section>
  );
}
