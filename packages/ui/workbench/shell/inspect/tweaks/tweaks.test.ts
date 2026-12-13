// Tweak mode's values (`editable.ts`) and a frame's tweaks (`state.ts`): which token values a row
// edits and what they were, what the host is set to, and how a value changed again, changed back
// or reset is kept, per frame.

import { afterEach, describe, expect, it } from "vitest";
import { DURATION, EASE, font, HEIGHT, OPACITY, SPACE, TYPE } from "../../../../src/tokens.js";
import { editableOf, hostValues, isCurve, isEditable, shownNumber } from "./editable.js";
import { changesOf, forgetTweaks, resetAll, resetTweak, setSwapTweak, setTweak, swapKey, tweaksOf } from "./state.js";

describe("the values Tweak mode edits", () => {
  it("edits the theme-free scales by their step in tokens.ts", () => {
    expect(editableOf("space-lg", "padding")).toMatchObject({ token: "space-lg", from: SPACE.lg, label: "space-lg", unit: "px", min: 0 });
    expect(editableOf("height-md", "height")).toMatchObject({ from: HEIGHT.md, unit: "px" });
    expect(editableOf("radius-2xl", "border-radius")).toMatchObject({ from: 14 });
    expect(editableOf("opacity-hidden", "opacity")).toMatchObject({ from: OPACITY.hidden, unit: "", max: 1, step: 0.05 });
  });

  it("edits a type role's size, line height and weight by the row that draws each, its family read-only", () => {
    expect(editableOf("font-body-strong", "font-size")).toMatchObject({ field: "size", from: TYPE.bodyStrong.size, label: "body-strong size", unit: "px" });
    expect(editableOf("font-control", "line-height")).toMatchObject({ field: "lineHeight", from: TYPE.control.lineHeight, label: "control line height" });
    expect(editableOf("font-control", "font-weight")).toMatchObject({ field: "weight", from: 500, label: "control weight", min: 100, max: 900, step: 100 });
    expect(editableOf("font-control", "font-family")).toBeUndefined();
  });

  it("takes a curve as a token writes one, never a wide keyword or a var()", () => {
    for (const curve of ["ease-out", " linear ", "cubic-bezier(0.3, 0, 0, 1)", "steps(4, end)", "linear(0, 0.5 40%, 1)", "step-start"]) expect(isCurve(curve)).toBe(true);
    for (const text of ["", "inherit", "initial", "unset", "revert", "var(--ease-in)", "cubic-bezier(var(--a), 0, 0, 1)", "ease-out, ease-in", "bounce"]) expect(isCurve(text)).toBe(false);
  });

  it("edits motion's tokens (T5): a duration's ms by its step, a curve as tokens.ts writes it", () => {
    expect(editableOf("duration-hover", "transition-duration")).toMatchObject({ kind: "number", token: "duration-hover", from: DURATION.hover, label: "duration-hover", unit: "ms", min: 0, step: 10 });
    expect(editableOf("ease-drawer", "transition-timing-function")).toEqual({ kind: "curve", token: "ease-drawer", from: EASE.drawer, label: "ease-drawer" });
    expect(editableOf("ease-in-out", "transition-timing-function")).toMatchObject({ from: EASE["in-out"] });
    expect(editableOf("ease-nope", "transition-timing-function")).toBeUndefined();
    expect(hostValues([
      { token: "duration-hover", to: 480 },
      { token: "ease-out", to: "cubic-bezier(0.3, 0, 0, 1)" },
      // A curve's text on a number's token, or a number on a curve's, sets nothing.
      { token: "duration-fold", to: "ease-in" },
      { token: "ease-in", to: 3 },
    ], "light")).toEqual({ "--duration-hover": "480ms", "--ease-out": "cubic-bezier(0.3, 0, 0, 1)" });
  });

  it("leaves the text unit and a pattern's own tokens alone; colours and shadows are themed.ts's", () => {
    for (const token of ["duration-map", "loupe-px", "map-hue-2", "page-ink", "space-nope", "font-nope"]) {
      expect(isEditable(token), token).toBe(false);
    }
    expect(isEditable("font-control")).toBe(true);
    expect(isEditable("space-lg")).toBe(true);
    for (const token of ["duration-hover", "ease-out"]) expect(isEditable(token), token).toBe(true);
    for (const token of ["ink", "well", "lift-card"]) expect(isEditable(token), token).toBe(true);
    expect(editableOf("well", "background-color")).toBeUndefined();
  });

  it("sets each on the host as the surface declares it: a step in its unit, a type role as its font shorthand", () => {
    expect(
      hostValues([
        { token: "space-lg", to: 12 },
        { token: "opacity-hidden", to: 0.45000000000000007 },
        { token: "font-control", field: "size", to: 14 },
        { token: "font-control", field: "weight", to: 600 },
        { token: "ink", to: 3 },
      ], "light"),
    ).toEqual({
      "--space-lg": "12px",
      "--opacity-hidden": "0.45",
      "--font-control": font({ ...TYPE.control, size: 14, weight: 600 }),
    });
    expect(shownNumber(0.1 + 0.2)).toBe("0.3");
  });
});

