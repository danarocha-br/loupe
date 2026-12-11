// The browser tests' setup file (`vitest.browser.config.ts`): each test starts with the real
// pointer in the page's top-left corner, off every board, as on a page just loaded.
//
// Vitest runs a worker's test files one after another in the same Playwright page, so the pointer
// stays wherever the last `userEvent` of the file before left it. Over a board, it points at
// whatever the board draws under it as soon as the layout changes there, and the keyboard's cursor
// a test opened the view with is pointed at no more, its outline gone. Which file ran before is up
// to the scheduler, so a file failed or passed by its neighbour.
//
// Moved by Playwright's mouse itself (the config's `parkPointer`), not by `userEvent.hover`, whose
// wait for an element to hover outlasted its 30s on a machine under load.

import { beforeEach } from "vitest";
import { commands } from "vitest/browser";

declare module "vitest/browser" {
  interface BrowserCommands {
    parkPointer(): Promise<void>;
  }
}

beforeEach(() => commands.parkPointer());
