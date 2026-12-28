// For the isolated view's tests: `freshView()`, before each, starts it as a reader new to the
// page would find it; `halfOf()` finds a board's half, where its outlines are drawn and the
// pointer is heard; `chipName()` reads a pick chip's name and kind; `choose()` presses a prop's
// option in the Props section, its fold opened first where it is in one, and `chosen()` reads the
// one it has; `panelRow()` reads a row of the Part panel's values by its property; `atRest()`
// waits, in a browser, until nothing of the view glides.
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

import type { within } from "@testing-library/dom";
import { userEvent } from "@testing-library/user-event";
import * as React from "react";
import { expect, vi } from "vitest";

type Internals = { recentlyCreatedOwnerStacks?: number };

/** Starts React's count of creation stacks again, and makes the reader's last input a key. */
export function freshView(): void {
  const internals = (React as unknown as Record<string, Internals | undefined>).__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE;
  if (internals) internals.recentlyCreatedOwnerStacks = 0;
  document.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab" }));
}

/** The half round `board`, a board's tab stop: what holds its outlines, its theme's tag and the pointer's listeners. */
export const halfOf = (board: HTMLElement): HTMLElement => board.closest(".wb-isolated-half") as HTMLElement;

/** A pick chip's name and kind, `CollapsiblePrimitive`, without the props a component's own part shows after them. */
export const chipName = (chip: Element): string => `${chip.querySelector(".wb-pick-name")?.textContent ?? ""}${chip.querySelector(".wb-pick-kind")?.textContent ?? ""}`;

/**
 * Once nothing of the view moves, in a browser: a pin glides the Part panel in and the boards to
 * their part (centre.ts), and a click made on the way can land where its button just was. Call
 * it before the first press in a panel a pin has opened: Playwright's own click takes a button for
 * still while the browser hasn't started its glide, and presses where it waits, past the window's edge.
 */
export const atRest = (): Promise<void> =>
  vi.waitFor(() => expect(document.querySelector("dialog[open]")?.getAnimations({ subtree: true }).filter(({ playState }) => playState === "running")).toEqual([]), { timeout: 5000 });

type Queries = ReturnType<typeof within>;

/** Presses the option `words` of `prop`, as a reader does: "N more" first, where the prop is under it. */
export async function choose(panel: Queries, prop: string, words: string): Promise<void> {
  const group = panel.getByRole("radiogroup", { name: prop });
  const fold = group.closest("details");
  if (fold && !fold.open) await userEvent.click(fold.querySelector("summary") as HTMLElement);
  const radio = [...group.querySelectorAll("input")].find((each) => each.getAttribute("aria-label") === words);
  if (!radio) throw new Error(`${prop} has no option ${words}`);
  await userEvent.click(radio);
}

/** The option `prop` has: its checked radio's words, or undefined for none of them. */
export const chosen = (panel: Queries, prop: string): string | undefined =>
  panel.getByRole("radiogroup", { name: prop }).querySelector("input:checked")?.getAttribute("aria-label") ?? undefined;

/** What a cell says, without its swap's options, which its chip lays over the token. */
const wordsIn = (cell: Element | null | undefined): string | undefined => {
  const copy = cell?.cloneNode(true) as Element | undefined;
  for (const select of copy?.querySelectorAll("select") ?? []) select.remove();
  return copy?.textContent?.trim();
};

/** A row of the Part panel by its property: the values it draws, one or light then dark, and its token's words; undefined for no such row. */
export function panelRow(panel: Element, property: string): { values: string[]; token: string | undefined } | undefined {
  const row = panel.querySelector(`.wb-part-row[data-property="${property}"]`);
  if (!row) return undefined;
  const token = row.querySelector(".wb-part-cell-token");
  return { values: [...row.querySelectorAll(".wb-part-value")].map((value) => value.textContent?.trim() ?? ""), token: wordsIn(token?.querySelector(".wb-part-stack") ?? token) };
}
