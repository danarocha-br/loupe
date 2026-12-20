// The label layer's rules (labels.tsx), apart from any drawing: how a value is written, where a
// label goes among others, and the colours every tool draws in, held to their contrast on both
// boards, as `@loupe/ui`'s own tokens are (`src/contrast.test.ts`), and under forced colours,
// where hue is gone, each mark told apart by its pattern in the system's colours. Where the
// labels land as they draw, at every zoom, is `labels.browser.test.tsx`'s.

import { describe, expect, it } from "vitest";
import { contrast } from "../../../src/contrast.fixture.js";
import { COLOR } from "../../../src/tokens.js";
import LABELS_CSS from "./labels.css?inline";
import { CHIP, centred, DOT, estimate, HUES, hueProperties, leaderOf, leaderStart, outside, over, placeLabels, px, type Rect, stacked, trailing, under } from "./labels.js";
import PICK_CSS from "./pick.css?inline";
import RADIUS_CSS from "./radius.css?inline";
import SPACING_CSS from "./spacing.css?inline";
import TEXT_CSS from "./text.css?inline";
import TOOLS_CSS from "./tools.css?inline";

describe("px()", () => {
  it("writes CSS px with no unit, one decimal at most, zeros left off", () => {
    expect([px(120), px(17.5), px(13.333), px(28.04), px(0.04), px(-0.04)]).toEqual(["120", "17.5", "13.3", "28", "0", "0"]);
  });
});

describe("placeLabels()", () => {
  const room = { width: 400, height: 300 };
  const box: Rect = { top: 100, left: 100, width: 120, height: 28 };
  const size = { width: 60, height: 18 };

  it("puts a label at its first place: under the box, centred on it", () => {
    const [placed] = placeLabels([{ size, places: [under(box, size), over(box, size)] }], room);
    expect(placed).toEqual({ rect: { top: 132, left: 130, width: 60, height: 18 } });
  });

  it("says where it sits at a place away from the point it marks, for a leader, and only there", () => {
    const thin: Rect = { top: 100, left: 100, width: 120, height: 4 };
    const [inside, away] = placeLabels(
      [
        { size, places: [centred({ ...thin, height: 40 }, size)] },
        { size, places: [{ ...under(thin, size), away: true }] },
      ],
      room,
    );
    expect(inside?.away).toBeUndefined();
    expect(away?.away).toBe(true);
  });

  it("keeps a label collapsed to a dot at a place away from its point away too, for its leader", () => {
    const thin: Rect = { top: 100, left: 100, width: 120, height: 4 };
    // A place with no slide: taken, the second label has nowhere else to go.
    const place = { ...under(thin, size), away: true as const };
    const fixed = { ...place, from: place.left, to: place.left };
    const [, dot] = placeLabels([{ size, places: [fixed] }, { size, places: [fixed] }], room);
    expect(dot).toMatchObject({ dot: 1, away: true });
  });

  it("passes over a place with no room: over the box at the board's foot", () => {
    const low = { ...box, top: 270 };
    const [placed] = placeLabels([{ size, places: [under(low, size), over(low, size)] }], room);
    expect(placed?.rect.top).toBe(270 - 4 - 18);
  });

  it("slides a label along its edge, nearest first, clear of what is drawn before it, and keeps it in the room", () => {
    const chip: Rect = { top: 132, left: 100, width: 80, height: 20 };
    const [placed] = placeLabels([{ size, places: [under(box, size)] }], room, [chip]);
    expect(placed?.rect).toEqual({ top: 132, left: 182, width: 60, height: 18 });
    // At the board's right edge, it slides back into it.
    const edge = { ...box, left: 380 };
    expect(placeLabels([{ size, places: [under(edge, size)] }], room)[0]?.rect.left).toBe(340);
  });

  it("collapses a label with no place left to a numbered dot at its first place, numbered in order", () => {
    const narrow: Rect = { top: 100, left: 100, width: 20, height: 20 };
    const blocked: Rect = { top: 60, left: 0, width: 400, height: 80 };
    const labels = [under(narrow, size), over(narrow, size)];
    const [first, second] = placeLabels(
      [
        { size, places: labels },
        { size, places: labels },
      ],
      room,
      [blocked],
    );
    // Centred where its pill would have been, under the box.
    expect(first).toEqual({ rect: { top: 124 + 9 - DOT / 2, left: 110 - DOT / 2, width: DOT, height: DOT }, dot: 1 });
    expect(second?.dot).toBe(2);
  });

  it("keeps two labels apart: the second slides off the first", () => {
    const [a, b] = placeLabels(
      [
        { size, places: [under(box, size)] },
        { size, places: [under(box, size)] },
      ],
      room,
    );
    expect(a?.rect.left).toBe(130);
    expect(b?.rect.left).toBe(130 + 64);
  });

  it("offers each tool's places: in a band, beside a line, outside a corner", () => {
    expect(centred({ top: 0, left: 0, width: 100, height: 10 }, size)).toMatchObject({ top: -4, left: 20, slide: "x" });
    expect(centred({ top: 0, left: 0, width: 10, height: 100 }, size)).toMatchObject({ top: 41, slide: "y" });
    expect(trailing({ top: 10, left: 10, width: 50, height: 20 }, size)).toMatchObject({ top: 11, left: 64, slide: "y" });
    expect(outside(box, "top-right", size)).toMatchObject({ top: 78, left: 190 });
    expect(outside(box, "bottom-left", size)).toMatchObject({ top: 132, left: 70 });
  });

  it("stacks lines under a box, the first where Bounds' pill is, and over it, none of them sliding", () => {
    const first = under(box, size);
    expect(stacked(box, size, 0)).toEqual({ ...first, from: first.left, to: first.left });
    expect(stacked(box, size, 1).top).toBe(first.top + size.height + 4);
    expect(stacked(box, size, -1).top).toBe(over(box, size).top);
  });

  it("estimates a pill by its words before it is measured", () => {
    expect(estimate("120 × 28")).toEqual({ width: 67, height: 18 });
  });
});

