// The explain layer's parts that need no browser (the engine's own is `explain.browser.test.tsx`):
// the cascade's order between two declarations, a selector's specificity, the scanner that reads
// a `.css` file's lines, and the words a value is divided in.

import { describe, expect, it } from "vitest";
import { beats, type Key, selectorsOf, specificityOf } from "./cascade.js";
import { cssSources, scan } from "./source.js";
import { familyOf, longhandOf, shorthandsOf, words } from "./values.js";

const key = (overrides: Partial<Key> = {}): Key => ({ important: false, layer: [1], inline: false, specificity: [0, 1, 0], order: 0, ...overrides });

describe("the cascade's order", () => {
  it("is importance, then layer, the style attribute, specificity, and last order", () => {
    expect(beats(key({ important: true, layer: [0] }), key({ layer: [9] }))).toBe(true);
    // Normal: the later layer wins, and an unlayered rule over any layer's, whatever its specificity.
    expect(beats(key({ layer: [2] }), key({ layer: [1], specificity: [1, 0, 0] }))).toBe(true);
    expect(beats(key({ layer: [Number.POSITIVE_INFINITY] }), key({ layer: [3], specificity: [9, 9, 9] }))).toBe(true);
    // Important: the earlier layer wins, and the unlayered loses.
    expect(beats(key({ important: true, layer: [1] }), key({ important: true, layer: [2] }))).toBe(true);
    expect(beats(key({ important: true, layer: [Number.POSITIVE_INFINITY] }), key({ important: true, layer: [2] }))).toBe(false);
    // The style attribute over any rule, layered or not, important or not: it is ranked before layers.
    expect(beats(key({ inline: true }), key({ specificity: [9, 9, 9] }))).toBe(true);
    expect(beats(key({ inline: true, important: true, layer: [Number.POSITIVE_INFINITY] }), key({ important: true, layer: [0] }))).toBe(true);
    expect(beats(key({ inline: true, layer: [0] }), key({ layer: [Number.POSITIVE_INFINITY] }))).toBe(true);
    // Then specificity, then order.
    expect(beats(key({ specificity: [0, 2, 0] }), key({ specificity: [0, 1, 9], order: 5 }))).toBe(true);
    expect(beats(key({ order: 2 }), key({ order: 1 }))).toBe(true);
  });

  it("puts a layer's own rules after its sublayers'", () => {
    expect(beats(key({ layer: [1] }), key({ layer: [1, 0] }))).toBe(true);
    expect(beats(key({ layer: [1, 2] }), key({ layer: [1, 1] }))).toBe(true);
  });
});

describe("specificity", () => {
  it("counts a :host(x) as :host and x, and a doubled attribute twice", () => {
    expect(specificityOf(":host")).toEqual([0, 1, 0]);
    expect(specificityOf(":host([data-loupe-theme='dark'])")).toEqual([0, 2, 0]);
    expect(specificityOf("[data-chip][data-chip]")).toEqual([0, 2, 0]);
    expect(specificityOf('[data-variant="chips"] [data-chip][data-default]::after')).toEqual([0, 3, 1]);
    expect(specificityOf(":where([data-chip])")).toEqual([0, 0, 0]);
    expect(specificityOf(":is(.a, #b) > c")).toEqual([1, 0, 1]);
  });

  it("splits a list at its top-level commas alone", () => {
    expect(selectorsOf("h2, h3")).toEqual(["h2", "h3"]);
    expect(selectorsOf(':is(.a, .b) c, [data-x="1, 2"], d')).toEqual([":is(.a, .b) c", '[data-x="1, 2"]', "d"]);
  });
});

