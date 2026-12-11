// The browser tests' setup file (`vitest.browser.config.ts`): each test starts with the real
// pointer in the page's top-left corner, off every board, as on a page just loaded.
//
// Vitest runs a worker's test files one after another in the same Playwright page, so the pointer
// stays wherever the last `userEvent` of the file before left it. Over a board, it points at
// whatever the board draws under it as soon as the layout changes there, and the keyboard's cursor
// a test opened the view with is pointed at no more (labels.browser.test.tsx's outline went). Which
// file ran before is up to the scheduler, so a file failed or passed by its neighbour.

import { beforeEach } from "vitest";
import { userEvent } from "vitest/browser";

beforeEach(async () => {
  const corner = document.createElement("div");
  corner.style.cssText = "position: fixed; top: 0; left: 0; width: 16px; height: 16px; z-index: 2147483647";
  document.body.append(corner);
  try {
    await userEvent.hover(corner);
  } finally {
    corner.remove();
  }
});
