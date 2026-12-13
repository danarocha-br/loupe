// Spacing's geometry (spacing.tsx), apart from any drawing: the bands round a part, a value on each
// side that isn't zero, the gaps between its children as a flex row, a wrapped flex, a column and
// a grid lay them out, which sides and gaps share a pill, and where each goes. What Chromium lays
// out and draws is `spacing.browser.test.tsx`'s; the tool in the view, `spacing.view.test.tsx`'s.

import { describe, expect, it } from "vitest";
import type { Rect } from "./labels.js";
import type { Reading } from "./rows.js";
import { away, type BandSide, type BoxModel, boxBands, type Gap, gapBands, propertyOf, spacingLabels } from "./spacing.js";
import type { TracedValue } from "./trace.js";

const NONE = { top: 0, right: 0, bottom: 0, left: 0 };
const model = (over: Partial<BoxModel>): BoxModel => ({ margin: NONE, border: NONE, padding: NONE, ...over });
const box: Rect = { top: 100, left: 100, width: 120, height: 40 };

describe("boxBands()", () => {
  it("draws each side that isn't zero, padding inside the border, margin outside the box, and the content left", () => {
    const { sides, content } = boxBands(box, model({ padding: { top: 0, right: 10, bottom: 0, left: 10 }, border: { top: 1, right: 1, bottom: 1, left: 1 }, margin: { top: 4, right: 0, bottom: 0, left: 0 } }), 1);
    expect(sides.map(({ band, side, value }) => `${band}-${side} ${value}`)).toEqual(["padding-right 10", "padding-left 10", "border-top 1", "border-right 1", "border-bottom 1", "border-left 1", "margin-top 4"]);
    const at = (band: string, side: string) => sides.find((each) => each.band === band && each.side === side)?.rect;
    expect(at("padding", "left")).toEqual({ top: 101, left: 101, width: 10, height: 38 });
    expect(at("padding", "right")).toEqual({ top: 101, left: 209, width: 10, height: 38 });
    // Top and bottom run across the ring; left and right between them.
    expect(at("border", "top")).toEqual({ top: 100, left: 100, width: 120, height: 1 });
    expect(at("border", "left")).toEqual({ top: 101, left: 100, width: 1, height: 38 });
    expect(at("margin", "top")).toEqual({ top: 96, left: 100, width: 120, height: 4 });
    expect(content).toEqual({ top: 101, left: 111, width: 98, height: 38 });
  });

  it("magnifies each band with the component, its value still the component's own px", () => {
    const { sides, content } = boxBands({ top: 0, left: 0, width: 240, height: 80 }, model({ padding: { top: 4, right: 4, bottom: 4, left: 4 } }), 2);
    expect(sides[0]).toEqual({ band: "padding", side: "top", rect: { top: 0, left: 0, width: 240, height: 8 }, value: 4 });
    expect(content).toEqual({ top: 8, left: 8, width: 224, height: 64 });
  });

  it("labels a negative margin and draws no band for it", () => {
    const { sides } = boxBands(box, model({ margin: { top: -4, right: 0, bottom: 0, left: 0 } }), 1);
    expect(sides).toEqual([{ band: "margin", side: "top", rect: { top: 100, left: 100, width: 120, height: 0 }, value: -4 }]);
  });

  it("names each side's property as the trace reads it", () => {
    expect([propertyOf("padding", "top"), propertyOf("margin", "left"), propertyOf("border", "bottom")]).toEqual(["padding-top", "margin-left", "border-bottom-width"]);
  });
});

