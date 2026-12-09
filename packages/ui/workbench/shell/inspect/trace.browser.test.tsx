// The trace (`trace.ts`) on primitives, in Chromium: it needs the real cascade, adopted sheets,
// a registered `--loupe-px` and layout, none of which jsdom has. Its pattern half, a pattern's
// own tokens and its hand-written `size()`, is `@loupe/patterns`' (`workbench/trace.browser.test.tsx`).

import { afterEach, describe, expect, it, vi } from "vitest";
import { Button, PointerIcon, Row, RowLine, RowName } from "../../../src/index.js";
import { SWITCHING_ATTRIBUTE } from "../../../src/surface/index.js";
import { cleanup, renderInSurface } from "../../../src/surface/render.fixture.js";
import { formulaText, type Trace, tokensOf, trace } from "./trace.js";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

/** A traced value's value, tokens and formula, as a label would show them, by property. */
function read(result: Trace, property: string): [string, string[], string | undefined] {
  const found = result.values.find((value) => value.property === property);
  if (!found) throw new Error(`${property} wasn't traced.`);
  return [found.value, [...found.tokens], found.formula && formulaText(found.formula)];
}

describe("the token list", () => {
  it("is the custom properties of the tokens layer's :host rule, and no primitive's own", () => {
    const screen = renderInSurface(<Button>Widen</Button>);
    const tokens = tokensOf(screen.shadow);
    expect(tokens).toEqual(expect.arrayContaining(["ink", "sunk", "space-lg", "radius-md", "height-md", "font-control", "loupe-px", "lift-card"]));
    // Row's `:host { --row-glyph: 18px }` is in the primitives layer: a local value, not a token.
    expect(tokens).not.toContain("row-glyph");
    expect(tokens.every((name) => !name.startsWith("--"))).toBe(true);
  });
});

describe.each([16, 20])("a primitive's values at %ipx", (textSize) => {
  const scale = textSize / 16;

  it("names each value's token, and writes a type step's size as size(N), drawn at the reader's size", () => {
    const screen = renderInSurface(<Button look="soft" size="md">Widen</Button>, { textSize });
    const result = trace(screen.getByRole("button"));
    expect(read(result, "height")).toEqual(["28px", ["height-md"], "height-md"]);
    expect(read(result, "padding-left")).toEqual(["10px", ["space-lg"], "space-lg"]);
    expect(read(result, "column-gap")).toEqual(["4px", ["space-xs"], "space-xs"]);
    expect(read(result, "border-top-left-radius")).toEqual(["8px", ["radius-md"], "radius-md"]);
    // The value is what is drawn, the formula what is written: 12 at 16px, 15 at 20px, size(12) at both.
    expect(read(result, "font-size")).toEqual([`${12 * scale}px`, ["font-control", "loupe-px"].sort(byHostOrder(screen.shadow)), "size(12)"]);
    expect(read(result, "font-weight")).toEqual(["500", ["font-control"], undefined]);
    expect(read(result, "color")).toEqual(["rgb(10, 10, 10)", ["ink"], undefined]);
    // Its width hugs its words and padding: it moves with their tokens, and isn't written in them.
    expect(read(result, "width")[1]).toEqual(expect.arrayContaining(["loupe-px", "space-lg", "font-control"]));
    expect(read(result, "width")[2]).toBeUndefined();
    // The soft look eases its fill: read with transitions off, the fill is the token's, not a transition's start.
    expect(read(result, "background-color")).toEqual(["rgb(243, 243, 240)", ["sunk"], undefined]);
    expect(result.animating).toBe(false);
    // Each token's value, as tokens.ts writes it: the size step as the surface resolves it at this text size.
    expect(result.tokens).toMatchObject({ sunk: "#F3F3F0", "space-lg": "10px", "loupe-px": `${scale}px` });
  });

  it("works out a sum of tokens, and a glyph's size(N)", () => {
    const screen = renderInSurface(
      <Row>
        <RowLine>
          <RowName>variant</RowName>
          <PointerIcon size={14} />
        </RowLine>
      </Row>,
      { textSize },
    );
    const row = screen.shadow.querySelector("[data-row]") as Element;
    const traced = trace(row);
    // `calc(var(--space-2xl) - var(--space-3xs))`, and `--row-gap: calc(var(--space-xl) + var(--space-3xs))` seen through its alias.
    expect(read(traced, "padding-bottom")).toEqual(["13px", ["space-3xs", "space-2xl"], "space-2xl − space-3xs"]);
    expect(read(traced, "row-gap")).toEqual(["13px", ["space-3xs", "space-xl"], "space-xl + space-3xs"]);
    expect(read(traced, "padding-left")).toEqual(["14px", ["space-2xl"], "space-2xl"]);
    // A line fills the row inside its padding: its width moves with the padding, and is the row's, not a formula.
    const line = trace(screen.shadow.querySelector("[data-row-line]") as Element);
    expect(read(line, "width")[1]).toEqual(["space-2xl"]);
    expect(read(line, "width")[2]).toBeUndefined();
    const icon = screen.shadow.querySelector("[data-icon]") as Element;
    expect(read(trace(icon), "width")).toEqual([`${14 * scale}px`, ["loupe-px"], "size(14)"]);
  });

  it("calls a value no token moves a literal", () => {
    const screen = renderInSurface(
      <>
        <Button disabled>Keep</Button>
        <Row>
          <RowLine>
            <RowName>variant</RowName>
            <PointerIcon size={14} />
          </RowLine>
        </Row>
      </>,
      { textSize },
    );
    // Disabled's 0.45, written in button.css.
    const opacity = trace(screen.getByRole("button")).values.find((value) => value.property === "opacity");
    expect(opacity).toMatchObject({ value: "0.45", tokens: [], literal: true });
    expect(opacity?.formula).toBeUndefined();
    // `--row-line: 20px`, a local alias of a literal, which equals `height-sm` and isn't it.
    const line = trace(screen.shadow.querySelector("[data-row-line]") as Element).values.find((value) => value.property === "min-height");
    expect(line).toMatchObject({ value: "20px", tokens: [], literal: true });
    // The glyph's stroke, an SVG attribute in icon.tsx.
    const shape = screen.shadow.querySelector("[data-icon] > *") as Element;
    expect(trace(shape, { properties: ["stroke-width"] }).values).toEqual([{ property: "stroke-width", value: "1.5px", tokens: [], literal: true, formula: undefined }]);
  });
});

