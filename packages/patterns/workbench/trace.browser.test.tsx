// The isolated view's trace (`@loupe/ui/workbench`'s `trace`) on a pattern, in Chromium: the
// Toolbar's own tokens (`tokens.ts`, declared on the host after the system's) are tokens too, a
// pattern's local aliases (`--hue`, `--scope-indent`) are seen through, and its hand-written
// `calc(var(--loupe-px) * 18)` reads as size(18), at 16px and at 20px. Its primitive half is
// `@loupe/ui`'s (`workbench/shell/inspect/trace.browser.test.tsx`).

import { formulaText, type Trace, tokensOf, trace } from "@loupe/ui/workbench";
import { afterEach, describe, expect, it } from "vitest";
import { ScopeSection } from "../src/index.js";
import { MEMBERS, WORDS } from "../src/samples.js";
import { cleanup, renderInSurface } from "../src/testing.fixture.js";
import { PATTERN_PROPERTIES } from "../src/tokens.js";

afterEach(cleanup);

/** A traced value's value, tokens and formula, as a label would show them. */
function read(result: Trace, property: string): [string, string[], string | undefined] {
  const found = result.values.find((value) => value.property === property);
  if (!found) throw new Error(`${property} wasn't traced.`);
  return [found.value, [...found.tokens], found.formula && formulaText(found.formula)];
}

function draw(textSize: number) {
  const none = () => {};
  const screen = renderInSurface(<ScopeSection members={MEMBERS} selected={MEMBERS.members[2]?.id as string} words={WORDS.inspector} onScope={none} onToggle={none} onHover={none} />, {
    textSize,
  });
  const part = (selector: string) => {
    const element = screen.shadow.querySelector(selector);
    if (!element) throw new Error(`No ${selector}.`);
    return element;
  };
  return { screen, part };
}

describe("the token list on a pattern's surface", () => {
  it("has the Toolbar's own tokens after the system's", () => {
    const { screen } = draw(16);
    const tokens = tokensOf(screen.shadow);
    const own = Object.keys(PATTERN_PROPERTIES);
    expect(tokens).toEqual(expect.arrayContaining([...own, "ink", "space-lg", "loupe-px"]));
    expect(tokens.indexOf(own[0] as string)).toBeGreaterThan(tokens.indexOf("font-mono-small"));
  });
});

describe.each([16, 20])("a pattern's values at %ipx", (textSize) => {
  const scale = textSize / 16;

  it("traces a colour through the pattern's alias to the Toolbar's token", () => {
    const { part } = draw(textSize);
    // `color: var(--hue, var(--ink))`, with `[data-hue="0"] { --hue: var(--map-hue-0) }` above it.
    expect(read(trace(part("[data-scope-meter]")), "color")).toEqual(["oklch(0.6198 0.1711 3.03)", ["map-hue-0"], undefined]);
  });

  it("reads a hand-written size(18) in a sum of tokens", () => {
    const { part } = draw(textSize);
    // `--scope-indent: calc(var(--scope-glyph) + var(--space-lg))`, the glyph column `calc(var(--loupe-px) * 18)`.
    expect(read(trace(part("[data-scope-reach]")), "margin-left")).toEqual([`${18 * scale + 10}px`, ["loupe-px", "space-lg"], "size(18) + space-lg"]);
    expect(read(trace(part("[data-scope-head]")), "padding-top")).toEqual(["14px", ["space-2xl"], "space-2xl"]);
  });

  it("names a type step's role and its size", () => {
    const { part } = draw(textSize);
    // `font: var(--font-small)`: 12px at 16px, 15px at 20px, size(12) at both.
    const reach = trace(part("[data-scope-reach]"));
    expect(read(reach, "font-size")).toEqual([`${12 * scale}px`, ["loupe-px", "font-small"], "size(12)"]);
    expect(read(reach, "color")[1]).toEqual(["faint"]);
  });
});