describe("gapBands()", () => {
  const content: Rect = { top: 0, left: 0, width: 300, height: 100 };
  const item = (left: number, top: number, width = 50, height = 20): Rect => ({ top, left, width, height });

  it("draws a flex row's gaps between its items, across the line's height", () => {
    const gaps = gapBands(content, [item(0, 10), item(60, 0, 50, 40), item(120, 10)], { kind: "flex", across: true, rowGap: 0, columnGap: 10 }, 1);
    expect(gaps).toEqual([
      { rect: { top: 0, left: 50, width: 10, height: 40 }, property: "column-gap", value: 10 },
      { rect: { top: 0, left: 110, width: 10, height: 40 }, property: "column-gap", value: 10 },
    ]);
  });

  it("draws a wrapped row's gaps on each line, and its row gap between the lines, across the content", () => {
    const gaps = gapBands(content, [item(0, 0), item(60, 0), item(0, 30)], { kind: "flex", across: true, rowGap: 10, columnGap: 10 }, 1);
    expect(gaps).toEqual([
      { rect: { top: 0, left: 50, width: 10, height: 20 }, property: "column-gap", value: 10 },
      { rect: { top: 20, left: 0, width: 300, height: 10 }, property: "row-gap", value: 10 },
    ]);
  });

  it("draws a column's gaps down it, by its row gap", () => {
    const gaps = gapBands(content, [item(0, 0), item(0, 26)], { kind: "flex", across: false, rowGap: 6, columnGap: 0 }, 1);
    expect(gaps).toEqual([{ rect: { top: 20, left: 0, width: 50, height: 6 }, property: "row-gap", value: 6 }]);
  });

  it("draws a gap the gap's size, centred, where the line spreads its items further apart", () => {
    const [gap] = gapBands(content, [item(0, 0), item(250, 0)], { kind: "flex", across: true, rowGap: 0, columnGap: 8 }, 2);
    expect(gap?.rect).toEqual({ top: 0, left: 142, width: 16, height: 20 });
    expect(gap?.value).toBe(8);
  });

  it("draws a grid's gaps across its content, between its columns and between its rows", () => {
    const gaps = gapBands(content, [item(0, 0), item(60, 0), item(0, 30), item(60, 30)], { kind: "grid", across: true, rowGap: 10, columnGap: 10 }, 1);
    expect(gaps).toEqual([
      { rect: { top: 0, left: 50, width: 10, height: 100 }, property: "column-gap", value: 10 },
      { rect: { top: 20, left: 0, width: 300, height: 10 }, property: "row-gap", value: 10 },
    ]);
  });

  it("draws nothing for one item, a gap of zero, or items that touch", () => {
    const flow = { kind: "flex", across: true, rowGap: 0, columnGap: 10 } as const;
    expect(gapBands(content, [item(0, 0)], flow, 1)).toEqual([]);
    expect(gapBands(content, [item(0, 0), item(60, 0)], { ...flow, columnGap: 0 }, 1)).toEqual([]);
    expect(gapBands(content, [item(0, 0), item(50, 0)], flow, 1)).toEqual([]);
  });
});

