// The explain layer (`@loupe/ui/workbench`'s `explain`) on a pattern, in Chromium: a pattern's rule is
// in the `patterns` layer, and the Toolbar's own tokens (`tokens.ts`) are tokens too, so a literal
// that equals one of them is flagged as well. Its primitive half, and every case it says "source
// unclear" in, is `@loupe/ui`'s (`workbench/shell/inspect/explain/explain.browser.test.tsx`).
//
// The sources are the patterns' `.css` files and the primitives', as Vite serves them: the Toolbar's
// stylesheet is made of both.

import { cssSources, explain, trace } from "@loupe/ui/workbench";
import { afterEach, describe, expect, it } from "vitest";
import { ScopeSection } from "../src/index.js";
import { MEMBERS, WORDS } from "../src/samples.js";
import { cleanup, renderInSurface } from "../src/testing.fixture.js";

afterEach(cleanup);

const SOURCES = cssSources({
  ...(import.meta.glob("../src/**/*.css", { query: "?raw", import: "default", eager: true }) as Record<string, string>),
  ...(import.meta.glob("../../ui/src/**/*.css", { query: "?raw", import: "default", eager: true }) as Record<string, string>),
});

/** The line a `.css` file holds `needle` on, from 1. */
function lineOf(file: string, needle: string): number {
  const source = SOURCES.find((candidate) => candidate.file.endsWith(`/${file}`));
  const at = source?.text.split("\n").findIndex((line) => line.includes(needle)) ?? -1;
  if (at < 0) throw new Error(`${file} has no "${needle}".`);
  return at + 1;
}

function draw(textSize: number) {
  const none = () => {};
  const screen = renderInSurface(<ScopeSection members={MEMBERS} selected={MEMBERS.members[2]?.id as string} words={WORDS.inspector} onScope={none} onToggle={none} onHover={none} />, { textSize });
  return screen.shadow.querySelector("[data-scope-reach]") as Element;
}

describe.each([16, 20])("a pattern's literals at %ipx", (textSize) => {
  it("are named in the patterns layer, with the pattern's own file and line", () => {
    const reach = draw(textSize);
    const literals = explain(reach, trace(reach), { sources: SOURCES });
    // `margin: 0 0 0 var(--scope-indent)`: the three zeros are literals, the indent isn't.
    expect(literals.filter(({ property }) => property.startsWith("margin-")).map(({ property }) => property)).toEqual(["margin-top", "margin-right", "margin-bottom"]);
    for (const value of literals.filter(({ property }) => property.startsWith("margin-"))) {
      expect(value).toMatchObject({
        value: "0px",
        equals: [],
        unclear: null,
        source: { selector: "[data-scope-reach]", written: "0", layer: "patterns", file: "src/scope-section/scope-section.css", line: lineOf("scope-section.css", "margin: 0 0 0 var(--scope-indent)") },
      });
    }
  });

  it("are left unclear where the walk and the probe disagree: a probe's literal over a declaration that names a token", () => {
    const head = draw(textSize).getRootNode() as ShadowRoot;
    const part = head.querySelector("[data-scope-head]") as Element;
    const real = trace(part);
    // `padding-top: var(--space-2xl)` on the head: a probe that missed the token would call 14px a literal.
    const forged = { ...real, values: real.values.map((value) => (value.property === "padding-top" ? { ...value, tokens: [], formula: undefined, literal: true } : value)) };
    expect(explain(part, forged, { sources: SOURCES }).find(({ property }) => property === "padding-top")).toMatchObject({ value: "14px", source: null, unclear: "token" });
  });

  it("are left unclear where the walk can't judge: a rule under @container the browser applied", () => {
    const reach = draw(textSize);
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(":host { display: block; container-type: inline-size } @container (min-width: 1px) { [data-scope-reach] { margin-top: 7px } }");
    const shadow = reach.getRootNode() as ShadowRoot;
    shadow.adoptedStyleSheets = [...shadow.adoptedStyleSheets, sheet];
    // The browser drew 7px and no token moves it; the walk sees a rule that might say so, and not that it does.
    const top = explain(reach, trace(reach), { sources: SOURCES }).find(({ property }) => property === "margin-top");
    expect(top).toMatchObject({ value: "7px", source: null, unclear: "uncertain" });
  });
});