describe("a frame's tweaks", () => {
  afterEach(forgetTweaks);
  const part = { name: "Button", theme: "light" as const, path: [0] };

  it("counts a curve typed again in other spacing as no tweak, and keeps one that differs", () => {
    setTweak("button/variants", { token: "ease-out", from: "cubic-bezier(0.2, 0.8, 0.2, 1)", to: "cubic-bezier(0.2,0.8,0.2,1)", part });
    expect(tweaksOf("button/variants")).toEqual([]);
    setTweak("button/variants", { token: "ease-out", from: "cubic-bezier(0.2, 0.8, 0.2, 1)", to: "cubic-bezier(0.3, 0, 0, 1)", part });
    expect(tweaksOf("button/variants").map(({ record }) => record.to)).toEqual(["cubic-bezier(0.3, 0, 0, 1)"]);
    setTweak("button/variants", { token: "ease-out", from: "cubic-bezier(0.3, 0, 0, 1)", to: " cubic-bezier( 0.2,0.8, 0.2,1 )", part });
    expect(tweaksOf("button/variants")).toEqual([]);
    // A shadow's spaces part its values: two shadows alike but for them are two values.
    setTweak("button/variants", { token: "shadow-sm", from: "0 1px 2px black", to: "01px 2px black", part });
    expect(tweaksOf("button/variants")).toHaveLength(1);
  });

  it("keeps one tweak per value, changed again from where it began, and none once changed back", () => {
    setTweak("button/variants", { token: "space-lg", from: 10, to: 12, part, alsoMoves: 3 });
    setTweak("button/variants", { token: "font-control", field: "size", from: 12, to: 13, part });
    setTweak("button/variants", { token: "space-lg", from: 12, to: 14, part: { ...part, name: "Other" } });
    expect(tweaksOf("button/variants").map((tweak) => [tweak.key, tweak.record.from, tweak.record.to, tweak.part.name])).toEqual([
      ["space-lg", 10, 14, "Button"],
      ["font-control.size", 12, 13, "Button"],
    ]);
    expect(tweaksOf("button/variants")[0]?.record).toEqual({ kind: "token-value", target: "space-lg", theme: null, from: 10, to: 14, alsoMoves: 3 });
    expect(changesOf(tweaksOf("button/variants"))).toEqual([
      { token: "space-lg", field: undefined, theme: null, to: 14 },
      { token: "font-control", field: "size", theme: null, to: 13 },
    ]);
    setTweak("button/variants", { token: "space-lg", from: 14, to: 10, part });
    expect(tweaksOf("button/variants").map((tweak) => tweak.key)).toEqual(["font-control.size"]);
  });

  it("keeps each frame's apart, and resets one or all", () => {
    setTweak("button/variants", { token: "space-lg", from: 10, to: 12, part });
    setTweak("button/variants", { token: "radius-md", from: 8, to: 9, part });
    setTweak("chip/states", { token: "space-lg", from: 10, to: 11, part });
    resetTweak("button/variants", "space-lg");
    expect(tweaksOf("button/variants").map((tweak) => tweak.key)).toEqual(["radius-md"]);
    resetAll("button/variants");
    expect(tweaksOf("button/variants")).toEqual([]);
    expect(tweaksOf("chip/states")).toHaveLength(1);
  });

  it("keeps one swap per part's row, changed again from where it began and where that is written, and none once swapped back", () => {
    const part = { name: "Button", theme: "light" as const, path: [0, 2] };
    const swap = (to: string, from = "var(--radius-md)") =>
      setSwapTweak("button/variants", { record: { kind: "token-swap", target: "Button", theme: null, property: "border-radius", from, to, file: "packages/ui/src/button/button.css", line: 16 }, part, row: "border-radius" });
    swap("var(--radius-lg)");
    // Read again after the first swap, the row draws radius-lg: what it began as, and where, are kept.
    swap("var(--radius-full)", "var(--radius-lg)");
    expect(tweaksOf("button/variants")).toEqual([
      {
        key: swapKey([0, 2], "border-radius"),
        record: { kind: "token-swap", target: "Button", theme: null, property: "border-radius", from: "var(--radius-md)", to: "var(--radius-full)", file: "packages/ui/src/button/button.css", line: 16 },
        part,
        row: "border-radius",
      },
    ]);
    expect(swapKey([0, 2], "border-radius")).toBe("swap:0.2:border-radius");
    // Another part's same row is a swap of its own.
    setSwapTweak("button/variants", { record: { kind: "token-swap", target: "Button", theme: null, property: "border-radius", from: "var(--radius-md)", to: "var(--radius-sm)" }, part: { ...part, path: [0, 3] }, row: "border-radius" });
    expect(tweaksOf("button/variants")).toHaveLength(2);
    swap("var(--radius-md)");
    expect(tweaksOf("button/variants").map(({ key }) => key)).toEqual(["swap:0.3:border-radius"]);
  });
});
