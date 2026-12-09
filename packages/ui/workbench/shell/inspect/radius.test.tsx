// @vitest-environment jsdom
// Radius (radius.tsx), as a reader uses it: R on a board turns it on; a rounded part, pinned or
// pointed at, gets an arc a rounded corner and one pill where its corners agree, else one a
// corner; a pill radius reads `pill`; a part with no rounded corner, its outline and chip alone.
// jsdom has no cascade: the radii are given by hand (`measures.fixture.tsx`); the arcs Chromium
// draws, at every zoom, are `measures.browser.test.tsx`'s.

import axe from "axe-core";
import { describe, expect, it } from "vitest";
import { userEvent } from "@testing-library/user-event";
import { component, dialog, draw, keys, labels, lightBoard, marks, pin, status, styles } from "./measures.fixture.js";
import { labelWords } from "./labels.js";
import type { Reading } from "./rows.js";
import { CORNERS, cornerProperty, drawnShare, radiusLabels, radiusWords } from "./radius.js";

const ALL = (value: string) => Object.fromEntries(CORNERS.map((corner) => [cornerProperty(corner), value]));
const corners = () => marks(lightBoard(), ".wb-radius-arc").map((arc) => [arc.dataset.corner, arc.style.width, arc.style.height]);

describe("Radius", () => {
  it("comes on by R, and says so", async () => {
    draw();
    await keys("r");
    expect(status().textContent).toBe("Radius");
  });

  it("draws an arc in each corner of a part rounded alike, and one pill", async () => {
    styles.Go = ALL("8px");
    draw();
    await pin("Go");
    await keys("r");
    expect(corners()).toEqual(CORNERS.map((corner) => [corner, "8px", "8px"]));
    expect(labels(lightBoard())).toEqual(["8"]);
  });

  it("gives each rounded corner its own pill where they differ, and a square corner nothing", async () => {
    styles.Go = { ...ALL("0px"), "border-top-left-radius": "8px", "border-top-right-radius": "4px" };
    draw();
    await pin("Go");
    await keys("r");
    expect(corners()).toEqual([
      ["top-left", "8px", "8px"],
      ["top-right", "4px", "4px"],
    ]);
    expect(labels(lightBoard())).toEqual(["8", "4"]);
  });

  it("reads a pill radius as pill, and draws it at half the part's height", async () => {
    styles.Go = ALL("999px");
    draw();
    await pin("Go");
    await keys("r");
    expect(labels(lightBoard())).toEqual(["pill"]);
    expect(corners()[0]).toEqual(["top-left", "14px", "14px"]);
  });

  it("draws the part under the cursor while none is pinned, its value alone", async () => {
    styles.Go = ALL("8px");
    draw();
    await keys("r");
    await userEvent.hover(component(lightBoard()).getByRole("button", { name: "Go" }));
    expect(marks(lightBoard(), ".wb-pick-outline").map((outline) => outline.dataset.look)).toEqual(["pointed"]);
    expect(corners()).toHaveLength(4);
    expect(labels(lightBoard())).toEqual(["8"]);
  });

  it("leaves a part with no rounded corner to its outline and chip", async () => {
    draw();
    await pin("Go");
    await keys("r");
    expect(marks(lightBoard(), ".wb-pick-outline")).toHaveLength(1);
    expect(corners()).toEqual([]);
    expect(labels(lightBoard())).toEqual([]);
  });

  it("has nothing for axe to object to, drawn on a pinned part", async () => {
    styles.Go = ALL("8px");
    draw();
    await pin("Go");
    await keys("r");
    expect(labels(lightBoard())).toHaveLength(1);
    const results = await axe.run(dialog(), { rules: { "color-contrast": { enabled: false } } });
    expect(results.violations).toEqual([]);
  });
});

describe("the radii", () => {
  const box = { top: 100, left: 100, width: 120, height: 28 };
  const round = (x: number, y = x) => ({ x, y });
  const all = (x: number, y = x) => ({ "top-left": round(x, y), "top-right": round(x, y), "bottom-right": round(x, y), "bottom-left": round(x, y) });

  it("writes a radius as drawn, an elliptical one across and down, 999 as pill", () => {
    expect([radiusWords(round(8)), radiusWords(round(8, 4)), radiusWords(round(999)), radiusWords(round(12.25))]).toEqual(["8", "8/4", "pill", "12.3"]);
  });

  it("scales radii too big for their box down together, as CSS does", () => {
    expect(drawnShare(all(8), { width: 120, height: 28 })).toBe(1);
    expect(drawnShare(all(999), { width: 120, height: 28 })).toBeCloseTo(14 / 999);
    expect(drawnShare(all(20), { width: 30, height: 100 })).toBe(0.75);
  });

  it("adds each pill's token once pinned: pill · radius-full where the corners agree, a corner's own where they don't", () => {
    const reading = (values: Record<string, [string, string]>): Reading => ({
      trace: { values: Object.entries(values).map(([property, [value, token]]) => ({ property, value, tokens: [token], literal: false })), tokens: {}, animating: false },
      explained: [],
    });
    const full = reading(Object.fromEntries(CORNERS.map((corner) => [cornerProperty(corner), ["999px", "radius-full"]])));
    expect(radiusLabels(all(999), box).map((label) => labelWords(label, full).text)).toEqual(["pill · radius-full"]);
    const mixed = reading({ "border-top-left-radius": ["8px", "radius-md"], "border-top-right-radius": ["4px", "radius-xs"] });
    const each = radiusLabels({ ...all(0), "top-left": round(8), "top-right": round(4) }, box);
    expect(each.map((label) => labelWords(label, mixed).text)).toEqual(["8 · radius-md", "4 · radius-xs"]);
  });

  it("puts one pill outside the top right corner first, or one outside each rounded corner, naming what each measures", () => {
    const [one] = radiusLabels(all(8), box);
    expect(one?.properties).toEqual(CORNERS.map(cornerProperty));
    expect(one?.places({ width: 20, height: 18 })[0]).toMatchObject({ top: 78, left: 210 });
    const each = radiusLabels({ ...all(0), "bottom-left": round(6), "bottom-right": round(10) }, box);
    expect(each.map((label) => [label.text, label.properties])).toEqual([
      ["10", ["border-bottom-right-radius"]],
      ["6", ["border-bottom-left-radius"]],
    ]);
  });
});
