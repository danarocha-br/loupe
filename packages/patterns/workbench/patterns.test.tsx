// @vitest-environment jsdom
// The workbench (ADR 0012) covers every pattern: each folder in `src/` with a `.md` has an
// entry, its `.md` is that file, and its examples or its states draw in a real surface, light and dark, under
// the workbench's stylesheet, with nothing axe objects to. As `@loupe/ui`'s `primitives.test.tsx`.

import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { axeViolations, cleanup, renderInSurface } from "@loupe/ui/testing";
import { FRAMES_CSS, previewOf, previewsOf, WorkbenchLens } from "@loupe/ui/workbench";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LoupeLens } from "../src/lens/lens.js";
import { PATTERNS_CSS } from "../src/styles.js";
import { STYLESHEET } from "../src/stylesheet.js";
import FRAME_CSS from "./frame.css?inline";
import { PATTERNS } from "./patterns.js";
import { WORKBENCH_CSS, WORKBENCH_STYLESHEET } from "./stylesheet.js";

const src = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "src");

/** Every pattern's folder: one with a `.md` of its states, ARIA and keys. */
const FOLDERS = readdirSync(src, { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && readdirSync(path.join(src, entry.name)).includes(`${entry.name}.md`))
  .map((entry) => entry.name)
  .sort();

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("the workbench", () => {
  it("has an entry for every pattern, by its folder", () => {
    expect(FOLDERS.length).toBeGreaterThan(20);
    expect(PATTERNS.map((pattern) => pattern.id).sort()).toEqual(FOLDERS);
  });

  it("draws Loupe's lens in the shell's sidebar, the same bytes as the patterns' own", () => {
    expect(renderToStaticMarkup(<WorkbenchLens />)).toBe(renderToStaticMarkup(<LoupeLens />));
  });

  it("shows each pattern's own .md", () => {
    for (const pattern of PATTERNS) expect(pattern.doc, pattern.id).toBe(readFileSync(path.join(src, pattern.id, `${pattern.id}.md`), "utf8"));
  });

  it("draws in the Toolbar's stylesheet, its frame layout after the patterns' CSS, in their layer", () => {
    expect(WORKBENCH_STYLESHEET.endsWith(`@layer patterns {\n${PATTERNS_CSS}\n${WORKBENCH_CSS}\n}`)).toBe(true);
    // Everything before the frames is the Toolbar's own sheet.
    expect(WORKBENCH_STYLESHEET.replace(`\n${WORKBENCH_CSS}\n}`, "\n}")).toBe(STYLESHEET);
  });

  it("writes none of the shell's frame rules again: its frame.css holds what only the patterns' states draw", () => {
    // Each rule's selector, comments left out, so a file's first rule is read like the rest.
    const selectors = (css: string) => [...css.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]+)\{/g)].map((match) => (match[1] as string).trim());
    const shared = selectors(FRAMES_CSS);
    expect(shared[0]).toBe(".wb-preview");
    expect(selectors(FRAME_CSS)).not.toContain(".wb-preview");
    expect(selectors(FRAME_CSS).filter((selector) => shared.includes(selector))).toEqual([]);
    // Would catch the first rule of either file written again.
    expect(selectors(`/* a note */\n.wb-preview { gap: 0; }\n${FRAME_CSS}`).filter((selector) => shared.includes(selector))).toEqual([".wb-preview"]);
  });

  for (const pattern of PATTERNS) {
    const { id } = pattern;
    it(`draws ${id}'s examples, or its states, in a surface, light and dark, with nothing axe objects to`, async () => {
      const failed = vi.spyOn(console, "error");
      expect(previewsOf(pattern).length, id).toBeGreaterThan(0);
      // Its card on the front page: one of its examples, by its title, or one it draws there itself, drawn with them.
      const preview = previewOf(pattern);
      expect(preview, id).toBeDefined();
      const card = typeof pattern.preview === "function" && preview ? [{ name: "front page card", node: preview.node }] : [];
      for (const { name, node } of [...previewsOf(pattern), ...card]) {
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
