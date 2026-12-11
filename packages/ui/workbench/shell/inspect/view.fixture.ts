// For the isolated view's tests: `freshView()`, before each, starts it as a reader new to the
// page would find it; `halfOf()` finds a board's half, where its outlines are drawn and the
// pointer is heard; `chipName()` reads a pick chip's name and kind.
//
// - React, in development, gives a real creation stack to the first 10,000 elements it makes,
//   then a stand-in, until a render starts a second after it last counted. The parts read each
//   component's file from those stacks (parts.ts), so a component first drawn past the limit is
//   no part. A test file draws the whole workbench in every test, faster than a second apart: by
//   its last tests, React has run out. The count starts again, as a second between them would.
//   React's internals, as parts.ts reads them.
// - The view reads how the reader last gave input, a key or a pointer, from the page's events
//   (cursor.ts): a test's clicks would carry into the next. The last input is a key again, as on
//   a page just loaded.

import * as React from "react";

type Internals = { recentlyCreatedOwnerStacks?: number };

/** Starts React's count of creation stacks again, and makes the reader's last input a key. */
export function freshView(): void {
  const internals = (React as unknown as Record<string, Internals | undefined>).__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE;
  if (internals) internals.recentlyCreatedOwnerStacks = 0;
  document.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab" }));
}

/** The half round `board`, a board's tab stop: what holds its outlines, its theme's tag and the pointer's listeners. */
export const halfOf = (board: HTMLElement): HTMLElement => board.closest(".wb-isolated-half") as HTMLElement;

/** A pick chip's name and kind, `FoldPrimitive`, without the props a component's own part shows after them. */
export const chipName = (chip: Element): string => `${chip.querySelector(".wb-pick-name")?.textContent ?? ""}${chip.querySelector(".wb-pick-kind")?.textContent ?? ""}`;
