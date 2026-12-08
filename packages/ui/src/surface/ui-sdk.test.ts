// The surface's `ui-sdk` layer (surface/ui-sdk.ts): UI SDK's own two base rules, which it writes
// into the host's document and never a shadow root. They are kept equal to the ones the pinned
// UI SDK writes, so a bump of the pin that changes them fails here.

import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { UI_SDK_CSS } from "./ui-sdk.js";

const core = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../node_modules/@ui-sdk/core/dist/foundation");
const read = (file: string) => readFileSync(path.join(core, file), "utf8");

/** The rule `css` has for `selector`'s part, its declarations as written, normalised for spacing. */
const declarations = (css: string, selector: string): string => {
  const start = css.indexOf(selector);
  expect(start, `${selector} in ${css}`).toBeGreaterThanOrEqual(0);
  const body = css.slice(css.indexOf("{", start) + 1, css.indexOf("}", start));
  return body
    .split(";")
    .map((declaration) => declaration.trim().replace(/\s+/g, " "))
    .filter(Boolean)
    .join("; ");
};

describe("the ui-sdk layer", () => {
  it("keeps a part marked hidden hidden, as UI SDK's `ui-sdk-hidden` does", () => {
    const sdk = read("platform/style.js").match(/@layer ui-sdk \{ (:where\(\[data-slot\]\[hidden\][^`']*?\)) \{ ([^}]*) \}/);
    expect(sdk, "UI SDK's hidden rule").not.toBeNull();
    const [, selector, body] = sdk as RegExpMatchArray;
    expect(declarations(UI_SDK_CSS, selector as string)).toBe(declarations(`x { ${body} }`, "x"));
  });

  it("resets the browser's `[popover]` rules on every part, with UI SDK's own declarations", () => {
    const sdk = read("popups/popup.js").match(/\) => `\$\{selector\}\[popover\]`\)\.join\(", "\)\}\) \{ ([^}]*) \}/);
    expect(sdk, "UI SDK's popover reset").not.toBeNull();
    expect(declarations(UI_SDK_CSS, ":where([data-slot][popover])")).toBe(declarations(`x { ${sdk?.[1]} }`, "x"));
  });

  it("holds nothing else", () => {
    expect(UI_SDK_CSS.match(/\{/g)).toHaveLength(2);
  });
});
