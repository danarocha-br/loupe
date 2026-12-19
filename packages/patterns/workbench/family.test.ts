// @vitest-environment jsdom
// The patterns' pages as `@loupe/ui`'s workbench reads them, from this workbench's list
// (`@loupe/ui/workbench/family`): each with its id and name, as this workbench draws it.

import { pageNames, UI_RELATED } from "@loupe/ui/workbench/family";
import { describe, expect, it } from "vitest";
import LIST from "./patterns.ts?raw";
import { PATTERNS } from "./patterns.js";

describe("the patterns' pages, read from their list", () => {
  it("are every pattern this workbench draws, by its id and name, in its order", () => {
    expect(pageNames(LIST)).toEqual(PATTERNS.map((page) => ({ id: page.id, name: page.name })));
  });

  it("are what a primitive's page links to", () => {
    const listed = new Map(PATTERNS.map((page) => [page.id, page.name]));
    for (const pages of Object.values(UI_RELATED.pages)) {
      for (const page of pages) expect(listed.get(page.id)).toBe(page.name);
    }
  });
});
