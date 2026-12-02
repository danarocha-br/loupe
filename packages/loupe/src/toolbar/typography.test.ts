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
    expect(mono.sort()).toEqual(["chip", "codeName", "mono", "monoSmall"]);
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
    expect(steps.filter(([, style]) => style.size < 11).map(([role]) => role).sort()).toEqual(["chip", "delta"]);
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
    // A touch field sets size and line height apart, not as `font:`. A primitive's real CSS file reads
    // the step's custom property, which the host declares from the module.
    for (const [role, style] of steps) {
      const property = Object.keys(TYPE_PROPERTIES).find((name) => TYPE_PROPERTIES[name] === font(style));
      expect(CSS, role).toContain(`--${property}: ${font(style)};`);
      if (role === "fieldTouch") continue;
      expect(CSS.includes(`font: ${font(style)}`) || CSS.includes(`font: var(--${property})`), role).toBe(true);
    }
  });

  it("tracks and recases nothing: no part sets letter spacing, a text transform or other capitals", () => {
    // A step can't (TypeStyle has no field for any of them); this holds the parts' CSS to it, comments aside.
    const rules = CSS.replace(/\/\*[\s\S]*?\*\//g, "");
    expect(rules.match(/letter-spacing\s*:/gi) ?? []).toEqual([]);
    // `none` resets one, so it may stand; any other value recases.
    expect(rules.match(/text-transform\s*:\s*(?!none\b)[a-z]/gi) ?? []).toEqual([]);
    // Small, petite or unicase capitals, however they are asked for: the variant, its OpenType features, or the `font` shorthand.
    expect(rules.match(/font-variant(-caps)?\s*:[^;}]*(caps|unicase)|font-feature-settings\s*:[^;}]*\b(smcp|c2sc|pcap|c2pc|unic)\b|font\s*:[^;}]*(small|petite)-caps/gi) ?? []).toEqual([]);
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
