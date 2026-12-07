// @vitest-environment jsdom
// Sheet, by role, inside a real shadow root (ADR 0003): a region named Loupe, its header,
// the middle that scrolls and its footer, in that order; what the view says it is doing
// (docked or floating, peeking, closing) as attributes; inert while it closes; and its height
// moving when Float panel switches its mode, and only then.

import { HEIGHT as STEPS, SHADOW, SPACE } from "@loupe/ui/tokens";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { axeViolations, cleanup, renderInSurface } from "../testing.fixture.js";
import { atRest, expectPatternCss, forcedColorRules, selectorsOf, startingStyleSelectors, styleRules } from "../css.fixture.js";
import { SHEET_OUTER_WIDTH, WORDS } from "../samples.js";
import { Sheet, type SheetProps } from "./sheet.js";
import CSS from "./sheet.css?inline";

afterEach(cleanup);

function sheet({ children, ...props }: Partial<SheetProps> = {}) {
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
      {children ?? (
        <>
          <p>A card</p>
          <p>Another card</p>
        </>
      )}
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
    for (const state of ["restored", "peek", "closing"]) expect(region.hasAttribute(`data-${state}`), state).toBe(false);
    expect(region.hasAttribute("inert")).toBe(false);
    screen.rerender(sheet({ mode: "floating", restored: true, peeking: true, closing: true }));
    expect(region.getAttribute("data-mode")).toBe("floating");
    for (const state of ["restored", "peek", "closing"]) expect(region.hasAttribute(`data-${state}`), state).toBe(true);
  });

  it("turns to glass while Alt is held: a ghost of its parts and the hint, drawn only then, and none of it heard", async () => {
    const screen = renderInSurface(sheet());
    expect(screen.shadow.querySelector("[data-peek-ghost], [data-peek-hint]")).toBeNull();
    screen.rerender(sheet({ peeking: true }));
    const ghost = screen.shadow.querySelector("[data-peek-ghost]");
    const hint = screen.shadow.querySelector("[data-peek-hint]");
    expect([ghost?.getAttribute("aria-hidden"), hint?.getAttribute("aria-hidden")]).toEqual(["true", "true"]);
    expect([...(ghost?.children ?? [])].map((part) => Object.keys((part as HTMLElement).dataset)[0])).toEqual(["peekHead", "peekList", "peekFoot"]);
    expect(hint?.querySelector("[data-peek-key]")?.textContent).toBe("Alt");
    expect(hint?.textContent).toBe("AltRelease to bring it back");
    // The panel's own roles are what a reader meets: the region, with its parts, and no more.
    expect(screen.getByRole("region", { name: "Loupe" })).toBeTruthy();
    expect(await axeViolations(screen.host)).toEqual([]);
    screen.rerender(sheet({ peeking: false }));
    expect(screen.shadow.querySelector("[data-peek-ghost], [data-peek-hint]")).toBeNull();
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

describe("Sheet's height as Float panel switches its mode", () => {
  /** The heights the modes lay the sheet out at, as a 800px window would: docked its height less 16, floating its content's. */
  const HEIGHT = { docked: 784, floating: 300 };
  let reduced = false;
  beforeEach(() => {
    reduced = false;
    vi.stubGlobal("matchMedia", (query: string) => ({ matches: query.includes("reduce") && reduced, media: query }));
    // jsdom lays nothing out: an inline height stands as set, else the mode's.
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      const height = this.style.height ? Number.parseFloat(this.style.height) : HEIGHT[this.getAttribute("data-mode") as keyof typeof HEIGHT] ?? 0;
      return { height, width: 0, top: 0, left: 0, right: 0, bottom: height, x: 0, y: 0, toJSON() {} } as DOMRect;
    });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });
  const region = (screen: ReturnType<typeof renderInSurface>) => screen.getByRole("region", { name: "Loupe" });
  const heightEnds = (element: HTMLElement, propertyName = "height") => {
    const end = new Event("transitionend", { bubbles: true });
    Object.assign(end, { propertyName });
    element.dispatchEvent(end);
  };

  it("moves from the height it stood at to the new mode's, then lets go to auto on the height's transitionend", () => {
    const screen = renderInSurface(sheet({ switching: true }));
    const element = region(screen);
    expect([element.style.height, element.hasAttribute("data-switching")]).toEqual(["", false]);
    screen.rerender(sheet({ switching: true, mode: "floating" }));
    expect([element.getAttribute("data-mode"), element.style.height, element.hasAttribute("data-switching")]).toEqual(["floating", "300px", true]);
    // Another property's end, or a child's, isn't the height's.
    heightEnds(element, "translate");
    element.querySelector("[data-sheet-middle]")!.dispatchEvent(Object.assign(new Event("transitionend", { bubbles: true }), { propertyName: "height" }));
    expect(element.style.height).toBe("300px");
    heightEnds(element);
    expect([element.style.height, element.hasAttribute("data-switching")]).toEqual(["", false]);
  });

  it("lets go once its time is up should the transitionend never come", () => {
    vi.useFakeTimers();
    try {
      const screen = renderInSurface(sheet({ switching: true, mode: "floating" }));
      screen.rerender(sheet({ switching: true, mode: "docked" }));
      const element = region(screen);
      expect(element.style.height).toBe("784px");
      vi.advanceTimersByTime(400);
      expect([element.style.height, element.hasAttribute("data-switching")]).toEqual(["", false]);
    } finally {
      vi.useRealTimers();
    }
  });

  it("turns round from where it is when Float panel is pressed again mid-move", () => {
    const screen = renderInSurface(sheet({ switching: true }));
    const element = region(screen);
    screen.rerender(sheet({ switching: true, mode: "floating" }));
    // Partway down, as the transition would have it.
    element.style.height = "500px";
    // Each height the style takes on its way, from the records of its attribute's changes.
    const watch = new MutationObserver(() => {});
    watch.observe(element, { attributeFilter: ["style"], attributeOldValue: true });
    screen.rerender(sheet({ switching: true, mode: "docked" }));
    const styles = [...watch.takeRecords().map((record) => record.oldValue ?? ""), element.getAttribute("style") ?? ""];
    watch.disconnect();
    const heights = styles.map((style) => /height: ([^;]+)/.exec(style)?.[1] ?? "auto").filter((height, at, all) => height !== all[at - 1]);
    // From 500, where it stood, not from the floating 300 nor the docked 784; then to the docked height.
    expect(heights).toEqual(["500px", "auto", "500px", "784px"]);
    expect(element.hasAttribute("data-switching")).toBe(true);
  });

  it("changes the height at once under reduced motion", () => {
    reduced = true;
    const screen = renderInSurface(sheet({ switching: true }));
    screen.rerender(sheet({ switching: true, mode: "floating" }));
    const element = region(screen);
    expect([element.getAttribute("data-mode"), element.style.height, element.hasAttribute("data-switching")]).toEqual(["floating", "", false]);
  });

  it("changes the height at once when the window changed the mode, crossing 720px", () => {
    const screen = renderInSurface(sheet());
    screen.rerender(sheet({ mode: "floating" }));
    const element = region(screen);
    expect([element.style.height, element.hasAttribute("data-switching")]).toEqual(["", false]);
  });

  it("never moves the height when only its content changes", () => {
    const screen = renderInSurface(sheet({ switching: true, mode: "floating" }));
    screen.rerender(sheet({ switching: true, mode: "floating", children: <p>A card that came with a pick</p> }));
    const element = region(screen);
    expect([element.style.height, element.hasAttribute("data-switching")]).toEqual(["", false]);
  });

  it("lets go at once when other cards come mid-move, so the height is theirs", async () => {
    const screen = renderInSurface(sheet({ switching: true }));
    screen.rerender(sheet({ switching: true, mode: "floating" }));
    const element = region(screen);
    expect(element.style.height).toBe("300px");
    screen.rerender(sheet({ switching: true, mode: "floating", children: <p>A card that came with a pick</p> }));
    // The cards' change is heard as a microtask: before the frame is painted.
    await Promise.resolve();
    expect([element.style.height, element.hasAttribute("data-switching")]).toEqual(["", false]);
  });

  it("lets go at once when the window resizes mid-move, so it never stands taller than the window", () => {
    const screen = renderInSurface(sheet({ switching: true, mode: "floating" }));
    screen.rerender(sheet({ switching: true, mode: "docked" }));
    const element = region(screen);
    expect(element.style.height).toBe("784px");
    window.dispatchEvent(new Event("resize"));
    expect([element.style.height, element.hasAttribute("data-switching")]).toEqual(["", false]);
  });

  it("stops the height where it is when Hide is pressed mid-move, and lets it go if shown again", () => {
    const screen = renderInSurface(sheet({ switching: true }));
    const element = region(screen);
    screen.rerender(sheet({ switching: true, mode: "floating" }));
    element.style.height = "640px";
    screen.rerender(sheet({ switching: true, mode: "floating", closing: true }));
    // Still switching, so the middle fills the held height and the footer slides out on its bottom edge.
    expect([element.style.height, element.hasAttribute("data-switching")]).toEqual(["640px", true]);
    heightEnds(element);
    expect(element.style.height).toBe("640px");
    screen.rerender(sheet({ switching: true, mode: "floating" }));
    expect([element.style.height, element.hasAttribute("data-switching")]).toEqual(["", false]);
  });
});

