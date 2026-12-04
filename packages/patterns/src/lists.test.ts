// Every list the patterns draw is drawn without markers, and Safari (WebKit, so VoiceOver) drops
// a markerless `<ul>` or `<ol>`'s implicit list role outside a `<nav>`: no "list, 3 items", no
// list navigation. So each one names its role, `role="list"`, which WebKit keeps. Lists that
// keep their markers would need no role, so the stylesheets' test holds the premise: none
// gives a list its markers back.

import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { entries } from "../vite.config.js";

const src = path.dirname(fileURLToPath(import.meta.url));

/** The shipped components: the build's own inventory (`entries()`), so the two never differ. */
const components = () => Object.values(entries()).filter((file) => file.endsWith(".tsx"));
/** Every stylesheet under `src`, which the components import and the build inlines. */
const stylesheets = () =>
  readdirSync(src, { recursive: true, encoding: "utf8" })
    .filter((file) => file.endsWith(".css"))
    .map((file) => path.join(src, file));

/**
 * Each `<ul …>` or `<ol …>` opening tag in `code`, attributes and all, with its line. It walks
 * the tag, counting braces and skipping quoted strings, so the `>` of an arrow or a comparison
 * inside an attribute's `{…}`, however deeply nested, never ends it.
 */
function lists(code: string): { tag: string; line: number }[] {
  const found: { tag: string; line: number }[] = [];
  for (const match of code.matchAll(/<(?:ul|ol)(?=[\s/>])/g)) {
    let depth = 0;
    let quote: string | null = null;
    let at = match.index + match[0].length;
    for (; at < code.length; at++) {
      const char = code[at];
      if (quote) {
        if (char === "\\") at++;
        else if (char === quote) quote = null;
      } else if (char === '"' || char === "'" || char === "`") quote = char;
      else if (char === "{") depth++;
      else if (char === "}") depth--;
      else if (char === ">" && depth === 0) break;
    }
    found.push({ tag: code.slice(match.index, at + 1), line: code.slice(0, match.index).split("\n").length });
  }
  return found;
}

/** Whether an opening tag names the list role itself: `role="list"`, never `data-role="list"`. */
const namesItsRole = (tag: string) => /(?<![\w-])role="list"/.test(tag);

/** Each declaration or selector in `css` that would draw a list's markers, comments left out. */
function markers(css: string): string[] {
  const body = css.replace(/\/\*[\s\S]*?\*\//g, "");
  return [...body.matchAll(/list-style(?:-type|-image)?\s*:\s*([^;}]+)|::marker/g)]
    .filter((match) => match[0] === "::marker" || match[1]?.replace("!important", "").trim() !== "none")
    .map((match) => match[0]);
}

describe("the patterns' lists", () => {
  it('name their role, role="list", so Safari keeps it without markers', () => {
    const missing = components().flatMap((file) =>
      lists(readFileSync(file, "utf8"))
        .filter(({ tag }) => !namesItsRole(tag))
        .map(({ line }) => `${path.relative(src, file)}:${line}`),
    );
    expect(missing).toEqual([]);
  });

  it("finds the lists it checks", () => {
    expect(components().flatMap((file) => lists(readFileSync(file, "utf8"))).length).toBeGreaterThan(0);
  });

  it("are drawn without markers: no stylesheet gives them back", () => {
    const found = stylesheets().flatMap((file) => markers(readFileSync(file, "utf8")).map((marker) => `${path.relative(src, file)}: ${marker}`));
    expect(found).toEqual([]);
  });
});

describe("the guard", () => {
  it("reads a tag whole, whatever its attributes' braces hold", () => {
    const nested = `<ol data-change-items="" onMouseOver={() => { if (ready) { preview(); } }}>`;
    expect(lists(nested)).toEqual([{ tag: nested, line: 1 }]);
    expect(namesItsRole(nested)).toBe(false);
    const after = `<ul data-x="" style={{ "--n": a > b ? 1 : 0 }} title=">" role="list">`;
    expect(lists(after).map(({ tag }) => namesItsRole(tag))).toEqual([true]);
    expect(lists(`<ul\n  data-role="list"\n>`).map(({ tag, line }) => [namesItsRole(tag), line])).toEqual([[false, 1]]);
    expect(lists(`<ul role="list" />\n<ol role="list">`).map(({ line }) => line)).toEqual([1, 2]);
    expect(lists(`<ulx><output>`)).toEqual([]);
  });

  it("reads a stylesheet's rules, not its comments", () => {
    expect(markers(`/* The default is list-style: decimal; keep markers hidden. */\n[data-x] { list-style: none; }`)).toEqual([]);
    expect(markers(`[data-x] { list-style: none !important; }`)).toEqual([]);
    expect(markers(`[data-x] { list-style: decimal; }`)).toEqual(["list-style: decimal"]);
    expect(markers(`[data-x] li::marker { color: red; }`)).toEqual(["::marker"]);
  });
});
