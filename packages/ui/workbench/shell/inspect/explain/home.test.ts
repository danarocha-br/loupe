// A literal by design's home (home.ts): the one line of a component's source that writes the
// value the explain layer found on an SVG attribute or an element's own `style`, as JSX or HTML
// writes it. Plain text, no cascade: jsdom's.

import { describe, expect, it } from "vitest";
import { homeLine } from "./home.js";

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

  it("names no line where two write it: it can't say which one drew it", () => {
    expect(homeLine(code("<svg strokeWidth={1.5} />", "<svg strokeWidth={1.5} />"), stroke)).toBeUndefined();
  });

  it("reads an attribute as an attribute and a key as a key", () => {
    expect(homeLine(code("const style = { strokeWidth: 1.5 };"), stroke)).toBeUndefined();
    expect(homeLine(code("<svg strokeWidth={1.5} />"), { ...stroke, via: "style" })).toBeUndefined();
  });
});
