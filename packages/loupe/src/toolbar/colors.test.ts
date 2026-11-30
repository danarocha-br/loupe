// What the Toolbar's stylesheet does with the colours. The values' own rules (contrast, names,
// hues) sit beside them: the system's in `@loupe/ui`'s `tokens.test.ts`, the page's marks' and
// the map hues' in `@loupe/patterns`' `tokens.test.ts`.

import { describe, expect, it } from "vitest";
import { STYLESHEET } from "./surface/index.js";
import { PAGE } from "@loupe/patterns/tokens";

describe("the toolbar's colours", () => {
  it("writes no colour literal in a rule: the panel's and the page's marks' colours are all tokens on the host", () => {
    // Every rule is a primitive's or a pattern's now (each one's CSS test refuses a literal); the only literals left are the tokens' declarations on the host.
    const rules = STYLESHEET.replace(/\/\*[\s\S]*?\*\//g, "").replace(/:host(\([^)]*\))? \{[^}]*\}/g, "");
    expect(rules.match(/#[0-9A-Fa-f]{6}\b|rgba?\(/g)).toBeNull();
  });

  it("declares the page's marks' fixed values on the host, once for both panel themes", () => {
    for (const [name, value] of Object.entries(PAGE)) expect(STYLESHEET).toContain(`--page-${name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}: ${value};`);
  });
});
