// @vitest-environment jsdom
// The workbench (ADR 0011) covers every primitive: each folder in `src/` with a `.md` has an
// entry, its `.md` is that file, and its Playground, its examples or its states draw in a real
// surface, light and dark, under the workbench's stylesheet, with nothing axe objects to.

import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import { stylesheet } from "../src/surface/index.js";
import { axeViolations, cleanup, renderInSurface } from "../src/surface/render.fixture.js";
import { PRIMITIVES } from "./primitives.js";
import { previewOf, previewsOf } from "./shell/page.js";
import { WORKBENCH_CSS, WORKBENCH_STYLESHEET } from "./stylesheet.js";

const src = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "src");

/** Every primitive's folder: one with a `.md` of its states, ARIA and keys. */
const FOLDERS = readdirSync(src, { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && readdirSync(path.join(src, entry.name)).includes(`${entry.name}.md`))
  .map((entry) => entry.name)
  .sort();

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("the workbench", () => {
  it("has an entry for every primitive, by its folder", () => {
    expect(FOLDERS.length).toBeGreaterThan(10);
    expect(PRIMITIVES.map((primitive) => primitive.id).sort()).toEqual(FOLDERS);
  });

  it("shows each primitive's own .md", () => {
    for (const primitive of PRIMITIVES) expect(primitive.doc, primitive.id).toBe(readFileSync(path.join(src, primitive.id, `${primitive.id}.md`), "utf8"));
  });

  it("puts its frame layout in the top layer, where a consumer's patterns go", () => {
    expect(WORKBENCH_STYLESHEET).toBe(stylesheet(WORKBENCH_CSS));
    expect(WORKBENCH_STYLESHEET.endsWith(`@layer patterns {\n${WORKBENCH_CSS}\n}`)).toBe(true);
  });

  it("gives every primitive's page something to draw, a card's preview on the front page, and a .md with a title and a lead", () => {
    for (const primitive of PRIMITIVES) {
      expect(previewsOf(primitive).length, primitive.id).toBeGreaterThan(0);
      // A preview names one of its examples by its title: a renamed example fails here, not as an empty card.
      expect(previewOf(primitive), primitive.id).toBeDefined();
      expect(primitive.doc.startsWith(`# ${primitive.name}\n\n`), primitive.id).toBe(true);
    }
  });

  for (const primitive of PRIMITIVES) {
    const { id } = primitive;
    it(`draws ${id}'s examples, or its states, in a surface, light and dark, with nothing axe objects to`, async () => {
      const failed = vi.spyOn(console, "error");
      for (const { name, node } of previewsOf(primitive)) {
        for (const theme of ["light", "dark"] as const) {
          const screen = renderInSurface(<div className="wb-preview">{node}</div>, { theme, stylesheet: WORKBENCH_STYLESHEET });
          expect(screen.shadow.querySelector(".wb-preview")?.childElementCount, `${id}, ${name}, ${theme}`).toBeGreaterThan(0);
          expect(await axeViolations(screen.host), `${id}, ${name}, ${theme}`).toEqual([]);
          screen.unmount();
        }
      }
      // The surface's boundary says in the console when a throw took it down.
      expect(failed.mock.calls.filter(([message]) => String(message).startsWith("Loupe hit an error"))).toEqual([]);
    });
  }
});