describe("leaderStart()", () => {
  it("starts in the middle of a band's thickness, level with the pill as far as the band goes", () => {
    const across: Rect = { top: 100, left: 100, width: 200, height: 10 };
    expect(leaderStart(across, { top: 130, left: 120, width: 40, height: 18 })).toEqual({ top: 105, left: 140 });
    expect(leaderStart(across, { top: 130, left: 400, width: 40, height: 18 })).toEqual({ top: 105, left: 300 });
    const down: Rect = { top: 100, left: 100, width: 10, height: 60 };
    expect(leaderStart(down, { top: 180, left: 90, width: 40, height: 18 })).toEqual({ top: 160, left: 105 });
  });
});

describe("leaderOf()", () => {
  const pill: Rect = { top: 50, left: 100, width: 40, height: 18 };

  it("runs from the point a label marks to the nearest point of its pill", () => {
    expect(leaderOf({ top: 80, left: 120 }, pill)).toEqual({ top: 80, left: 120, length: 12, angle: -Math.PI / 2 });
    const aside = leaderOf({ top: 59, left: 90 }, pill);
    expect([aside?.length, aside?.angle]).toEqual([10, 0]);
  });

  it("draws none where the pill holds the point, or sits a pixel from it", () => {
    expect(leaderOf({ top: 55, left: 110 }, pill)).toBeUndefined();
    expect(leaderOf({ top: 69, left: 110 }, pill)).toBeUndefined();
  });
});

