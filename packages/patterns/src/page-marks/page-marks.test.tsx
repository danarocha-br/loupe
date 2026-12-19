// @vitest-environment jsdom
// The page's marks, inside a real shadow root (ADR 0003): outlines of each kind, the
// selected Instance's size tag and where it goes, a change's outline with its numbers, and
// the pick tag with its detail and the size under it. Marks for the eye only: hidden from assistive technology,
// where the panel says what is selected and what a change reached.

import { afterEach, describe, expect, it } from "vitest";
import { PAGE } from "../tokens.js";
import { axeViolations, cleanup, renderInSurface } from "../testing.fixture.js";
import { expectPatternCss, forcedColorRules, selectorsOf } from "../css.fixture.js";
import { CHANGE_OUTLINE, HOVER_OUTLINE, OUTLINES, PICK_OUTLINE, PICK_SIZE, PICK_TAG, PICK_TAG_INSPECT_ONLY } from "../samples.js";
import { ChangeOutline, PageOutline, PickSize, PickTag } from "./page-marks.js";
import CSS from "./page-marks.css?inline";

afterEach(cleanup);

const drawOutlines = () =>
  renderInSurface(
    <>
      {OUTLINES.map(({ key, ...outline }) => (
        <PageOutline key={key} {...outline} />
      ))}
      <PageOutline {...HOVER_OUTLINE} />
      <PageOutline {...PICK_OUTLINE} />
      <ChangeOutline {...CHANGE_OUTLINE} quiet={false} />
      <PickTag {...PICK_TAG} />
      <PickSize {...PICK_SIZE} />
    </>,
  );

describe("the page's marks", () => {
  it("outline each Instance by its kind, where the view put it", () => {
    const screen = drawOutlines();
    const rings = [...screen.shadow.querySelectorAll<HTMLElement>("[data-ring]")];
    expect(rings.map((ring) => ring.dataset.ring)).toEqual(["ring", "member", "member", "out", "hover", "pick"]);
    const [first] = OUTLINES;
    expect([rings[0]?.style.top, rings[0]?.style.left, rings[0]?.style.width, rings[0]?.style.height]).toEqual(
      [first?.box.top, first?.box.left, first?.box.width, first?.box.height].map((px) => `${px}px`),
    );
  });

  it("tags the selected Instance with its name and size, and places the tag as the view decided", () => {
    const screen = drawOutlines();
    const tag = screen.shadow.querySelector<HTMLElement>("[data-ring-label]");
    if (!tag) throw new Error("no size tag");
    expect(tag.textContent).toBe("Button32 × 32");
    // The name and the size are two parts, as on the pick tag: the name in Label, the size in Meta, in tabular figures.
    expect([...tag.querySelectorAll("[data-tag-name], [data-tag-detail]")].map((part) => part.textContent)).toEqual(["Button", "32 × 32"]);
    expect(tag.closest("[data-ring]")?.getAttribute("data-ring")).toBe("ring");
    expect([tag.hasAttribute("data-below"), tag.hasAttribute("data-at-end")]).toEqual([false, false]);
    // No other outline carries one.
    expect(screen.shadow.querySelectorAll("[data-ring-label]").length).toBe(1);
    screen.rerender(<PageOutline kind="ring" box={OUTLINES[0]?.box ?? { top: 0, left: 0, width: 0, height: 0 }} quiet={false} tag={{ name: "Button", size: "32 × 32", below: true, end: true }} />);
    const moved = screen.shadow.querySelector<HTMLElement>("[data-ring-label]");
    if (!moved) throw new Error("no size tag");
    expect([moved.hasAttribute("data-below"), moved.hasAttribute("data-at-end")]).toEqual([true, true]);
  });

  it("outlines what a change reached with its numbers, and steps back once it has landed", () => {
    const screen = renderInSurface(<ChangeOutline {...CHANGE_OUTLINE} quiet={false} />);
    const mark = screen.shadow.querySelector<HTMLElement>("[data-mark]");
    expect(mark?.dataset.mark).toBe("1 2");
    expect(mark?.hasAttribute("data-quiet")).toBe(false);
    screen.rerender(<ChangeOutline {...CHANGE_OUTLINE} quiet />);
    expect(mark?.hasAttribute("data-quiet")).toBe(true);
    screen.rerender(<PageOutline {...PICK_OUTLINE} kind="member" quiet />);
    expect(screen.shadow.querySelector("[data-ring]")?.hasAttribute("data-quiet")).toBe(true);
  });

  it("names the Instance under the pointer, with what a click would do beyond it", () => {
    const screen = renderInSurface(<PickTag {...PICK_TAG} />);
    const tag = screen.shadow.querySelector<HTMLElement>("[data-pick-tag]");
    expect(tag?.dataset.pickTag).toBe(PICK_TAG.id);
    expect(tag?.querySelector("[data-tag-name]")?.textContent).toBe("Button");
    expect(tag?.querySelector("[data-tag-detail]")?.textContent).toBe("4 from this call site");
    expect([tag?.style.top, tag?.style.left]).toEqual(["14px", "24px"]);
    screen.rerender(<PickTag {...PICK_TAG_INSPECT_ONLY} detail={null} />);
    expect(tag?.textContent).toBe("Badge");
    expect(tag?.querySelector("[data-tag-detail]")).toBeNull();
  });

  it("measures the Instance under the pointer, where the view put it", () => {
    const pill = renderInSurface(<PickSize {...PICK_SIZE} />).shadow.querySelector<HTMLElement>("[data-pick-size]");
    expect(pill?.textContent).toBe("90 × 38");
    expect([pill?.style.top, pill?.style.left]).toEqual(["82px", "40px"]);
  });

  it("is for the eye alone: every mark hidden from assistive technology, and no axe violations", async () => {
    const screen = drawOutlines();
    const marks = screen.shadow.querySelectorAll("[data-ring], [data-mark], [data-pick-tag], [data-pick-size]");
    expect(marks.length).toBe(9);
    for (const mark of marks) expect(mark.getAttribute("aria-hidden")).toBe("true");
    expect(await axeViolations(screen.host)).toEqual([]);
  });
});

