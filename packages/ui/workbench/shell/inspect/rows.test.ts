// What the Part panel says of a pinned part, and what its pills add (rows.ts), from readings made
// by hand: jsdom has no cascade to trace. The tokens a real trace finds, on a primitive and on a
// pattern at 16px and 20px, are `panel.browser.test.tsx`'s and the patterns' own.

import { describe, expect, it } from "vitest";
import type { Explained } from "./explain/index.js";
import { formulaCss, GROUPS, type PillWords, pillTokens, type Reading, readout, rowCovers, rowsOf, segmentsText, type TokenCell } from "./rows.js";
import type { Formula, TracedValue } from "./trace.js";

/** A traced value: tokens make it a token's, none a literal. */
const value = (property: string, drawn: string, tokens: readonly string[] = [], formula?: Formula): TracedValue => ({ property, value: drawn, tokens, formula, literal: tokens.length === 0 });

/** A literal as the explain layer verified it, in `file` at `line`. */
const written = (property: string, drawn: string, file: string, line: number, equals: readonly string[] = []): Explained => ({
  property,
  value: drawn,
  equals,
  source: { selector: "[data-x]", written: drawn, layer: "primitives", important: false, inherited: false, file, line },
  unclear: null,
});

const reading = (values: readonly TracedValue[], explained: readonly Explained[] = [], tokens: Record<string, string> = {}): Reading => ({ trace: { values, tokens, animating: false }, explained });

const one = (formula: string, times = 1): Formula => ({ terms: [{ token: formula, times }], constant: 0 });

/** The rows, as `property: light | dark → token words` lines. */
function lines(light: Reading, dark: Reading = light, options?: { forced?: boolean; svg?: boolean }) {
  return rowsOf(light, dark, options).flatMap(({ group, rows }) =>
    rows.map((row) => {
      const { token: cell } = row;
      const literal = ({ source, equals, inline, home }: Extract<TokenCell, { kind: "literal" }>) =>
        ["literal", ...(equals.length > 0 ? [`= ${equals.join(", ")}`] : []), home ? `${home.file}:${home.line}` : source ? `${source.file}:${source.line}` : inline ? "inline style" : "source unclear"].join(" ");
      const token = cell.kind === "tokens" ? cell.segments.map((segment) => segment.text).join("") : cell.kind === "literal" ? literal(cell) : cell.kind;
      return `${group} ${row.property}: ${row.light.text}${row.differs ? ` | ${row.dark.text}` : ""} → ${token}`;
    }),
  );
}

/** What a pill adds, its words in one line. */
const pill = (tokens: PillWords | undefined) => tokens && { words: segmentsText(tokens.segments), literal: tokens.literal };