describe("the labels", () => {
  const size = { width: 28, height: 18 };
  const even = (value: number) => ({ top: value, right: value, bottom: value, left: value });
  const words = (sides: readonly BandSide[], reading?: Reading) => spacingLabels(box, sides, [], reading).map(({ text, properties }) => `${text} ${properties?.join(" ")}`);

  it("share one, under the part, between opposite sides alike", () => {
    const [inline, ...none] = spacingLabels(box, boxBands(box, model({ padding: { top: 0, right: 12.5, bottom: 0, left: 12.5 } }), 1).sides, []);
    expect(none).toEqual([]);
    expect(inline).toMatchObject({ id: "padding-inline", hue: "padding", text: "↔ 12.5", properties: ["padding-right", "padding-left"] });
    expect(inline?.anchor).toBeUndefined();
    // 4px under the box, centred on it, and held there.
    expect(inline?.places(size)[0]).toEqual({ top: 144, left: 146, slide: "x", from: 146, to: 146 });
  });

  it("say each axis by its arrow, and all four sides alike in one", () => {
    expect(words(boxBands(box, model({ padding: { top: 8, right: 16, bottom: 8, left: 16 } }), 1).sides)).toEqual(["↕ 8 padding-top padding-bottom", "↔ 16 padding-right padding-left"]);
    expect(words(boxBands(box, model({ padding: even(14), margin: even(6) }), 1).sides)).toEqual([
      "↕↔ 14 padding-top padding-right padding-bottom padding-left",
      "↕↔ 6 margin-top margin-right margin-bottom margin-left",
    ]);
  });

  it("keep one each for sides that differ, after the joined ones, anchored to their bands", () => {
    const { sides } = boxBands(box, model({ padding: { top: 14, right: 14, bottom: 12, left: 14 } }), 1);
    expect(words(sides)).toEqual(["↔ 14 padding-right padding-left", "14 padding-top", "12 padding-bottom"]);
    expect(spacingLabels(box, sides, [])[1]?.anchor).toEqual(sides.find(({ side }) => side === "top")?.rect);
  });

  it("keep sides apart whose values are equal but their tokens aren't", () => {
    const value = (property: string, token: string): TracedValue => ({ property, value: "16px", tokens: [token], formula: { terms: [{ token, times: 1 }], constant: 0 }, literal: false });
    const reading = (right: string): Reading => ({ trace: { values: [value("padding-left", "space-3xl"), value("padding-right", right)], tokens: {}, animating: false }, explained: [] });
    const { sides } = boxBands(box, model({ padding: { top: 0, right: 16, bottom: 0, left: 16 } }), 1);
    expect(words(sides, reading("space-3xl"))).toEqual(["↔ 16 padding-right padding-left"]);
    expect(words(sides, reading("size-icon"))).toEqual(["16 padding-right", "16 padding-left"]);
  });

  it("centre a lone side's pill in a band that holds it, else put it away on a leader, a left or right one under the part first", () => {
    const wide = spacingLabels(box, boxBands(box, model({ padding: { top: 24, right: 0, bottom: 0, left: 0 } }), 2).sides, [])[0];
    expect(wide?.places(size).slice(0, 2).map((place) => [place.top, place.left])).toEqual([
      [115, 146],
      [100 - 8 - 18, 146],
    ]);
    const { sides } = boxBands(box, model({ padding: { top: 0, right: 0, bottom: 0, left: 4 } }), 1);
    const thin = spacingLabels(box, sides, [])[0]?.places(size) ?? [];
    expect(thin[0]).toMatchObject({ top: 144, away: true });
    expect(thin.at(-1)).toEqual(away((sides[0] as BandSide).rect, "left", size));
  });

  it("give a property's gaps one, anchored to the lowest of them", () => {
    const gap = (top: number): Gap => ({ rect: { top, left: 100, width: 120, height: 6 }, property: "row-gap", value: 6 });
    const labels = spacingLabels(box, [], [gap(110), gap(130), gap(120), { rect: { top: 100, left: 150, width: 10, height: 40 }, property: "column-gap", value: 4 }]);
    expect(labels.map(({ id, hue, text, properties, anchor }) => ({ id, hue, text, properties, anchor }))).toEqual([
      { id: "row-gap", hue: "gap", text: "6", properties: ["row-gap"], anchor: gap(130).rect },
      { id: "column-gap", hue: "gap", text: "4", properties: ["column-gap"], anchor: { top: 100, left: 150, width: 10, height: 40 } },
    ]);
  });
});

describe("away()", () => {
  const band: Rect = { top: 100, left: 100, width: 20, height: 4 };
  const size = { width: 28, height: 18 };

  it("puts a pill outward from its side, past a leader, sliding along the band", () => {
    expect(away(band, "top", size)).toEqual({ top: 74, left: 96, slide: "x", from: 73, to: 119, away: true });
    expect(away(band, "bottom", size)).toMatchObject({ top: 112, slide: "x" });
    expect(away(band, "left", size)).toEqual({ top: 93, left: 64, slide: "y", from: 83, to: 103, away: true });
    expect(away(band, "right", size)).toMatchObject({ left: 128, slide: "y" });
  });
});
