// The files the Part panel points into (sources.ts): the line a token is written on in `tokens.ts`,
// read in this package's own, the line a part's component is written on, and every path made the
// repository's, as Vite's open-in-editor takes it from the workbench's server (`../../vite.ts`).

import { afterEach, describe, expect, it, vi } from "vitest";
import { openInEditor, partLine, repoPath, resolveSources, tokenLocation } from "./sources.js";

/** This package's `tokens.ts`, as its workbench reads it. */
const TOKENS = Object.values(import.meta.glob<string>("../../../src/tokens.ts", { query: "?raw", import: "default", eager: true }))[0] as string;

const FILES = [{ file: "packages/ui/src/tokens.ts", text: TOKENS }];

/** The line, from 1, `text` holds `needle` on, after the line that holds `after`. */
function lineOf(text: string, after: string, needle: string): number {
  const lines = text.split("\n");
  const start = lines.findIndex((line) => line.includes(after));
  const at = lines.findIndex((line, index) => index > start && line.includes(needle));
  if (start < 0 || at < 0) throw new Error(`No "${needle}" after "${after}".`);
  return at + 1;
}

describe("tokenLocation()", () => {
  it("finds a scale's step in its block, quoted or not", () => {
    expect(tokenLocation("space-lg", FILES)).toEqual({ file: "packages/ui/src/tokens.ts", line: lineOf(TOKENS, "export const SPACE", "lg:") });
    expect(tokenLocation("space-3xl", FILES)?.line).toBe(lineOf(TOKENS, "export const SPACE", '"3xl":'));
    expect(tokenLocation("radius-lg", FILES)?.line).toBe(lineOf(TOKENS, "export const RADIUS", "lg:"));
    expect(tokenLocation("height-lg", FILES)?.line).toBe(lineOf(TOKENS, "export const HEIGHT", "lg:"));
  });

  it("finds a type step by its role, camel-cased, and a colour or a shadow in the light block", () => {
    expect(tokenLocation("font-body-strong", FILES)?.line).toBe(lineOf(TOKENS, "export const TYPE", "bodyStrong:"));
    expect(tokenLocation("on-primary", FILES)?.line).toBe(lineOf(TOKENS, "const LIGHT_COLOR", '"on-primary":'));
    expect(tokenLocation("loupe-px", FILES)?.line).toBe(lineOf(TOKENS, "", "export const size ="));
  });

  it("finds a block of another package's tokens, and nothing for a token no file writes", () => {
    const patterns = { file: "packages/patterns/src/tokens.ts", text: "// Patterns.\nexport const MAP_HUES = [\"#D5507C\"] as const;\nexport const PAGE = {\n  ink: \"#000\",\n};\n" };
    expect(tokenLocation("map-hue-3", [...FILES, patterns])).toEqual({ file: "packages/patterns/src/tokens.ts", line: 2 });
    expect(tokenLocation("page-ink", [...FILES, patterns])).toEqual({ file: "packages/patterns/src/tokens.ts", line: 4 });
    expect(tokenLocation("nowhere", FILES)).toBeUndefined();
  });
});

describe("partLine()", () => {
  const code = ["// Collapsibles.", "", "/** A collapsible. */", "export function CollapsibleTrigger() {", "  return <div data-collapsible-trigger-chevron='' />;", "}", "export const Row = () => <span data-part=\"meta\" />;"].join("\n");

  it("finds a component's declaration, and a part marked by an attribute where it is written", () => {
    expect(partLine({ name: "CollapsibleTrigger" }, code)).toBe(4);
    expect(partLine({ name: "Row" }, code)).toBe(7);
    expect(partLine({ name: "CollapsibleTrigger › chevron" }, code)).toBe(5);
    expect(partLine({ name: "Row › meta" }, code)).toBe(7);
    expect(partLine({ name: "Renamed" }, code)).toBeUndefined();
  });
});

describe("the workbench's sources", () => {
  it("are made the repository's paths, each from the folder its globs are written in, in the order given", () => {
    expect(repoPath("packages/patterns/workbench/", "../../ui/src/tokens.ts")).toBe("packages/ui/src/tokens.ts");
    const read = vi.fn(async () => "export function Button() {}");
    const sources = resolveSources([
      { from: "packages/ui/workbench/", css: { "../src/button/button.css": "a{}" }, tokens: { "../src/tokens.ts": "x" }, code: { "../src/button/button.tsx": read } },
      { from: "packages/patterns/workbench/", css: { "./frame.css": "b{}" } },
    ]);
    expect([sources.css, sources.tokens]).toEqual([
      [
        { file: "packages/ui/src/button/button.css", text: "a{}" },
        { file: "packages/patterns/workbench/frame.css", text: "b{}" },
      ],
      [{ file: "packages/ui/src/tokens.ts", text: "x" }],
    ]);
    expect(sources.code("packages/ui/src/menu/menu.tsx")).toBeUndefined();
    return expect(sources.code("packages/ui/src/button/button.tsx")).resolves.toBe("export function Button() {}");
  });
});

describe("openInEditor()", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("asks the dev server to open the file at the line, and fails where it doesn't answer", async () => {
    const fetch = vi.fn(async () => new Response(null, { status: 200 }));
    vi.stubGlobal("fetch", fetch);
    await openInEditor({ file: "packages/ui/src/tokens.ts", line: 12 });
    expect(fetch).toHaveBeenCalledWith("/__open-in-editor?file=packages%2Fui%2Fsrc%2Ftokens.ts%3A12");
    vi.stubGlobal("fetch", async () => new Response(null, { status: 404 }));
    await expect(openInEditor({ file: "a.ts", line: 1 })).rejects.toThrow();
  });
});
