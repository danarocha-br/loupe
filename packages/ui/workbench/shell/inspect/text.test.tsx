// @vitest-environment jsdom
// Text (text.tsx), as a reader uses it: T on a board turns it on; a part with text of its own,
// pinned or pointed at, gets a band and a baseline a line and one `size/line · weight` pill, the
// tracking where it isn't zero; a part with none, its outline and chip alone. A pinned pill adds
// the type role its trace finds. jsdom lays nothing out and has no cascade: the lines and the
// type are given by hand (`measures.fixture.tsx`); where Chromium lays them, at every zoom, is
// `measures.browser.test.tsx`'s.

import { userEvent } from "@testing-library/user-event";
import axe from "axe-core";
import { afterEach, describe, expect, it } from "vitest";
import { component, darkBoard, dialog, draw, keys, labels, lightBoard, lines, marks, pin, status, styles } from "./measures.fixture.js";
import { type PillWords, type Reading, segmentsText } from "./rows.js";
import { textWords, typeTokens } from "./text.js";
import type { TracedValue } from "./trace.js";

const TYPE = { "font-size": "13px", "line-height": "18px", "font-weight": "500", "letter-spacing": "normal" };

describe("Text", () => {
  it("comes on by T, and says so", async () => {
    draw();
    await keys("t");
    expect(status().textContent).toBe("Text");
  });

  it("draws a part's own text: a band and a baseline a line, and its type's pill", async () => {
    styles.Go = TYPE;
    lines.Go = [new DOMRect(104, 105, 20, 15), new DOMRect(104, 125, 16, 15)];
    draw();
    await pin("Go");
    await keys("t");
    expect(marks(lightBoard(), ".wb-text-line")).toHaveLength(2);
    expect(marks(lightBoard(), ".wb-text-baseline")).toHaveLength(2);
    // A line's band is its line height, centred on its text.
    const band = marks(lightBoard(), ".wb-text-line")[0] as HTMLElement;
    expect([band.style.top, band.style.height]).toEqual([`${105 + 7.5 - 9}px`, "18px"]);
    expect(labels(lightBoard())).toEqual(["13/18 · 500"]);
    // The other board draws its outline alone.
    expect(marks(darkBoard(), ".wb-text-line")).toHaveLength(0);
    expect(labels(darkBoard())).toEqual([]);
  });

  it("draws the part under the cursor while none is pinned, its value alone", async () => {
    styles.Go = TYPE;
    lines.Go = [new DOMRect(104, 105, 20, 15)];
    draw();
    await keys("t");
    await userEvent.hover(component(lightBoard()).getByRole("button", { name: "Go" }));
    expect(marks(lightBoard(), ".wb-pick-outline").map((outline) => outline.dataset.look)).toEqual(["pointed"]);
    expect(marks(lightBoard(), ".wb-text-line")).toHaveLength(1);
    expect(labels(lightBoard())).toEqual(["13/18 · 500"]);
  });

  it("writes a normal line height as the height its line is drawn at", async () => {
    styles.Go = { ...TYPE, "line-height": "normal" };
    lines.Go = [new DOMRect(104, 105, 20, 15)];
    draw();
    await pin("Go");
    await keys("t");
    expect(labels(lightBoard())).toEqual(["13/15 · 500"]);
  });

  it("joins a line's fragments into one band", async () => {
    styles.Go = TYPE;
    lines.Go = [new DOMRect(104, 105, 10, 15), new DOMRect(114, 106, 10, 14)];
    draw();
    await pin("Go");
    await keys("t");
    expect(marks(lightBoard(), ".wb-text-line")).toHaveLength(1);
  });

  it("leaves a part with no text of its own to its outline and chip", async () => {
    draw();
    // The Collapsible, under the cursor as the view opens: its text is its trigger's and its button's.
    await keys("t");
    expect(marks(lightBoard(), ".wb-pick-outline")).toHaveLength(1);
    expect(marks(lightBoard(), ".wb-pick-chip")).toHaveLength(1);
    expect(marks(lightBoard(), ".wb-text-line")).toHaveLength(0);
    expect(labels(lightBoard())).toEqual([]);
  });

  it("has nothing for axe to object to, drawn on a pinned part", async () => {
    styles.Go = TYPE;
    lines.Go = [new DOMRect(104, 105, 20, 15)];
    draw();
    await pin("Go");
    await keys("t");
    expect(labels(lightBoard())).toHaveLength(1);
    const results = await axe.run(dialog(), { rules: { "color-contrast": { enabled: false } } });
    expect(results.violations).toEqual([]);
  });
});

describe("textWords()", () => {
  const made: HTMLElement[] = [];
  afterEach(() => {
    for (const span of made.splice(0)) span.remove();
  });
  const element = (style: Record<string, string>) => {
    const span = document.createElement("span");
    Object.assign(span.style, style);
    document.body.append(span);
    made.push(span);
    return span;
  };

  it("writes size / line height · weight, in px with no unit", () => {
    expect(textWords(element({ fontSize: "15px", lineHeight: "21.25px", fontWeight: "500" }))).toBe("15/21.3 · 500");
  });

  it("adds the tracking where it isn't zero", () => {
    expect(textWords(element({ fontSize: "13px", lineHeight: "18px", fontWeight: "400", letterSpacing: "0.5px" }))).toBe("13/18 · 400 · tracking 0.5");
    expect(textWords(element({ fontSize: "13px", lineHeight: "18px", fontWeight: "400", letterSpacing: "0px" }))).toBe("13/18 · 400");
  });
});

describe("typeTokens()", () => {
  /** What the pill adds, its words in one line. */
  const pill = (tokens: PillWords | undefined) => tokens && { words: segmentsText(tokens.segments), literal: tokens.literal };
  const reading = (values: readonly TracedValue[]): Reading => ({ trace: { values, tokens: {}, animating: false }, explained: [] });

  it("names the type role a size is written in, by its code name", () => {
    const size: TracedValue = { property: "font-size", value: "12px", tokens: ["loupe-px", "font-control"], formula: { terms: [{ token: "loupe-px", times: 12 }], constant: 0 }, literal: false };
    expect(pill(typeTokens(reading([size])))).toEqual({ words: "control", literal: false });
  });

  it("says what writes a size no role does, and a literal as one", () => {
    const formula: TracedValue = { property: "font-size", value: "12px", tokens: ["loupe-px"], formula: { terms: [{ token: "loupe-px", times: 12 }], constant: 0 }, literal: false };
    expect(pill(typeTokens(reading([formula])))).toEqual({ words: "size(12)", literal: false });
    expect(pill(typeTokens(reading([{ property: "font-size", value: "12px", tokens: [], literal: true }])))).toEqual({ words: "literal", literal: true });
    expect(typeTokens(reading([]))).toBeUndefined();
  });
});
