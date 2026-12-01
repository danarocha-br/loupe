// @vitest-environment jsdom
// Sheet, by role, inside a real shadow root (ADR 0003): a region named Loupe, its header,
// the middle that scrolls and its footer, in that order; what the view says it is doing
// (docked or floating, peeking, closing) as attributes; and inert while it closes.

import { afterEach, describe, expect, it } from "vitest";
import { axeViolations, cleanup, renderInSurface } from "../testing.fixture.js";
import { atRest, expectPatternCss, forcedColorRules } from "../css.fixture.js";
import { SHEET_OUTER_WIDTH, WORDS } from "../samples.js";
import { Sheet, type SheetProps } from "./sheet.js";
import CSS from "./sheet.css?inline";

afterEach(cleanup);

function sheet(props: Partial<SheetProps> = {}) {
  return (
    <Sheet
      mode="docked"
      peeking={false}
      closing={false}
      width={SHEET_OUTER_WIDTH}
      words={WORDS.sheet}
      header={<header>The header</header>}
      footer={<footer>The footer</footer>}
      {...props}
    >
      <p>A card</p>
      <p>Another card</p>
    </Sheet>
  );
}

describe("Sheet", () => {
  it("is a region named Loupe: the header, the middle's cards, then the footer", () => {
    const screen = renderInSurface(sheet());
    const region = screen.getByRole("region", { name: "Loupe" });
    expect([...region.children].map((child) => child.textContent)).toEqual(["The header", "A cardAnother card", "The footer"]);
    expect(region.children[1]?.hasAttribute("data-sheet-middle")).toBe(true);
    expect(region.style.width).toBe("360px");
  });

  it("hands the view its middle, which scrolls", () => {
    let middle: HTMLDivElement | null = null;
    renderInSurface(sheet({ middleRef: (node) => void (middle = node) }));
    expect(middle).not.toBeNull();
    expect((middle as unknown as HTMLElement).textContent).toBe("A cardAnother card");
  });

  it("says through attributes what the view is doing, and nothing it isn't", () => {
    const screen = renderInSurface(sheet());
    const region = screen.getByRole("region", { name: "Loupe" });
    expect(region.getAttribute("data-mode")).toBe("docked");
    for (const state of ["peek", "closing"]) expect(region.hasAttribute(`data-${state}`), state).toBe(false);
    expect(region.hasAttribute("inert")).toBe(false);
    screen.rerender(sheet({ mode: "floating", peeking: true, closing: true }));
    expect(region.getAttribute("data-mode")).toBe("floating");
    for (const state of ["peek", "closing"]) expect(region.hasAttribute(`data-${state}`), state).toBe(true);
  });

  it("takes nothing while it closes: inert, so focus and a click can't land in a drawer on its way out", () => {
    const screen = renderInSurface(sheet({ closing: true }));
    const region = screen.shadow.querySelector<HTMLElement>("[data-sheet]");
    expect(region?.hasAttribute("inert")).toBe(true);
  });

  it("has no axe violations, docked and floating", async () => {
    const screen = renderInSurface(sheet());
    expect(await axeViolations(screen.host)).toEqual([]);
    cleanup();
    const over = renderInSurface(sheet({ mode: "floating" }), { theme: "dark" });
    expect(await axeViolations(over.host)).toEqual([]);
  });
});

describe("Sheet's CSS", () => {
  it("sits in the patterns layer, written against attributes, its values the tokens'", () => {
    expectPatternCss(CSS);
    // The panel's base text, and the drawer's curves (tokens.ts TYPE, DURATION and EASE).
    for (const value of ["var(--font-body)", "var(--duration-open) var(--ease-drawer)", "var(--duration-close) var(--ease-land)"]) expect(CSS).toContain(value);
  });

  it("stands 8px in from the window's top, right and bottom, 8px inside, in either mode; floating, it hugs its content in the target's corners and lift", () => {
    expect(CSS).toMatch(/\[data-sheet\] \{[^}]*top: var\(--space-md\); right: var\(--space-md\); bottom: var\(--space-md\);[^}]*padding: var\(--space-md\);/);
    const floating = /\[data-sheet\]\[data-mode="floating"\] \{([^}]*)\}/.exec(CSS)?.[1] ?? "";
    for (const value of ["bottom: auto", "max-height: calc(100% - 2 * var(--space-md))", "border-radius: var(--radius-3xl)", "box-shadow: var(--lift-window)"]) expect(floating).toContain(value);
  });

  it("keeps its forced colours on the sheet it draws: a border, where the shadow that edges it goes", () => {
    const screen = renderInSurface(sheet());
    const forced = forcedColorRules(CSS);
    expect(forced).toEqual([{ selector: "[data-sheet]", declares: { border: "1px solid transparent" } }]);
    for (const rule of forced) expect(screen.shadow.querySelector(atRest(rule.selector))).not.toBeNull();
  });
});
