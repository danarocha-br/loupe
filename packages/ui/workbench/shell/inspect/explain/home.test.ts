// A literal by design's home (home.ts): the one line of a component's source that writes the
// value the explain layer found on an SVG attribute or an element's own `style`, as JSX or HTML
// writes it. Plain text, no cascade: jsdom's.

import { describe, expect, it } from "vitest";
import { homeLine, withoutComments } from "./home.js";

const stroke = { via: "attribute", name: "stroke-width", text: "1.5" } as const;

/** A component's text, one line each. */
const code = (...lines: string[]) => lines.join("\n");

describe("homeLine()", () => {
  it("finds an attribute written in JSX, in braces or as a string, by its JSX name or its own", () => {
    expect(homeLine(code("<svg", "  fill=\"none\"", "  strokeWidth={1.5}", ">"), stroke)).toBe(3);
    expect(homeLine(code("<svg", '  strokeWidth="1.5"', ">"), stroke)).toBe(2);
    expect(homeLine(code("<svg", "  strokeWidth={'1.5'}", ">"), stroke)).toBe(2);
    expect(homeLine(code('<svg stroke-width="1.5" />'), stroke)).toBe(1);
  });

  it("finds a style's key, a length written as its bare number or in px", () => {
    const width = { via: "style", name: "min-width", text: "12px" } as const;
    expect(homeLine(code("return (", "  <i style={{ minWidth: 12 }} />", ");"), width)).toBe(2);
    expect(homeLine(code('<i style={{ "min-width": "12px" }} />'), width)).toBe(1);
  });

  it("names no line where none writes the value as it is drawn: another value, a value computed in code", () => {
    expect(homeLine(code("<svg strokeWidth={15} />"), stroke)).toBeUndefined();
    expect(homeLine(code("<svg strokeWidth={1.25} />"), stroke)).toBeUndefined();
    expect(homeLine(code("<svg strokeWidth={STROKE} />"), stroke)).toBeUndefined();
    expect(homeLine(code("<i style={{ width: 120 }} />"), { via: "style", name: "width", text: "12px" })).toBeUndefined();
    expect(homeLine(code("<i style={{ maxWidth: 12 }} />"), { via: "style", name: "width", text: "12px" })).toBeUndefined();
  });

  it("finds no home in a comment, nor in an object no `style` takes on that line", () => {
    expect(homeLine(code("// strokeWidth={1.5} once", "<svg />"), stroke)).toBeUndefined();
    expect(homeLine(code("/**", " * <svg strokeWidth={1.5} />", " */"), stroke)).toBeUndefined();
    expect(homeLine(code("/* once:", "<svg strokeWidth={1.5} />", "*/"), stroke)).toBeUndefined();
    expect(homeLine(code("<g>{/* strokeWidth={1.5} */}</g>"), stroke)).toBeUndefined();
    // An apostrophe in JSX text is no string that hides the comment after it.
    expect(homeLine(code("<p>Don't {/* strokeWidth={1.5} */}</p>", "<svg strokeWidth={w} />"), stroke)).toBeUndefined();
    // A comment beside the one that writes it leaves it the one.
    expect(homeLine(code("// strokeWidth={1.5} was 2", "<svg strokeWidth={1.5} />"), stroke)).toBe(2);
    const width = { via: "style", name: "width", text: "12px" } as const;
    expect(homeLine(code("const sizes = { width: 12 };"), width)).toBeUndefined();
    expect(homeLine(code("const style = { width: 12 };"), width)).toBeUndefined();
    expect(homeLine(code("<i style={{ height: 4 }}><b x={{ width: 12 }} /></i>"), width)).toBeUndefined();
    expect(homeLine(code("<i data-style={{ width: 12 }} />"), width)).toBeUndefined();
    expect(homeLine(code("<i style={{ height: 4 }}><b style={{ width: 12 }} /></i>"), width)).toBe(1);
  });

  it("reads a bare number as px only for a length React writes in px, and a string as written", () => {
    const lineHeight = { via: "style", name: "line-height", text: "12px" } as const;
    // `lineHeight: 12` is 12 times the font's size, not 12px.
    expect(homeLine(code("<p style={{ lineHeight: 12 }} />"), lineHeight)).toBeUndefined();
    expect(homeLine(code('<p style={{ lineHeight: "12px" }} />'), lineHeight)).toBe(1);
    // A string React leaves as it is: "12" is no length.
    expect(homeLine(code('<i style={{ width: "12" }} />'), { via: "style", name: "width", text: "12px" })).toBeUndefined();
    expect(homeLine(code("<i style={{ opacity: 0.45 }} />"), { via: "style", name: "opacity", text: "0.45" })).toBe(1);
  });

  it("finds no home for a value computed from the one written", () => {
    expect(homeLine(code("<i style={{ width: 12 * scale }} />"), { via: "style", name: "width", text: "12px" })).toBeUndefined();
    expect(homeLine(code("<svg strokeWidth={1.5 * k} />"), stroke)).toBeUndefined();
  });

  it("names no line where two write it: it can't say which one drew it", () => {
    expect(homeLine(code("<svg strokeWidth={1.5} />", "<svg strokeWidth={1.5} />"), stroke)).toBeUndefined();
  });

  it("reads an attribute as an attribute and a key as a key", () => {
    expect(homeLine(code("const style = { strokeWidth: 1.5 };"), stroke)).toBeUndefined();
    expect(homeLine(code("<svg strokeWidth={1.5} />"), { ...stroke, via: "style" })).toBeUndefined();
  });
});

describe("withoutComments()", () => {
  it("blanks comments and keeps every line where it was, a `//` in a string no comment", () => {
    const text = code('const a = "http://x"; // gone', "/* gone", "gone */ kept", "<g>{/* gone */}</g>");
    const blanked = withoutComments(text);
    expect(blanked.split("\n")).toHaveLength(4);
    expect(blanked).not.toContain("gone");
    expect(blanked).toContain('"http://x"');
    expect(blanked).toContain("kept");
    expect(blanked).toContain("<g>{");
  });
});