describe("rowsOf()", () => {
  it("groups the values Size, Spacing, Type, Shape, Colour and Motion, in that order", () => {
    const rows = rowsOf(
      reading([
        value("transition-duration", "0.12s", ["duration-hover"]),
        value("color", "rgb(0, 0, 0)", ["ink"]),
        value("border-top-left-radius", "6px", ["radius-md"], one("radius-md")),
        value("font-weight", "500", ["font-control"]),
        value("padding-top", "8px", ["space-md"], one("space-md")),
        value("height", "28px", ["height-md"], one("height-md")),
      ]),
      reading([]),
    );
    expect(rows.map(({ group }) => group)).toEqual(GROUPS);
  });

  it("reads a transition's durations in ms and its curves, each once, with their tokens; no transition is no row", () => {
    const motion = reading([
      value("transition-duration", "0.12s, 0.12s, 0.12s", ["duration-hover"]),
      value("transition-timing-function", "ease-out, ease-out, ease-out", ["ease-out"]),
      value("animation-duration", "0s"),
      value("animation-timing-function", "ease"),
    ]);
    expect(lines(motion)).toEqual(["Motion transition-duration: 120ms → duration-hover", "Motion transition-timing-function: ease-out → ease-out"]);
    const rows = rowsOf(motion, motion)[0]?.rows ?? [];
    expect(rows.map((row) => row.token.kind === "tokens" && row.token.css)).toEqual(["var(--duration-hover)", "var(--ease-out)"]);
    // Two tokens in one list: each named, its value each once, and no one token's CSS to copy.
    const two = reading([
      value("transition-duration", "0.18s, 0.16s", ["duration-fold", "duration-toast"]),
      value("transition-timing-function", "cubic-bezier(0.2, 0.8, 0.2, 1), ease-out", ["ease-out", "ease-thumb"]),
    ]);
    expect(lines(two)).toEqual([
      "Motion transition-duration: 180ms, 160ms → duration-fold · duration-toast",
      "Motion transition-timing-function: cubic-bezier(0.2, 0.8, 0.2, 1), ease-out → ease-out · ease-thumb",
    ]);
    expect((rowsOf(two, two)[0]?.rows ?? []).map((row) => row.token.kind === "tokens" && row.token.css)).toEqual([undefined, undefined]);
    // A transition written without a curve runs on the default `ease`: its row stays, a literal.
    const plain = reading([value("transition-duration", "0.12s"), value("transition-timing-function", "ease")]);
    expect(lines(plain)).toEqual(["Motion transition-duration: 120ms → literal source unclear", "Motion transition-timing-function: ease → literal source unclear"]);
  });

  it("writes a length in px with no unit, its token by its bare name and a type step by its role", () => {
    const at20 = reading([value("font-size", "16.25px", ["loupe-px", "font-control"], one("loupe-px", 13)), value("padding-top", "17.5px", ["space-xl"], one("space-xl"))]);
    expect(lines(at20)).toEqual(["Spacing padding-top: 17.5 → space-xl", "Type font-size: 16.25 → size(13) · control"]);
  });

  it("reads four sides that agree as one row, opposite sides that agree as their logical shorthand, else a row each", () => {
    const sides = (top: string, right: string, bottom: string, left: string) =>
      reading(
        [
          ["padding-top", top],
          ["padding-right", right],
          ["padding-bottom", bottom],
          ["padding-left", left],
        ].map(([property, drawn]) => value(property as string, drawn as string, drawn === "8px" ? ["space-md"] : ["space-xl"], one(drawn === "8px" ? "space-md" : "space-xl"))),
      );
    expect(lines(sides("8px", "8px", "8px", "8px"))).toEqual(["Spacing padding: 8 → space-md"]);
    expect(lines(sides("8px", "16px", "8px", "16px"))).toEqual(["Spacing padding-block: 8 → space-md", "Spacing padding-inline: 16 → space-xl"]);
    expect(lines(sides("8px", "16px", "16px", "16px"))).toEqual(["Spacing padding-top: 8 → space-md", "Spacing padding-bottom: 16 → space-xl", "Spacing padding-inline: 16 → space-xl"]);
  });

  it("splits a row's light and dark values only where they differ", () => {
    const light = reading([value("color", "rgb(255, 255, 255)", ["on-primary"]), value("height", "36px", ["height-lg"], one("height-lg"))], [], { "on-primary": "#FFFFFF" });
    const dark = reading([value("color", "rgb(20, 20, 20)", ["on-primary"]), value("height", "36px", ["height-lg"], one("height-lg"))], [], { "on-primary": "#141414" });
    expect(lines(light, dark)).toEqual(["Size height: 36 → height-lg", "Colour color: #FFFFFF | #141414 → on-primary"]);
    const colour = rowsOf(light, dark).find(({ group }) => group === "Colour")?.rows[0];
    expect([colour?.light.swatch, colour?.dark.swatch]).toEqual(["rgb(255, 255, 255)", "rgb(20, 20, 20)"]);
  });

  it("says a width or height with no formula, or no rule, is laid out; one a rule writes is a literal there", () => {
    const hugging = reading([value("width", "79.9px", ["space-3xl"]), value("height", "344px")]);
    expect(lines(hugging)).toEqual(["Size width: 79.9 → laid-out", "Size height: 344 → laid-out"]);
    const set = reading([value("width", "200px")], [written("width", "200px", "packages/ui/src/menu/menu.css", 12)]);
    expect(lines(set)).toEqual(["Size width: 200 → literal packages/ui/src/menu/menu.css:12"]);
  });

  it("gives a literal the tokens it equals and its rule's line, else leaves its source unclear", () => {
    const literal = reading(
      [value("border-top-left-radius", "2px"), value("border-top-right-radius", "2px"), value("border-bottom-right-radius", "2px"), value("border-bottom-left-radius", "2px"), value("min-height", "34px")],
      [
        ...["border-top-left-radius", "border-top-right-radius", "border-bottom-right-radius", "border-bottom-left-radius"].map((property) => written(property, "2px", "packages/ui/src/chip-group/chip-group.css", 53, ["radius-2xs"])),
        { property: "min-height", value: "34px", equals: [], source: null, unclear: "value" },
      ],
    );
    expect(lines(literal)).toEqual(["Size min-height: 34 → literal source unclear", "Shape border-radius: 2 → literal = radius-2xs packages/ui/src/chip-group/chip-group.css:53"]);
  });

  it("leaves out a literal that draws nothing: a zero, none, transparent, a border colour with no border", () => {
    const quiet = reading([
      value("margin-top", "0px"),
      value("box-shadow", "none"),
      value("background-color", "rgba(0, 0, 0, 0)"),
      value("border-top-width", "0px"),
      value("border-top-color", "rgb(10, 10, 10)", ["edge"]),
      value("opacity", "1"),
      value("outline-color", "rgb(0, 0, 0)"),
      value("fill", "rgb(0, 0, 0)", ["ink"]),
    ]);
    expect(lines(quiet)).toEqual([]);
    // On an SVG, its fill draws.
    expect(lines(reading([value("fill", "rgb(0, 0, 0)", ["ink"])], [], { ink: "#000000" }), undefined, { svg: true })).toEqual(["Colour fill: #000000 → ink"]);
  });

  it("writes a token's colour as tokens.ts does, and every colour under forced colours as the system's", () => {
    const tinted = reading([value("background-color", "rgba(27, 34, 32, 0.08)", ["hover"])], [], { hover: "#1B222014" });
    expect(lines(tinted)).toEqual(["Colour background-color: #1B222014 → hover"]);
    expect(lines(tinted, tinted, { forced: true })).toEqual(["Colour background-color: system colour → system"]);
  });

  it("says a width its element's own style writes is a literal there, not laid out", () => {
    const inline: Explained = { property: "width", value: "420px", equals: [], source: null, unclear: "inline" };
    const sheet = reading([value("width", "420px")], [inline]);
    expect(lines(sheet)).toEqual(["Size width: 420 → literal inline style"]);
    expect(pill(pillTokens(sheet, ["width"]))).toEqual({ words: "literal", literal: true });
  });

  it("names a literal by design's home, its component's source at the line, in the row and on the pill", () => {
    const stroke: Explained = { property: "stroke-width", value: "1.25px", equals: [], source: null, unclear: "attribute" };
    const icon: Reading = { ...reading([value("stroke-width", "1.25px")], [stroke]), homes: { "stroke-width": { file: "packages/ui/src/icon/icon.tsx", line: 35 } } };
    expect(lines(icon, icon, { svg: true })).toEqual(["Shape stroke-width: 1.25 → literal packages/ui/src/icon/icon.tsx:35"]);
    // Still a literal, dashed and muted: its words are its home's file instead of `literal`.
    expect(pill(pillTokens(icon, ["stroke-width"]))).toEqual({ words: "icon.tsx", literal: true });
    // Not found in its source: a literal of unclear source, as before.
    const unfound = reading([value("stroke-width", "1.25px")], [stroke]);
    expect(lines(unfound, unfound, { svg: true })).toEqual(["Shape stroke-width: 1.25 → literal source unclear"]);
    expect(pill(pillTokens(unfound, ["stroke-width"]))).toEqual({ words: "literal", literal: true });
  });

  it("says a width a component's own style writes is a literal by design, not laid out", () => {
    const inline: Explained = { property: "width", value: "12px", equals: [], source: null, unclear: "inline" };
    const set: Reading = { ...reading([value("width", "12px")], [inline]), homes: { width: { file: "packages/patterns/src/bar/bar.tsx", line: 9 } } };
    expect(lines(set)).toEqual(["Size width: 12 → literal packages/patterns/src/bar/bar.tsx:9"]);
    expect(pill(pillTokens(set, ["width"]))).toEqual({ words: "bar.tsx", literal: true });
  });

  it("leaves out a stroke's width off an SVG, or where nothing is stroked, where it draws nothing", () => {
    expect(lines(reading([value("stroke-width", "1px")]))).toEqual([]);
    expect(lines(reading([value("stroke", "none"), value("stroke-width", "1px")]), undefined, { svg: true })).toEqual([]);
  });

  it("keeps a border colour to the sides it draws on, under forced colours too", () => {
    const sides = ["top", "right", "bottom", "left"];
    const ruled = reading([
      ...sides.map((side) => (side === "top" ? value("border-top-width", "1px", ["hairline"], one("hairline")) : value(`border-${side}-width`, "0px"))),
      ...sides.map((side) => value(`border-${side}-color`, "rgb(0, 0, 0)", ["edge"])),
    ]);
    expect(lines(ruled, ruled, { forced: true }).filter((line) => line.includes("color"))).toEqual(["Colour border-top-color: system colour → system"]);
  });

  it("gives each theme's token where they differ, and a dash for a board the part isn't read on", () => {
    const light = reading([value("box-shadow", "rgba(0, 0, 0, 0.1) 0px 1px 2px 0px", ["lift-card"])], [], { "lift-card": "0 1px 2px #0000001A" });
    const dark = reading([value("box-shadow", "rgb(58, 58, 58) 0px 0px 0px 1px inset", ["edge"])], [], { edge: "#3A3A3A" });
    const [row] = rowsOf(light, dark)[0]?.rows ?? [];
    expect([row?.light.text, row?.dark.text]).toEqual(["0 1px 2px #0000001A", "rgb(58, 58, 58) 0px 0px 0px 1px inset"]);
    expect(row?.token).toMatchObject({ kind: "tokens", css: "var(--lift-card)" });
    // `edge` is a colour, a piece of the inset shadow as drawn: the row names it, and copies nothing, which alone would be no shadow.
    expect(row?.darkToken).toEqual({ kind: "tokens", segments: [{ token: "edge", text: "edge" }], css: undefined });
    const [alone] = rowsOf(light, undefined)[0]?.rows ?? [];
    expect([alone?.light.text, alone?.dark.text, alone?.differs, alone?.darkToken]).toEqual(["0 1px 2px #0000001A", "—", true, undefined]);
    const [darkOnly] = rowsOf(undefined, dark)[0]?.rows ?? [];
    expect([darkOnly?.light.text, darkOnly?.token.kind]).toEqual(["—", "tokens"]);
  });

  it("copies the CSS that writes a row: its token, its type step's role, or its formula in calc()", () => {
    expect(formulaCss(one("space-lg"))).toBe("var(--space-lg)");
    expect(formulaCss(one("loupe-px", 13))).toBe("calc(var(--loupe-px) * 13)");
    // A type step's row copies its role, which writes it.
    const [step] = rowsOf(reading([value("font-size", "12px", ["loupe-px", "font-control"], one("loupe-px", 12))]), reading([]))[0]?.rows ?? [];
    expect(step?.token).toMatchObject({ kind: "tokens", css: "var(--font-control)" });
    expect(
      formulaCss({
        terms: [
          { token: "space-3xs", times: -1 },
          { token: "space-2xl", times: 1 },
        ],
        constant: 1,
      }),
    ).toBe("calc(var(--space-2xl) - var(--space-3xs) + 1px)");
    const [row] = rowsOf(reading([value("padding-top", "13px", ["space-2xl", "space-3xs"], { terms: [{ token: "space-2xl", times: 1 }, { token: "space-3xs", times: -1 }], constant: 0 })]), reading([]))[0]?.rows ?? [];
    expect(row?.token).toEqual({
      kind: "tokens",
      segments: [{ token: "space-2xl", text: "space-2xl" }, { text: " − " }, { token: "space-3xs", text: "space-3xs" }],
      css: "calc(var(--space-2xl) - var(--space-3xs))",
    });
  });
});

