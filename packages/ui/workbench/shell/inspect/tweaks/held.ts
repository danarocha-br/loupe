// Swaps a Save wrote, held on their boards (the Save map's S5): a saved swap is no tweak any more,
// the file holds it, so it leaves the frame's tweaks as the answer comes, as a token value does. But
// the boards draw a `.css` edit only once the dev server has built the stylesheet again and its
// event has swapped it in place, a moment later, so until then each board keeps the swap's own style,
// and never draws the old rule for a frame. A held swap is let go as the stylesheet carrying its
// file's written text is drawn (`stylesheetDrawn`, from the view's layout effect, once the surfaces
// have adopted it), or, failing that, a second after the answer.
//
// Beside them, the frames a Save is under way for: a swap is placed again where its file's text moves
// under it (`focus.tsx`), but not while its own Save may have written that text, nor until the store
// holds what it wrote: its answer rebases it by the text instead (`rebase.ts`).
//
// Never shipped, nothing from Loupe.

import { useSyncExternalStore } from "react";
import type { FileTexts } from "../../hot.js";
import type { BoardSwap } from "./swaps.js";

/** How long a held swap waits for its stylesheet before it is let go anyway. */
export const HOLD_MS = 1000;

/** A swap held on a frame's boards: what they draw, and the file's text whose stylesheet lets it go. */
type Hold = { frame: string; swap: BoardSwap; file: string; text: string; timer: ReturnType<typeof setTimeout> };

let holds: readonly Hold[] = [];
const listeners = new Set<() => void>();
const NONE: readonly BoardSwap[] = [];
/** Each frame's held swaps, kept until the holds change, so a reader is given the same array again. */
const byFrame = new Map<string, readonly BoardSwap[]>();

/** A stylesheet the dev server sent, and the `.css` text it carried. */
type Sheet = { stylesheet: string; files: FileTexts };
/** The last one it sent, and the last of those the view has drawn on its boards. */
let lastSheet: Sheet | undefined;
let drawnSheet: Sheet | undefined;

function put(next: readonly Hold[]): void {
  holds = next;
  byFrame.clear();
  for (const listener of listeners) listener();
}

/** Lets go of every hold `which` picks. */
function release(which: (hold: Hold) => boolean): void {
  const gone = holds.filter(which);
  if (gone.length === 0) return;
  for (const hold of gone) clearTimeout(hold.timer);
  put(holds.filter((hold) => !gone.includes(hold)));
}

/**
 * Holds a saved swap on its frame's boards until the stylesheet built from `text`, its file's written
 * text, is drawn, or `HOLD_MS` has passed. One whose stylesheet was drawn before the answer isn't held;
 * one only sent is, until the view draws it.
 */
export function holdSwap(frame: string, swap: BoardSwap, file: string, text: string): void {
  if (drawnSheet?.files[file] === text) return;
  const timer = setTimeout(() => release((hold) => hold.timer === timer), HOLD_MS);
  put([...holds, { frame, swap, file, text, timer }]);
}

/** Notes a stylesheet the dev server sent, and the `.css` text it carries, before the workbench draws it. */
export function noteStylesheet(stylesheet: string, files: FileTexts): void {
  lastSheet = { stylesheet, files };
}

/** The view drew `stylesheet` on its boards: each swap held for the text it carries is let go. */
export function stylesheetDrawn(stylesheet: string | undefined): void {
  const sheet = lastSheet;
  if (!sheet || sheet.stylesheet !== stylesheet) return;
  drawnSheet = sheet;
  release((hold) => sheet.files[hold.file] === hold.text);
}

/** A frame's held swaps, in the order they were held. */
export function heldSwaps(frame: string): readonly BoardSwap[] {
  let found = byFrame.get(frame);
  if (!found) {
    const mine = holds.filter((hold) => hold.frame === frame).map((hold) => hold.swap);
    found = mine.length > 0 ? mine : NONE;
    byFrame.set(frame, found);
  }
  return found;
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** A frame's held swaps, kept as they are let go. */
export function useHeldSwaps(frame: string): readonly BoardSwap[] {
  return useSyncExternalStore(
    subscribe,
    () => heldSwaps(frame),
    () => heldSwaps(frame),
  );
}

/** The frames a Save is under way for, by how many. */
const saving = new Map<string, number>();

const told = () => {
  for (const listener of listeners) listener();
};

/** A Save of `frame`'s tweaks starts; the function it gives back says it has ended. */
export function startSaving(frame: string): () => void {
  saving.set(frame, (saving.get(frame) ?? 0) + 1);
  told();
  let ended = false;
  return () => {
    if (ended) return;
    ended = true;
    const left = (saving.get(frame) ?? 1) - 1;
    if (left > 0) saving.set(frame, left);
    else saving.delete(frame);
    told();
  };
}

/** Whether a Save of `frame`'s tweaks is under way. */
export const isSaving = (frame: string): boolean => saving.has(frame);

/** Whether a Save of `frame`'s tweaks is under way, drawn again as one starts or ends. */
export function useSaving(frame: string): boolean {
  return useSyncExternalStore(
    subscribe,
    () => isSaving(frame),
    () => isSaving(frame),
  );
}

/** Lets go of everything held and forgets the last stylesheet: for a test, as a reload does. */
export function forgetHeld(): void {
  release(() => true);
  lastSheet = undefined;
  drawnSheet = undefined;
  saving.clear();
}