describe("the page's marks' CSS", () => {
  it("sits in the patterns layer, written against attributes, its values the tokens'", () => {
    expectPatternCss(CSS);
  });

  it("keeps its forced colours on the marks it draws: the tags' borders, the dotted marks apart from the dashed", () => {
    const screen = drawOutlines();
    const forced = forcedColorRules(CSS);
    expect(forced).toEqual([
      { selector: "[data-ring-label], [data-pick-tag], [data-pick-size]", declares: { border: "1px solid transparent" } },
      { selector: '[data-ring="out"]', declares: { "border-color": "GrayText" } },
    ]);
    for (const rule of forced) {
      for (const selector of selectorsOf(rule.selector)) expect(screen.shadow.querySelector(selector), selector).not.toBeNull();
    }
  });

  it("draws the marks and both tags in the page's fixed colours, and the stroke says the meaning", () => {
    for (const name of ["select", "select-text", "select-wash", "ink", "halo"]) expect(CSS, name).toContain(`var(--page-${name})`);
    // The selection's tag is the pick tag's chip, so it no longer follows the panel's theme: no tile, edge or lift.
    expect(CSS).not.toMatch(/var\(--(tile|edge|ink|muted|page-pick-shadow)\)/);
    expect(CSS).toMatch(/\[data-ring-label\], \[data-pick-tag\] \{ background: var\(--page-select-text\); color: var\(--page-halo\); \}/);
    // The panel's own select is pale in dark, so nothing on the page draws in it.
    expect(CSS).not.toMatch(/var\(--(on-)?select/);
    expect(CSS).not.toMatch(/--page-(line|fill|hover|band|on-ink|on-band|tag-shadow)|--radius-page-tag|--page-pick-font/);
    // 2px solid for the one in hand, 1.5px dashed for what it reaches, 1.5px dotted for left out, 1px on the box's own edge for the pointer.
    expect(CSS).toMatch(/\[data-ring\] \{ border: 2px solid var\(--page-select\); \}/);
    expect(CSS).toMatch(/\[data-ring="member"\] \{ border: 1\.5px dashed var\(--page-select\); \}/);
    expect(CSS).toMatch(/\[data-ring="out"\] \{ border: 1\.5px dotted var\(--page-select\); \}/);
    expect(CSS).toMatch(/\[data-ring="hover"\], \[data-ring="pick"\] \{ border: 1px solid var\(--page-select\); border-radius: 0; \}/);
    // The one in hand and what it reaches also take thin corner marks 2px outside their line, round its curve alone: a detail.
    expect(CSS).toMatch(/\[data-ring="ring"\]::before, \[data-ring="member"\]::before \{[^}]*border: var\(--corner-stroke\) solid var\(--page-select\);[^}]*mask: conic-gradient\(/);
    expect(CSS).toMatch(/\[data-ring="ring"\] \{ --corner-line: 2px; --corner-stroke: 1\.5px; --corner-arm: 10px; \}/);
    expect(CSS).toMatch(/\[data-ring="member"\] \{ --corner-line: 1\.5px; --corner-stroke: 1px; --corner-arm: 9px; \}/);
    // Blue is the selection, so a change's outline stays ink.
    // Ink alone takes the white keyline, which carries it on a dark page; the blue holds there without one.
    expect(CSS).toMatch(/\[data-mark\] \{ border: 1\.5px dashed var\(--page-ink\); box-shadow: 0 0 0 1px var\(--page-halo\); \}/);
    expect(CSS.match(/box-shadow:[^;]*--page-halo/g)).toHaveLength(1);
    // Declared once on the host, in the block both themes share.
    const screen = renderInSurface(<span />, { theme: "dark" });
    const style = screen.shadow.querySelector("style")?.textContent ?? "";
    const dark = style.slice(style.indexOf(':host([data-loupe-theme="dark"])'));
    expect(style).toContain(`--page-select: ${PAGE.select};`);
    expect(style).toContain(`--page-ink: ${PAGE.ink};`);
    expect(style).toContain(`--page-halo: ${PAGE.halo};`);
    expect(dark.slice(0, dark.indexOf("}"))).not.toContain("--page-");
  });
});