describe("rowCovers()", () => {
  it("names the sides a shorthand's row stands for, and a side's row itself", () => {
    expect(rowCovers("padding")).toEqual(["padding-top", "padding-right", "padding-bottom", "padding-left"]);
    expect(rowCovers("padding-inline")).toEqual(["padding-right", "padding-left"]);
    expect(rowCovers("margin-block")).toEqual(["margin-top", "margin-bottom"]);
    expect(rowCovers("gap")).toEqual(["row-gap", "column-gap"]);
    expect(rowCovers("border-width")).toEqual(["border-top-width", "border-right-width", "border-bottom-width", "border-left-width"]);
    expect([rowCovers("padding-top"), rowCovers("width")]).toEqual([["padding-top"], ["width"]]);
  });
});

describe("pillTokens()", () => {
  it("adds a pill's tokens: one word where its values agree, else each, by ×", () => {
    const square = reading([value("width", "28px", ["height-md"], one("height-md")), value("height", "28px", ["height-md"], one("height-md"))]);
    expect(pill(pillTokens(square, ["width", "height"]))).toEqual({ words: "height-md", literal: false });
    const button = reading([value("width", "79.9px", ["space-3xl"]), value("height", "36px", ["height-lg"], one("height-lg"))]);
    expect(pill(pillTokens(button, ["width", "height"]))).toEqual({ words: "laid out × height-lg", literal: false });
  });

  it("writes a formula in full, and marks a pill whose every value is a literal", () => {
    expect(pill(pillTokens(reading([value("font-size", "13px", ["loupe-px"], one("loupe-px", 13))]), ["font-size"]))).toEqual({ words: "size(13)", literal: false });
    const set = reading([value("width", "200px"), value("height", "20px")], [written("width", "200px", "a.css", 1), written("height", "20px", "a.css", 2)]);
    expect(pill(pillTokens(set, ["width", "height"]))).toEqual({ words: "literal", literal: true });
  });

  it("gives each token a piece of its own, apart from the words round it", () => {
    const button = reading([value("width", "79.9px", ["space-3xl"]), value("height", "36px", ["height-lg"], one("height-lg"))]);
    expect(pillTokens(button, ["width", "height"])?.segments).toEqual([{ text: "laid out" }, { text: " × " }, { token: "height-lg", text: "height-lg" }]);
  });

  it("adds nothing where the trace read none of its properties", () => {
    expect(pillTokens(reading([]), ["width", "height"])).toBeUndefined();
  });
});

describe("a colour's readout", () => {
  it("reads an oklch() as its rounded numbers, an alpha as a percentage, and any other colour as written", () => {
    expect(readout("oklch(0.2442 0.0108 176.21)")).toBe("0.24 0.011 176");
    expect(readout("oklch(0.2442 0.0108 176.21 / 0.08)")).toBe("0.24 0.011 176 / 8%");
    expect(readout("oklch(1 0 0)")).toBe("1 0 0");
    expect(readout("oklch(14.48% 0 none / 50%)")).toBe("0.14 0 0 / 50%");
    expect(readout("rgb(10, 10, 10)")).toBe("rgb(10, 10, 10)");
    expect(readout("transparent")).toBe("transparent");
  });
});