describe("Sheet's CSS", () => {
  it("draws the peek's glass in the peek's fixed marks, and the hint in the inverse roles", () => {
    for (const name of ["glass", "glass-edge", "glass-line", "ghost-edge", "ghost-line"]) expect(CSS, name).toContain(`var(--peek-${name})`);
    expect(CSS).toMatch(/\[data-peek-hint\] \{[^}]*background: var\(--inverse\); color: var\(--on-inverse-muted\)/);
    expect(CSS).toMatch(/\[data-peek-key\] \{[^}]*color: var\(--on-inverse\)/);
    // The glass never fades the sheet as a whole outside forced colours (nothing sets 0.08 beside them).
    expect(CSS.replace(/@media \(forced-colors: active\) \{[\s\S]*$/, "")).not.toContain("opacity: 0.08");
  });

  it("sits in the patterns layer, written against attributes, its values the tokens'", () => {
    expectPatternCss(CSS);
    // The panel's base text, and the drawer's curves (tokens.ts TYPE, DURATION and EASE).
    for (const value of ["var(--font-body)", "var(--duration-open) var(--ease-drawer)", "var(--duration-close) var(--ease-land)"]) expect(CSS).toContain(value);
  });

  it("moves the height on the drawer's time and curve only while switching, the middle filling it so the footer rides the bottom edge", () => {
    // Only where motion is wanted: reduced motion turned on mid-move stops the height at once.
    const moving = /@media \(prefers-reduced-motion: no-preference\) \{((?:[^{}]*\{[^}]*\})*)\s*\}/.exec(CSS)?.[1] ?? "";
    expect(moving).toMatch(/\[data-sheet\]\[data-switching\] \{[^}]*height/);
    expect(moving).toMatch(/\[data-sheet\]\[data-switching\]\[data-closing\] \{[^}]*height/);
    const switching = /\[data-sheet\]\[data-switching\] \{([^}]*)\}/.exec(CSS)?.[1] ?? "";
    expect(switching).toContain("height var(--duration-open) var(--ease-drawer)");
    expect(/\[data-sheet\]\[data-switching\]\[data-closing\] \{[^}]*height var\(--duration-open\) var\(--ease-drawer\)/.test(CSS)).toBe(true);
    expect(CSS).toMatch(/\[data-sheet\]\[data-switching\] > \[data-sheet-middle\] \{ flex: 1; \}/);
    // Nowhere else: a content change, the window's and reduced motion never transition the height.
    const others = CSS.replace(/\[data-sheet\](?:\[data-peek\])?\[data-switching\][^{]*\{[^}]*\}/g, "");
    expect(others).not.toMatch(/transition:[^;]*height/);
  });

  it("stands 8px in from the window's top, right and bottom, 8px inside, on the ground, with a window's corners and lift in either mode; floating, it hugs its content", () => {
    const sheet = /\[data-sheet\] \{([^}]*)\}/.exec(CSS)?.[1] ?? "";
    for (const value of ["top: var(--space-md); right: var(--space-md); bottom: var(--space-md);", "padding: var(--space-md)", "background: var(--ground)", "border-radius: var(--radius-3xl)", "box-shadow: var(--lift-window)"]) expect(sheet).toContain(value);
    const floating = /\[data-sheet\]\[data-mode="floating"\] \{([^}]*)\}/.exec(CSS)?.[1] ?? "";
    for (const value of ["bottom: auto", "max-height: calc(100% - 2 * var(--space-md))"]) expect(floating).toContain(value);
    // No mode or state draws the sheet's corners or lift again: of the rules on the sheet itself, one does, but for the peek's, which trades the lift for the glass's edge.
    const drawing = [...CSS.matchAll(/\[data-sheet\]((?:\[[^\]]+\])*)\s*\{([^}]*)\}/g)].filter(([, , declared = ""]) => /(?:^|[;\s])(?:border-radius|box-shadow)\s*:/.test(declared));
    expect(drawing.map(([, state]) => state)).toEqual(["", "[data-peek]"]);
  });

  it("never squeezes its middle away: it keeps a least height, and in a window too low for it the sheet scrolls rather than clip", () => {
    const declared = (selector: string) =>
      Object.assign({}, ...styleRules(CSS).filter((rule) => !rule.forced && rule.selector === selector).map((rule) => rule.declares)) as Record<string, string>;
    expect(declared("[data-sheet]")["overflow-y"] ?? declared("[data-sheet]").overflow).toMatch(/auto$/);
    expect(declared("[data-sheet-middle]")["min-height"]).toBe(`max(var(--height-lg), calc(var(--loupe-px) * ${STEPS.lg}))`);
  });

  it("slides far enough out of the window that none of its lift shows at the edge", () => {
    // How far a drop reaches left of the sheet, its blur and spread less its offset; a ring drawn inside reaches nothing.
    const reaches = Object.values(SHADOW)
      .flatMap((theme) => theme["lift-window"].split(/,(?![^()]*\))/))
      .filter((layer) => !layer.includes("inset"))
      .map((layer) => {
        const [x = 0, , blur = 0, spread] = layer.trim().split(/\s+/).map((length) => parseFloat(length));
        return blur + (spread || 0) - x;
      });
    const travels = [...CSS.matchAll(/\[data-sheet\][^{]*\{ translate: calc\(100% \+ (\d+)px\) 0;/g)].map(([, px]) => Number(px));
    // In and out alike, from its 8px inset.
    expect(travels).toHaveLength(2);
    for (const px of travels) expect(px).toBeGreaterThanOrEqual(SPACE.md + Math.max(...reaches));
  });

  const startingSelectors = startingStyleSelectors(CSS);

  it("starts a sheet a press opened from out of the window, or see-through under reduced motion, so it comes in", () => {
    // One for the slide, one for the fade.
    expect(startingSelectors).toHaveLength(2);
    const screen = renderInSurface(sheet());
    const region = screen.getByRole("region", { name: "Loupe" });
    expect(region.hasAttribute("data-restored")).toBe(false);
    for (const selector of startingSelectors) expect(region.matches(selector), selector).toBe(true);
  });

  it("draws a sheet left open where it ends from its first frame as the page loads, docked or floating: no slide, no fade", () => {
    for (const mode of ["docked", "floating"] as const) {
      const screen = renderInSurface(sheet({ mode, restored: true }));
      const region = screen.getByRole("region", { name: "Loupe" });
      expect(region.hasAttribute("data-restored")).toBe(true);
      for (const selector of startingSelectors) expect(region.matches(selector), `${mode}: ${selector}`).toBe(false);
      cleanup();
    }
  });

  it("dims its middle to Inert only while the middle is inert, under a modal dialog", () => {
    const rules = styleRules(CSS).filter((rule) => rule.declares.opacity === "var(--opacity-inert)");
    expect(rules.map((rule) => rule.selector)).toEqual(["[data-sheet] > [data-sheet-middle][inert]"]);
    const screen = renderInSurface(sheet());
    const middle = screen.shadow.querySelector<HTMLElement>("[data-sheet-middle]");
    expect(middle?.matches(rules[0]!.selector)).toBe(false);
    middle?.setAttribute("inert", "");
    expect(middle?.matches(rules[0]!.selector)).toBe(true);
  });

  it("keeps its forced colours on the sheet it draws: a border, where the shadow that edges it goes", () => {
    const screen = renderInSurface(sheet({ peeking: true }));
    const forced = forcedColorRules(CSS);
    expect(forced).toEqual([
      { selector: "[data-sheet]", declares: { border: "1px solid transparent" } },
      // Forced colours would make the glass opaque: the sheet fades as it did, its parts back, with no ghost and no hint.
      { selector: "[data-sheet][data-peek]", declares: { opacity: "0.08" } },
      { selector: "[data-sheet][data-peek] > :not([data-peek-ghost]):not([data-peek-hint])", declares: { opacity: "1" } },
      { selector: "[data-peek-ghost], [data-peek-hint]", declares: { display: "none" } },
    ]);
    for (const rule of forced) for (const selector of selectorsOf(rule.selector)) expect(screen.shadow.querySelector(atRest(selector)), selector).not.toBeNull();
  });
});