describe("the scanner", () => {
  const css = [
    "/* a comment with { braces } and a rule: x { y: z } */",
    "@layer a, b;",
    "@layer a {",
    "  .one { color: red; padding: 0 var(--space-lg); }",
    "  @media (min-width: 1px) {",
    "    .two {",
    "      width: 4px;",
    '      content: "}";',
    "      background: url(data:image/svg+xml;utf8,<svg/>);",
    "    }",
    "  }",
    "}",
    "@keyframes spin { from { opacity: 0 } to { opacity: 1 } }",
    "@font-face { font-family: x; src: url(x) }",
    ".three { opacity: 0.45 }",
  ].join("\n");

  it("lists each style rule with its line and each declaration's, and none of an at-rule's own blocks", () => {
    const found = scan(css);
    expect(found.map(({ line }) => line)).toEqual([4, 6, 15]);
    expect([...(found[0]?.declarations ?? [])]).toEqual([
      ["color", 4],
      ["padding", 4],
    ]);
    expect([...(found[1]?.declarations ?? [])]).toEqual([
      ["width", 7],
      ["content", 8],
      ["background", 9],
    ]);
    expect([...(found[2]?.declarations ?? [])]).toEqual([["opacity", 15]]);
  });

  it("puts a declaration on the line it began on when it runs over several", () => {
    const found = scan([".a {", "  box-shadow:", "    0 0 1px red,", "    0 0 2px blue;", "  color: red", "}"].join("\n"));
    expect([...(found[0]?.declarations ?? [])]).toEqual([
      ["box-shadow", 2],
      ["color", 5],
    ]);
  });
});

describe("a glob's files", () => {
  it("keeps the path as the glob gave it, less the ../ that says where the importing module sits", () => {
    expect(cssSources({ "../../src/button/button.css": "a{}", "./x.css": "b{}" })).toEqual([
      { file: "src/button/button.css", text: "a{}" },
      { file: "x.css", text: "b{}" },
    ]);
  });
});

describe("a value's words", () => {
  it("splits at top-level spaces", () => {
    expect(words("0  var(--a, 1px 2px) 2px")).toEqual(["0", "var(--a, 1px 2px)", "2px"]);
  });

  it("gives a box shorthand's one to four values to its sides, as CSS does", () => {
    expect(longhandOf("padding", "0 var(--space-lg)", "padding-top")).toBe("0");
    expect(longhandOf("padding", "0 var(--space-lg)", "padding-left")).toBe("var(--space-lg)");
    expect(longhandOf("margin", "1px 2px 3px", "margin-bottom")).toBe("3px");
    expect(longhandOf("margin", "1px 2px 3px", "margin-left")).toBe("2px");
    expect(longhandOf("border-radius", "var(--a) 2px", "border-bottom-right-radius")).toBe("var(--a)");
    // A form it doesn't divide is left whole.
    expect(longhandOf("border-radius", "2px / 4px", "border-top-left-radius")).toBeUndefined();
    expect(longhandOf("font", "var(--font-control)", "font-size")).toBeUndefined();
  });

  it("finds a border's width and colour among its words, in any order, and a side's only for that side", () => {
    expect(longhandOf("border", "1px dashed var(--changed)", "border-top-width")).toBe("1px");
    expect(longhandOf("border", "solid var(--changed) 2px", "border-left-color")).toBe("var(--changed)");
    expect(longhandOf("border", "1px solid", "border-top-color")).toBeUndefined();
    expect(longhandOf("border-top", "1px solid var(--x)", "border-top-width")).toBe("1px");
    expect(longhandOf("border-top", "1px solid var(--x)", "border-left-width")).toBeUndefined();
  });

  it("knows the shorthands that can set a property, and the family of tokens a literal may equal", () => {
    expect(shorthandsOf("padding-top")).toEqual(["padding", "all"]);
    expect(shorthandsOf("border-top-width")).toEqual(["border-width", "border-top", "border", "all"]);
    expect(familyOf("border-top-left-radius")).toEqual(["radius-"]);
    expect(familyOf("row-gap")).toEqual(["space-"]);
    expect(familyOf("color")).toBe("any");
    expect(familyOf("font-weight")).toBeUndefined();
  });
});
