import { describe, expect, it } from "vitest";
import { labelPlace, labelSize } from "./highlight.js";

describe("the selected Instance's tag on the page", () => {
  const ring = { top: 200, left: 300, width: 120, height: 32, label: "Button" };
  const page = 1280;

  it("says the Instance's rendered size, which follows its name in the tag", () => {
    expect(labelSize({ ...ring, width: 119.6 })).toBe("120 × 32");
  });

  it("starts over the outline's top left corner, where the pick tag stood, goes under it near the window's top, and ends at its right where it would run off the right edge", () => {
    expect(labelPlace(ring, page)).toEqual({ below: false, end: false });
    expect(labelPlace({ ...ring, top: 10 }, page)).toEqual({ below: true, end: false });
    // The tag is 20px: it needs 28.5px above the Instance (3 to the outline, 3.5 to the corners' edge, 2 off them), and goes under it with less than 31.
    expect(labelPlace({ ...ring, top: 30 }, page).below).toBe(true);
    expect(labelPlace({ ...ring, top: 31 }, page).below).toBe(false);
    // A 32px button 4px from the page's right edge: starting at its left, "Button 32 × 32" would run off it.
    expect(labelPlace({ ...ring, left: page - 36, width: 32 }, page)).toEqual({ below: false, end: true });
    // At the page's left it keeps the left: nothing runs off.
    expect(labelPlace({ ...ring, left: 4, width: 32 }, page)).toEqual({ below: false, end: false });
  });
});
