// @vitest-environment jsdom
// The Foundations pages: every token `tokens.ts` declares has a doc comment there, and a row
// on one of the pages, drawn in a real surface with nothing axe objects to.

import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { within } from "@testing-library/dom";
import { afterEach, describe, expect, it } from "vitest";
import { axeViolations, cleanup, renderInSurface } from "../src/surface/render.fixture.js";
import { COLOR, hostDeclarations } from "../src/tokens.js";
import { FOUNDATIONS, stepWords, switchFrames } from "./foundations.js";
import { curvePath, easeAt } from "./shell/foundations/curve.js";
import { FrameTheme } from "./shell/frame.js";
import { tokenDocs } from "./shell/foundations/docs.js";
import { tokenUsage } from "./shell/foundations/usage.js";
import type { StageSettings } from "./shell/page.js";
import { WORKBENCH_STYLESHEET } from "./stylesheet.js";

const source = readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "src", "tokens.ts"), "utf8");

/** Every custom property the surface's host declares, without its `--`. */
const TOKENS = [...hostDeclarations("light").matchAll(/--([\w-]+):/g)].map((match) => match[1] as string).sort();

const settings: StageSettings = { stylesheet: WORKBENCH_STYLESHEET, textSize: 16, themes: "both", frameWidth: undefined };

afterEach(cleanup);

/** A section drawn as the page draws it, in the surface it brings; the test's own surface is around it for axe and cleanup. */
function draw(Content: NonNullable<(typeof FOUNDATIONS)[number]["sections"]>[number]["Content"]) {
  const view = renderInSurface(<Content settings={settings} />);
  const shadow = view.shadow.querySelector("[data-loupe-surface]")?.shadowRoot;
  if (!shadow) throw new Error("The section draws no surface.");
  return { host: view.host, shadow };
}

describe("the tokens' doc comments", () => {
  it("gives every token a description", () => {
    const docs = tokenDocs(source);
    expect(TOKENS.length).toBeGreaterThan(100);
    expect(TOKENS.filter((name) => !docs.get(name))).toEqual([]);
    expect([...docs.keys()].sort()).toEqual(TOKENS);
  });

  it("reads a comment as the next entry's alone, over one line or several", () => {
    const docs = tokenDocs(`const LIGHT_COLOR = {
  // Surfaces
  /** One line. */
  well: 1,
  card: 2,
  /**
   * Two,
   * lines.
   */

  "ink-soft": 3,
};`);
    expect([...docs]).toEqual([
      ["well", "One line."],
      ["ink-soft", "Two, lines."],
    ]);
  });
});

describe("who reads a token", () => {
  it("finds `var()`s and the token objects' reads, comments aside", () => {
    const usage = tokenUsage([
      { owner: "Card", text: "a { color: var(--ink); gap: var(--space-sm, 4px); } /* var(--muted) */" },
      { owner: "Button", text: 'const gap = SPACE["2xl"] + SPACE.sm; // var(--card)\nconst ink = "var(--ink)";' },
    ]);
    expect(Object.fromEntries(usage)).toEqual({ ink: ["Button", "Card"], "space-sm": ["Button", "Card"], "space-2xl": ["Button"] });
  });
});

describe("a colour's ramp step", () => {
  it("is read from the way the file writes it", () => {
    expect(stepWords("grey[14]")).toBe("grey 14");
    expect(stepWords("alpha(pine[24], 0.08)")).toBe("pine 24 at 8%");
    expect(stepWords('"transparent"')).toBe("");
    expect(stepWords(null)).toBe("");
  });
});

