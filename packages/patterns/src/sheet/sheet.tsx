// Sheet (ADR 0003, DESIGN.md "Layout", "Opening and closing"): the panel's sheet, 8px in
// from the window's top, right and bottom. Docked, it runs the window's height in the
// column the page makes room for (dock.ts); floating, it stands over the page and hugs its
// content, up to the window's height less its margins. The header at its top and the
// footer at its foot stay; the middle between them scrolls, its cards keeping their height.
//
// It draws what the view says through attributes and builds no word: the view decides the
// mode, measures the column, holds Alt for a peek, and slides the drawer out on Hide and
// waits for it (index.tsx); the CSS times the drawer from `data-closing`. Its name is `panelView()`'s
// (`SheetWords`). See sheet.md.

import type { ReactNode, Ref } from "react";
import type { SheetMode, SheetWords } from "../view.js";

export type SheetProps = {
  /** Docked in the column the page makes room for, or floating over the page, hugging its content. */
  mode: SheetMode;
  /** Alt held: see through to what runs under the column. */
  peeking: boolean;
  /** Hide was pressed: the drawer slides back out of the window, and takes nothing meanwhile. */
  closing: boolean;
  /** Its width in px, the view's: 360, 400 from a 1600px window, and never more than the window less its margins. */
  width: number;
  words: SheetWords;
  /** The middle, which scrolls: the view brings it back to the top on a new selection. */
  middleRef?: Ref<HTMLDivElement>;
  /** The header card and the strip under it. */
  header: ReactNode;
  /** The footer card. */
  footer: ReactNode;
  /** The middle's cards. */
  children: ReactNode;
};

export function Sheet({ mode, peeking, closing, width, words, middleRef, header, footer, children }: SheetProps) {
  return (
    <section
      data-sheet=""
      data-mode={mode}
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
    </section>
  );
}
