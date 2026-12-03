// Every list the patterns draw is drawn without markers, and Safari (WebKit, so VoiceOver) drops
// a markerless `<ul>` or `<ol>`'s implicit list role outside a `<nav>`: no "list, 3 items", no
// list navigation. So each one names its role, `role="list"`, which WebKit keeps. Lists that
// keep their markers would need no role, so the last test holds the premise: no stylesheet
// here gives a list its markers back.

import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const src = path.dirname(fileURLToPath(import.meta.url));

/** Every shipped module or stylesheet under `src` with this extension: no tests, no fixtures. */
const shipped = (extension: RegExp) =>
  readdirSync(src, { recursive: true, encoding: "utf8" })
    .filter((file) => extension.test(file) && !/\.(test|fixture)\.tsx?$/.test(file))
    .map((file) => path.join(src, file));

/**
 * Each `<ul …>` or `<ol …>` opening tag in `code`, attributes and all, with its line. An
 * attribute's `{…}` is read whole, so the `>` of an arrow (`onMouseLeave={() => …}`) or of a
 * comparison doesn't end the tag; one level of nested braces (`style={{ … }}`) is enough here.
 */
function lists(code: string): { tag: string; line: number }[] {
  return [...code.matchAll(/<(?:ul|ol)\b(?:[^>{]|\{(?:[^{}]|\{[^{}]*\})*\})*>/g)].map((match) => ({
    tag: match[0],
    line: code.slice(0, match.index).split("\n").length,
  }));
}

describe("the patterns' lists", () => {
  it('name their role, role="list", so Safari keeps it without markers', () => {
    const missing = shipped(/\.tsx$/).flatMap((file) =>
      lists(readFileSync(file, "utf8"))
        .filter(({ tag }) => !/(?<![\w-])role="list"/.test(tag))
        .map(({ line }) => `${path.relative(src, file)}:${line}`),
    );
    expect(missing).toEqual([]);
  });

  it("finds the lists it checks", () => {
    expect(shipped(/\.tsx$/).flatMap((file) => lists(readFileSync(file, "utf8"))).length).toBeGreaterThan(0);
  });

  it("are drawn without markers: no stylesheet gives them back", () => {
    const markers = shipped(/\.css$/).flatMap((file) => {
      const css = readFileSync(file, "utf8");
      return [...css.matchAll(/list-style(?:-type|-image)?\s*:\s*([^;}]+)|::marker/g)]
        .filter((match) => match[0] === "::marker" || match[1]?.replace("!important", "").trim() !== "none")
        .map((match) => `${path.relative(src, file)}: ${match[0]}`);
    });
    expect(markers).toEqual([]);
  });
});