describe("an easing's curve", () => {
  it("draws a cubic-bezier, a keyword and a linear(), and nothing else", () => {
    expect(curvePath("cubic-bezier(0.2, 0, 0, 1)")).toBe("M 0 100 C 20 100, 0 0, 100 0");
    expect(curvePath("ease-in")).toBe("M 0 100 C 42 100, 100 0, 100 0");
    expect(curvePath("linear(0, 1.05, 1)")).toBe("M 0 100 L 50 -5 L 100 0");
    expect(curvePath("steps(4)")).toBeNull();
    expect(curvePath("linear(0, 0.5 40%, 1)")).toBeNull();
  });

  it("says how far along an easing is at a time", () => {
    expect(easeAt("linear(0, 1)", 0.25)).toBeCloseTo(0.25);
    expect(easeAt("cubic-bezier(0, 0, 1, 1)", 0.3)).toBeCloseTo(0.3);
    expect(easeAt("ease-out", 0)).toBeCloseTo(0);
    expect(easeAt("ease-out", 1)).toBeCloseTo(1);
    // Out is ahead of the clock at its middle, in behind it.
    expect(easeAt("ease-out", 0.5)!).toBeGreaterThan(0.6);
    expect(easeAt("ease-in", 0.5)!).toBeLessThan(0.4);
    expect(easeAt("linear(0, 1.05, 1)", 0.5)).toBeCloseTo(1.05);
    expect(easeAt("steps(4)", 0.5)).toBeNull();
  });
});

describe("the Foundations pages", () => {
  it("gives every token one row, naming who reads it", async () => {
    const found: string[] = [];
    for (const page of FOUNDATIONS) {
      for (const { title, Content } of page.sections ?? []) {
        const view = draw(Content);
        const rows = [...view.shadow.querySelectorAll("[data-token]")];
        expect(rows.length, `${page.name}, ${title}`).toBeGreaterThan(0);
        for (const row of rows) found.push(row.getAttribute("data-token") as string);
        expect(await axeViolations(view.host), `${page.name}, ${title}`).toEqual([]);
        cleanup();
      }
    }
    expect(found.sort()).toEqual(TOKENS);
  });

  it("draws each page's card on the front page from the tokens, in each theme", async () => {
    for (const page of FOUNDATIONS) {
      const Preview = page.preview;
      if (typeof Preview !== "function") throw new Error(`${page.name} draws no card of its own.`);
      for (const theme of ["light", "dark"] as const) {
        const view = renderInSurface(
          <FrameTheme value={theme}>
            <Preview />
          </FrameTheme>,
          { theme, stylesheet: WORKBENCH_STYLESHEET },
        );
        expect(view.shadow.querySelector("[class*='wb-tok-card']"), `${page.name}, ${theme}`).not.toBeNull();
        expect(await axeViolations(view.host), `${page.name}, ${theme}`).toEqual([]);
        cleanup();
      }
    }
  });

  it("draws the colour card's pills light over dark, the ink first, then a vivid role a hue", () => {
    const Preview = FOUNDATIONS[0]?.preview;
    if (typeof Preview !== "function") throw new Error("No colour card.");
    const view = renderInSurface(<Preview />, { stylesheet: WORKBENCH_STYLESHEET });
    const pills = [...view.shadow.querySelectorAll(".wb-tok-card-colours > span")].map((pill) => [...pill.querySelectorAll("span")].map((half) => half.style.background));
    expect(pills[0]).toEqual([COLOR.light.ink, COLOR.dark.ink]);
    expect(pills.length).toBeGreaterThan(2);
    // No two pills of one hue: each says a colour of its own.
    expect(new Set(pills.map(([light]) => light)).size).toBe(pills.length);
  });

  it("catches the Motion card's thumb at each tick of the spring, and at rest for an easing it can't sample", () => {
    const frames = switchFrames("cubic-bezier(0.2, 0, 0, 1)");
    expect(frames).toHaveLength(7);
    expect(frames.at(-1)).toBeCloseTo(1);
    expect(switchFrames("steps(4)")).toEqual([1]);
    expect(switchFrames("linear(0, 0.5 30%, 1)")).toEqual([1]);
    expect(switchFrames(undefined)).toEqual([1]);
  });

  it("says which primitives draw a token", () => {
    const [colour] = FOUNDATIONS;
    const Surfaces = colour?.sections?.[0]?.Content;
    if (!Surfaces) throw new Error("No colour section.");
    const view = draw(Surfaces);
    expect(view.shadow.querySelector('[data-token="card"] th')?.textContent).toMatch(/Used by .*Card/);
    expect(within(view.shadow as unknown as HTMLElement).getByRole("button", { name: "--card: copy" })).toBeTruthy();
  });
});