describe("the colours", () => {
  const grounds = (theme: "light" | "dark") => [COLOR[theme].card, COLOR[theme].ground] as string[];

  it.each(["light", "dark"] as const)("writes every pill's words at 4.5:1 or more on its tint, %s", (theme) => {
    for (const [hue, shades] of Object.entries(HUES)) expect([hue, contrast(shades[theme].ink, shades[theme].tint)]).toEqual([hue, expect.toSatisfy((ratio: number) => ratio >= 4.5)]);
  });

  it.each(["light", "dark"] as const)("strokes every tool's line at 3:1 or more on both boards' grounds, %s", (theme) => {
    for (const [hue, shades] of Object.entries(HUES)) {
      for (const ground of grounds(theme)) expect([hue, ground, contrast(shades[theme].line, ground)]).toEqual([hue, ground, expect.toSatisfy((ratio: number) => ratio >= 3)]);
    }
  });

  it("writes the name chip at 4.5:1 or more, on both boards", () => {
    expect(contrast(CHIP.ink, CHIP.ground)).toBeGreaterThanOrEqual(4.5);
  });

  it("gives a board its own theme's shades, the pick's outline among them, and the one chip", () => {
    expect(hueProperties("light")).toMatchObject({ "--hue-bounds-line": "oklch(0.5105 0.1692 256.16)", "--hue-text-ink": HUES.text.light.ink, "--chip-ground": "oklch(0.5105 0.1692 256.16)", "--chip-ink": "oklch(1 0 0)" });
    expect(hueProperties("dark")).toMatchObject({ "--hue-bounds-line": "oklch(0.6571 0.152 250.67)", "--hue-text-ink": HUES.text.dark.ink, "--chip-ground": "oklch(0.5105 0.1692 256.16)" });
  });
});

/** The rules of a stylesheet's `@media (forced-colors: active)` blocks, by selector: each rule's declarations as written. */
function forcedRules(css: string): Map<string, string> {
  const rules = new Map<string, string>();
  const media = "@media (forced-colors: active)";
  for (let start = css.indexOf(media); start >= 0; start = css.indexOf(media, start + media.length)) {
    const open = css.indexOf("{", start);
    let depth = 0;
    let end = open;
    for (let at = open; at < css.length; at++) {
      if (css[at] === "{") depth++;
      else if (css[at] === "}" && --depth === 0) {
        end = at;
        break;
      }
    }
    for (const [, selector, declarations] of css.slice(open + 1, end).matchAll(/([^{}]+)\{([^{}]*)\}/g)) rules.set((selector as string).trim(), (declarations as string).replace(/\s+/g, " ").trim());
  }
  return rules;
}

describe("under forced colours", () => {
  const all = new Map([...[PICK_CSS, TEXT_CSS, RADIUS_CSS, TOOLS_CSS, LABELS_CSS].flatMap((css) => [...forcedRules(css)])]);
  const rule = (selector: string) => all.get(selector) ?? "";

  it("draws every mark in the system's colours, never a tool's hue", () => {
    for (const [selector, declarations] of all) expect([selector, declarations]).not.toEqual([selector, expect.stringContaining("var(--hue-")]);
    for (const selector of [".wb-pick-outline", ".wb-text-line", ".wb-text-baseline", ".wb-radius-arc", ".wb-label", ".wb-bounds-guide"]) expect([selector, rule(selector)]).toEqual([selector, expect.stringContaining("forced-color-adjust: none")]);
  });

  it("tells each mark apart by its pattern: the outlines dashed and solid, Text's bands hatched across, Radius' arcs dotted", () => {
    expect(rule(".wb-pick-outline")).toContain("border-style: dashed");
    expect(rule('.wb-pick-outline[data-look="pinned"]')).toContain("border-style: solid");
    expect(rule(".wb-text-line")).toMatch(/repeating-linear-gradient\(to bottom, GrayText/);
    expect(rule(".wb-text-baseline")).toContain("background: CanvasText");
    expect(rule(".wb-radius-arc")).toMatch(/border-color: CanvasText; border-style: dotted/);
    expect(rule(".wb-label")).toMatch(/border-color: CanvasText; background: Canvas; color: CanvasText/);
  });
});
