// Forced states' rewrite (rewrite.ts, T5), as text: each pseudo-class a state forces rewritten in
// place to match its attribute too, nothing else touched, and the forced copy's text read as it
// was before for the explain layer. What the copy draws, in a real cascade, is
// `states.browser.test.tsx`'s.

import { describe, expect, it } from "vitest";
import { FORCED_STATES, forcedSelector, PSEUDOS, unforced } from "./rewrite.js";

describe("forced states' rewrite (T5)", () => {
  it("rewrites each pseudo-class a state forces to match its attribute too, where it is written", () => {
    expect(forcedSelector("button:hover")).toBe("button:is(:hover, [data-wb-hover])");
    expect(forcedSelector("[data-chip]:focus-visible")).toBe("[data-chip]:is(:focus-visible, [data-wb-focus-visible])");
    expect(forcedSelector(":focus")).toBe(":is(:focus, [data-wb-focus])");
    expect(forcedSelector(".flow:focus-within > span")).toBe(".flow:is(:focus-within, [data-wb-focus-within]) > span");
    expect(forcedSelector("a:active, a:hover")).toBe("a:is(:active, [data-wb-active]), a:is(:hover, [data-wb-hover])");
  });

  it("keeps a :not() of a state as it is written, so a forced state stops it matching", () => {
    expect(forcedSelector("button:not(:hover, :focus-within)")).toBe("button:not(:is(:hover, [data-wb-hover]), :is(:focus-within, [data-wb-focus-within]))");
  });

  it("leaves pseudo-elements, strings, attribute selectors and other pseudo-classes alone", () => {
    for (const selector of ["button::before", "[data-tip=':hover']", 'a[title="x:focus"]', "li:first-child", ":host([data-loupe-switching]) *", "input:focus-something"]) {
      expect(forcedSelector(selector)).toBe(selector);
    }
  });

  it("reads the forced copy's text as it was before, for the explain layer", () => {
    for (const selector of ["button:hover", "button:not(:hover, :focus-within)", "[data-chip]:focus-visible > span", "a:active"]) {
      expect(unforced(forcedSelector(selector))).toBe(selector);
    }
    expect(unforced(":is( :hover , [ data-wb-hover ] ) { color: red; }")).toBe(":hover { color: red; }");
    expect(unforced(":is(:hover, [data-other])")).toBe(":is(:hover, [data-other])");
  });

  it("forces focus on the part alone, a hover and a press on the parts round it too", () => {
    expect(FORCED_STATES.map(({ words }) => words)).toEqual(["Hover", "Focus ring", "Active"]);
    const spreads = Object.fromEntries(PSEUDOS.map(({ pseudo, spreads }) => [pseudo, spreads]));
    expect(spreads).toEqual({ "focus-visible": false, "focus-within": true, focus: false, hover: true, active: true });
  });
});