describe("each board its own values", () => {
  it("traces a theme's own tokens", () => {
    const light = renderInSurface(<Button look="secondary">Undo</Button>);
    const dark = renderInSurface(<Button look="secondary">Undo</Button>, { theme: "dark" });
    expect(read(trace(light.getByRole("button")), "box-shadow")[1]).toEqual(["lift-card"]);
    // Dark draws an `edge` ring instead, where nothing lifts.
    expect(read(trace(dark.getByRole("button")), "box-shadow")[1]).toEqual(["edge"]);
  });

  it("traces a pseudo-element's values", () => {
    const screen = renderInSurface(<Button>Widen</Button>);
    // A part with no ::after still answers, with nothing traced to a token but what it inherits.
    const result = trace(screen.getByRole("button"), { pseudo: "::after", properties: ["color"] });
    expect(result.values).toEqual([{ property: "color", value: "rgb(10, 10, 10)", tokens: ["ink"], literal: false, formula: undefined }]);
  });
});

describe("the host it perturbs", () => {
  it("is left exactly as it was: its inline style, a tweak on it, and its switch", () => {
    const screen = renderInSurface(<Button look="soft">Widen</Button>, { textSize: 20 });
    // A tweak lives on the host's inline style too (the plan's ticket 11): the trace reads it, and leaves it.
    screen.host.style.setProperty("--space-lg", "12px");
    const before = screen.host.getAttribute("style");
    const result = trace(screen.getByRole("button"));
    expect(read(result, "padding-left")).toEqual(["12px", ["space-lg"], "space-lg"]);
    expect(screen.host.getAttribute("style")).toBe(before);
    expect(screen.host.hasAttribute(SWITCHING_ATTRIBUTE)).toBe(false);
  });

  it("is left with no style attribute if it had none, and its switch if it had it", () => {
    const screen = renderInSurface(<Button>Widen</Button>);
    expect(screen.host.hasAttribute("style")).toBe(false);
    screen.host.setAttribute(SWITCHING_ATTRIBUTE, "");
    trace(screen.getByRole("button"));
    expect(screen.host.getAttribute("style")).toBe(null);
    expect(screen.host.hasAttribute(SWITCHING_ATTRIBUTE)).toBe(true);
  });

  it("is put back when a read throws mid-way", () => {
    const screen = renderInSurface(<Button>Widen</Button>, { textSize: 20 });
    const before = screen.host.getAttribute("style");
    const button = screen.getByRole("button");
    const real = getComputedStyle(button);
    let reads = 0;
    vi.spyOn(window, "getComputedStyle").mockImplementation(
      () =>
        new Proxy(real, {
          get(target, key) {
            if (key !== "getPropertyValue") return Reflect.get(target, key);
            return (name: string) => {
              // Past the token list and the first reads, so the throw comes with sentinels set.
              if (!name.startsWith("--") && ++reads > 200) throw new Error("A read failed.");
              return target.getPropertyValue(name);
            };
          },
        }),
    );
    expect(() => trace(button)).toThrow("A read failed.");
    expect(screen.host.getAttribute("style")).toBe(before);
    expect(screen.host.hasAttribute(SWITCHING_ATTRIBUTE)).toBe(false);
  });

  it("must be a surface's", () => {
    const outside = document.createElement("div");
    document.body.append(outside);
    expect(() => trace(outside)).toThrow(/surface/);
    outside.remove();
  });
});

describe("a formula's words", () => {
  it("puts added terms first, writes size(N), a count, and a constant last", () => {
    expect(formulaText({ terms: [{ token: "space-3xs", times: -1 }, { token: "space-2xl", times: 1 }], constant: 0 })).toBe("space-2xl − space-3xs");
    expect(formulaText({ terms: [{ token: "loupe-px", times: 18 }, { token: "space-lg", times: 1 }], constant: 0 })).toBe("size(18) + space-lg");
    expect(formulaText({ terms: [{ token: "space-lg", times: 2 }], constant: -1 })).toBe("2 × space-lg − 1");
    expect(formulaText({ terms: [{ token: "space-sm", times: -1 }], constant: 0 })).toBe("−space-sm");
  });
});

/** Sorts token names as the host's rule declares them, as a trace lists them. */
function byHostOrder(shadow: ShadowRoot) {
  const order = tokensOf(shadow);
  return (a: string, b: string) => order.indexOf(a) - order.indexOf(b);
}
