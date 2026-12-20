// The token tests' colour maths measures as the redesign's palette swatch sheet did, whose
// scripts round a composited ground to 8 bits: within 0.05 of the ratios it reported.

import { describe, expect, it } from "vitest";
import { contrast, hueGap, oklch, over, parse } from "./contrast.fixture.js";

describe("contrast()", () => {
  it("measures WCAG 2 contrast, whichever colour is lighter", () => {
    expect(contrast("#000000", "#FFFFFF")).toBe(21);
    expect(contrast("#FFFFFF", "#000000")).toBe(21);
    expect(contrast("#686868", "#ECECE9")).toBeCloseTo(4.71, 1);
    // The tokens write OKLCH; each step converts to the same 8-bit sRGB its hex did.
    expect(contrast("oklch(0.5173 0 0)", "oklch(0.9422 0.004 106.48)")).toBeCloseTo(contrast("#686868", "#ECECE9"), 2);
    expect(contrast("oklch(0.2442 0.0108 176.21 / 0.08)", "#FFFFFF")).toBeCloseTo(contrast("#1B222014", "#FFFFFF"), 2);
  });

  it("lays a translucent foreground over its ground before it measures", () => {
    expect(contrast("rgba(0, 0, 0, 0.5)", "#FFFFFF")).toBeCloseTo(contrast("#7F7F7F", "#FFFFFF"), 1);
    expect(contrast("#00000080", "#FFFFFF")).toBeCloseTo(contrast("#7F7F7F", "#FFFFFF"), 1);
  });

  it("measures on a translucent ground laid over what it sits on, wash on wash", () => {
    // `changed-text` on `changed-wash-strong`, over `changed-wash`, over the card, light and dark.
    expect(contrast("#8A5300", over("#E7A66029", over("#E7A6600F", "#FFFFFF")))).toBeCloseTo(5.46, 1);
    expect(contrast("#E7A660", over("#E7A66029", over("#E7A6600F", "#232323")))).toBeCloseTo(4.84, 1);
    // Dark `focus` on Supported's wash.
    expect(contrast("#2A8BD0", over("#46EDD51F", "#232323"))).toBeCloseTo(3.18, 1);
  });

  it("refuses a see-through ground: it isn't a number until it is laid over something", () => {
    expect(() => contrast("#000000", "rgba(255, 255, 255, 0.5)")).toThrow(/opaque ground/);
  });
});

describe("parse()", () => {
  it("reads every way the tokens write a colour", () => {
    expect(parse("#FF0000")).toEqual({ r: 1, g: 0, b: 0, a: 1 });
    expect(parse("#FF000000")).toEqual({ r: 1, g: 0, b: 0, a: 0 });
    expect(parse("rgba(255, 0, 0, 0.5)")).toEqual({ r: 1, g: 0, b: 0, a: 0.5 });
    expect(parse("rgb(255, 0, 0)")).toEqual({ r: 1, g: 0, b: 0, a: 1 });
    expect(parse("transparent").a).toBe(0);
    expect(() => parse("red")).toThrow(/Not a colour/);
  });
});

describe("hueGap()", () => {
  it("measures OKLCH hue the short way round", () => {
    expect(oklch("#1F7AC7").H).toBeCloseTo(249.5, 0);
    // A map hue at 5° and the failure red at 28°.
    expect(hueGap("#D65078", "#C9372C")).toBeCloseTo(23.7, 0);
    // Across 0°: 5° and 338° are 27° apart.
    expect(hueGap("#D65078", "#C456A9")).toBeCloseTo(27.2, 0);
  });
});
