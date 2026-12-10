// The shell's store (`store.ts`) in Chromium, served by Vite as the workbench is: `importTokens`
// evaluates `@loupe/ui`'s `tokens.ts` again, a module of its own beside the one every reader
// imported, so a refresh reads what the file holds then. jsdom can't: it has no browser's module
// map to keep the two apart. The rest of the store is `store.test.ts`'s.

import { describe, expect, it } from "vitest";
import * as TOKENS from "../../../src/tokens.js";
import { importTokens } from "./store.js";

describe("the token module, loaded anew", () => {
  it("is evaluated again at each load, with the file's values", async () => {
    const first = await importTokens();
    const second = await importTokens();
    expect(first.SPACE).toEqual(TOKENS.SPACE);
    expect(first.COLOR).toEqual(TOKENS.COLOR);
    expect(first.SPACE).not.toBe(TOKENS.SPACE);
    expect(second.SPACE).not.toBe(first.SPACE);
    expect(first.font(first.TYPE.control)).toBe(TOKENS.font(TOKENS.TYPE.control));
  });
});
