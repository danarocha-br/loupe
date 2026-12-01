import { describe, expect, it } from "vitest";
import { isolate, reachText } from "./panel-view/words.js";
import { STYLESHEET as CSS } from "./surface/index.js";
import { FONT, font, leading, RETIRING_STEPS, TYPE, TYPE_PROPERTIES, type TypeRole } from "@loupe/ui/tokens";
import { PAGE_TYPE } from "@loupe/patterns/tokens";

const steps = Object.entries(TYPE) as [TypeRole, (typeof TYPE)[TypeRole]][];
const retiring = (role: string) => Object.hasOwn(RETIRING_STEPS, role);

describe("the toolbar's type (typography review 2026-11-20)", () => {
  it("writes every step through the reader-scaled unit", () => {
    expect(font(TYPE.control)).toBe(`500 calc(var(--loupe-px) * 12)/1.4167 ${FONT.sans}`);
    for (const [role, style] of steps) expect(font(style), role).toMatch(/^\d{3} calc\(var\(--loupe-px\) \* \d+\)\/[\d.]+ /);
  });

  it("keeps mono for evidence and tabular figures for counted numbers, a rule rather than a step", () => {
    const mono = steps.filter(([, style]) => style.family === "mono").map(([role]) => role);
    expect(mono.sort()).toEqual(["annotation", "chip", "codeName", "mono", "monoSmall"]);
    // Only the retiring figure and delta still carry it; a counted number sets `tabular-nums` where it is drawn.
    const tabular = steps.filter(([, style]) => "tabular" in style && style.tabular).map(([role]) => role);
    expect(tabular.sort()).toEqual(["delta", "figure"]);
  });

  it("gives each size one line height, the headline alone 600, and nothing under 11px", () => {
    const kept = steps.filter(([role]) => !retiring(role));
    const lines = new Map<number, Set<number>>();
    for (const [, style] of kept) lines.set(style.size, (lines.get(style.size) ?? new Set()).add(style.lineHeight));
    // 16px is the touch field's alone, on the same 22 as the headline's 17.
    expect(Object.fromEntries([...lines].map(([px, heights]) => [px, [...heights]]))).toEqual({
      11: [16], 12: [17], 13: [18], 14: [18], 16: [22], 17: [22],
    });
    expect(kept.filter(([, style]) => style.weight === 600).map(([role]) => role)).toEqual(["headline"]);
    expect(kept.every(([, style]) => style.weight === 400 || style.weight === 500 || style.weight === 600)).toBe(true);
    expect(kept.filter(([, style]) => style.size < 11)).toEqual([]);
    // The retiring steps under the floor, until their last consumer leaves.
    expect(steps.filter(([, style]) => style.size < 11).map(([role]) => role).sort()).toEqual(["annotation", "chip", "delta"]);
    // A paragraph, now Small, wraps on at least 1.4.
    expect(leading(TYPE.small)).toBeGreaterThanOrEqual(1.4);
  });

  it("lists each retiring step onto steps the scale keeps", () => {
    for (const [role, successor] of Object.entries(RETIRING_STEPS)) {
      expect(Object.hasOwn(TYPE, role), role).toBe(true);
      for (const next of successor === null ? [] : [successor].flat()) {
        expect(Object.hasOwn(TYPE, next) && !retiring(next), `${role} → ${next}`).toBe(true);
      }
    }
  });

  it("matches what the stylesheet writes for each step it sets as a shorthand", () => {
    // Hero and a touch field set size and line height apart, not as `font:`. Code Name lands before its
    // first consumer, the prop names, which move onto it with the row. A primitive's real CSS file reads
    // the step's custom property, which the host declares from the module.
    for (const [role, style] of steps) {
      const property = Object.keys(TYPE_PROPERTIES).find((name) => TYPE_PROPERTIES[name] === font(style));
      expect(CSS, role).toContain(`--${property}: ${font(style)};`);
      if (role === "hero" || role === "fieldTouch" || role === "codeName") continue;
      expect(CSS.includes(`font: ${font(style)}`) || CSS.includes(`font: var(--${property})`), role).toBe(true);
    }
  });

  it("tracks and capitalises no step but the retiring annotation, its tracking declared once", () => {
    const tracked = steps.filter(([, style]) => "tracking" in style || "uppercase" in style).map(([role]) => role);
    expect(tracked).toEqual(["annotation"]);
    expect(Object.keys(TYPE_PROPERTIES).filter((name) => name.startsWith("tracking-"))).toEqual(["tracking-annotation"]);
    expect(CSS).toContain(`--tracking-annotation: ${TYPE.annotation.tracking};`);
    // The parts read it: a literal `letter-spacing: 0.04em` in their CSS would drift from the token.
    expect(CSS).toContain("letter-spacing: var(--tracking-annotation)");
    expect(CSS.match(/letter-spacing: (?!var\(--tracking-annotation\))[^;]+;/g) ?? []).toEqual([]);
  });

  it("declares the page's own steps on the host, and the pick tag reads its step whole", () => {
    // Label on a 17px line: the ratio the tag was drawn with by hand, 1.5455, now from the step.
    expect(leading(PAGE_TYPE.pick)).toBe(1.5455);
    expect(CSS).toContain(`--page-pick-font: ${font(PAGE_TYPE.pick)};`);
    expect(CSS).toMatch(/\[data-pick-tag\] \{[^}]*font: var\(--page-pick-font\);/);
    // No rule sets a pattern's line height apart from its step for the pick tag.
    expect(CSS).not.toContain("line-height: 1.5455");
  });

  it("writes every font size in a rule through the reader-scaled unit, never a bare px", () => {
    // `font: 500 12px/…` or `font-size: 12px` would ignore a reader's larger default text.
    expect(CSS).not.toMatch(/font: \d{3} \d+(\.\d+)?px/);
    expect(CSS).not.toMatch(/font-size: \d+(\.\d+)?px/);
    expect(CSS).toContain("--loupe-px: 1px;");
    expect(CSS).toContain(":host([data-loupe-scale]) { --loupe-px: calc(1em / 16); }");
  });

  it("smooths once on the root and leaves weight synthesis to the browser", () => {
    expect(CSS).not.toContain("font-synthesis: none");
    expect(CSS.match(/-webkit-font-smoothing/g)).toHaveLength(1);
    expect(CSS).toContain("-moz-osx-font-smoothing: grayscale");
  });

  it("isolates an app's name inside an English sentence", () => {
    expect(isolate("أحمد")).toBe("⁨أحمد⁩");
    expect(reachText("أحمد", 3)).toBe("⁨أحمد⁩ and 2 more");
    expect(reachText("Ana", 1)).toBe("Ana");
  });
});
