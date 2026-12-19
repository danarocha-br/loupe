// The copy engine (`index.ts`): the diffs it writes against the real `tokens.ts` and `.css` files, held
// to `git apply --check`, and the header, the described line and the JSON in words.

import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
import { COLOR, hostDeclarations, SHADOW, TYPE } from "../../../../src/tokens.js";
import { playground } from "../../doc.js";
import { copyChanges, copyJSON, copyOne, type Files, headerLine, planSave, repoFiles, type TweakRecord } from "./index.js";
import { lineDiff } from "./diff.js";
import { type PropTweak, settle, type TokenSwapTweak, type TokenValueTweak } from "./record.js";
import type { Value } from "../../doc.js";
import { PATTERNS_TOKENS, UI_TOKENS } from "./tokens-source.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = execFileSync("git", ["rev-parse", "--show-toplevel"], { cwd: HERE, encoding: "utf8" }).trim();

// The files as the workbench reads them: through Vite's `?raw`, by repo-relative path. This package's own; the
// Toolbar's (`@loupe/patterns`) come off the disk, since the workbench reaches nothing outside the package (boundary.test.ts).
const ui = repoFiles(
  {
    ...import.meta.glob("../../../../src/tokens.ts", { query: "?raw", import: "default", eager: true }),
    ...import.meta.glob("../../../../src/**/*.css", { query: "?raw", import: "default", eager: true }),
  } as Record<string, string>,
  "packages/ui/workbench/shell/inspect/copy",
);
const patterns: Record<string, string> = {};
for (const native of readdirSync(path.join(ROOT, "packages/patterns/src"), { recursive: true, encoding: "utf8" })) {
  // The listing is in the platform's separators: read it by its own path, key it repo-relative with `/`.
  const file = native.split(path.sep).join("/");
  if (/(?:^|\/)(?:tokens\.ts|[^/]+\.css)$/.test(file) && !file.endsWith(".test.ts")) patterns[`packages/patterns/src/${file}`] = readFileSync(path.join(ROOT, "packages/patterns/src", native), "utf8");
}
const FILES: Files = { ...ui, ...patterns };

/** The Toolbar's tokens as the host declares them (`--page-ink`, `--peek-glass-edge`, `--map-hue-0`), read off the file's own objects. */
function patternTokens(text: string): { name: string; value: number | string }[] {
  const kebab = (name: string) => name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
  const found: { name: string; value: number | string }[] = [];
  const prefixes: Record<string, (key: string) => string> = { PAGE: (key) => `page-${kebab(key)}`, PAGE_SHADOW: (key) => `page-${key}-shadow`, PEEK: (key) => `peek-${kebab(key)}` };
  for (const [object, name] of Object.entries(prefixes)) {
    const body = new RegExp(`^export const ${object} = \\{\\n([\\s\\S]*?)\\n\\} as const;`, "m").exec(text)?.[1] ?? "";
    for (const entry of body.matchAll(/^ {2}(\w+): "([^"]+)",$/gm)) found.push({ name: name(entry[1] as string), value: entry[2] as string });
  }
  const hues = /^export const MAP_HUES = \[(.*)\] as const;/m.exec(text)?.[1]?.split(",") ?? [];
  hues.forEach((_, at) => found.push({ name: `map-hue-${at}`, value: "#ABCDEF" }));
  return [...found, { name: "duration-map", value: 99 }];
}

/** Whether `git apply` takes a patch against the real files of this checkout. */
function check(patch: string): void {
  execFileSync("git", ["apply", "--check", "-"], { cwd: ROOT, input: patch, encoding: "utf8" });
}

const scratch: string[] = [];
afterAll(() => scratch.forEach((dir) => rmSync(dir, { recursive: true, force: true })));

/** Applies a patch to a copy of the files it names, outside any repo, and gives the files as they come out. */
function applied(patch: string, files: Files): Record<string, string> {
  const dir = mkdtempSync(path.join(tmpdir(), "loupe-copy-"));
  scratch.push(dir);
  for (const file of Object.keys(files)) {
    mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    writeFileSync(path.join(dir, file), files[file] as string);
  }
  execFileSync("git", ["apply", "-"], { cwd: dir, input: patch, encoding: "utf8" });
  return Object.fromEntries(Object.keys(files).map((file) => [file, readFileSync(path.join(dir, file), "utf8")]));
}

const value = (target: string, from: number | string, to: number | string, more: Partial<TokenValueTweak> = {}): TokenValueTweak => ({ kind: "token-value", target, theme: null, from, to, ...more });
const lineOf = (file: string, text: string) => (FILES[file] as string).split("\n").findIndex((line) => line.includes(text)) + 1;

const SPEC = playground({
  name: "Button",
  controls: [
    { prop: "variant", values: ["primary", "secondary"], default: "primary" },
    { prop: "size", values: ["md", "sm"], default: "md" },
  ],
  render: () => null,
  children: () => "Save",
});

describe("the diffs, against the real files", () => {
  const FOOTER = "packages/patterns/src/footer/footer.css";
  const swap = (more: Partial<TokenSwapTweak> = {}): TokenSwapTweak => ({
    kind: "token-swap",
    target: "Footer",
    theme: null,
    property: "border-radius",
    from: "var(--radius-2xl)",
    to: "var(--radius-xl)",
    file: FOOTER,
    line: lineOf(FOOTER, "border-radius: var(--radius-2xl)"),
    ...more,
  });
  const records: TweakRecord[] = [
    value("space-lg", 10, 12, { alsoMoves: 4 }),
    value("space-xl", 12, 14),
    value("well", "grey[20]", "grey[24]", { theme: "dark" }),
    value("well", "stone[98]", "stone[96]", { theme: "light" }),
    value("lift-thumb", "`0 1px 2px ${alpha(pine[24], 0.25)}`", "`0 1px 2px ${alpha(pine[24], 0.4)}`", { theme: "light" }),
    value("font-body", 13, 14, { field: "size" }),
    value("font-body", 400, 500, { field: "weight" }),
    value("font-mono", 17, 20, { field: "lineHeight" }),
    value("radius-md", 8, 9),
    value("duration-map", 140, 200),
    value("map-hue-2", "#2F9146", "#1F8136"),
    value("page-ink", "#1C1C1C", "#000000"),
    value("peek-glass-edge", "#1C1C1C2E", "#1C1C1C40"),
    swap(),
    { kind: "prop", target: "size", theme: null, from: "md", to: "sm" },
  ];
  const copy = copyChanges(records, { files: FILES, playground: { spec: SPEC }, title: "Button, Variants" });

  it("applies to the real files with `git apply --check`, the header and the props line round it", () => {
    expect(copy.startsWith("15 tweaks in Button, Variants\n")).toBe(true);
    check(copy);
    expect(copy).toContain("diff --git a/packages/ui/src/tokens.ts b/packages/ui/src/tokens.ts");
    expect(copy).toContain(`diff --git a/${PATTERNS_TOKENS} b/${PATTERNS_TOKENS}`);
    expect(copy).toContain(`diff --git a/${FOOTER} b/${FOOTER}`);
    expect(copy.trimEnd().endsWith('<Button size="sm">Save</Button>')).toBe(true);
  });

  it("copies motion's tweaks (T5): a duration's ms, a curve as a string, each in its line", () => {
    const motion = copyChanges([value("duration-hover", 120, 480), value("ease-out", "ease-out", "cubic-bezier(0.3, 0, 0, 1)")], { files: FILES });
    check(motion);
    const ui = (applied(motion, { [UI_TOKENS]: FILES[UI_TOKENS] as string })[UI_TOKENS] as string).split("\n");
    expect(ui).toContain("  hover: 480,");
    expect(ui).toContain('  out: "cubic-bezier(0.3, 0, 0, 1)",');
  });

  it("writes each value in the line it is in: a space, a colour in each theme, a type role's numbers on its one line", () => {
    const out = applied(copy, Object.fromEntries([UI_TOKENS, PATTERNS_TOKENS, FOOTER].map((file) => [file, FILES[file] as string])));
    const ui = (out[UI_TOKENS] as string).split("\n");
    expect(ui).toContain("  lg: 12,");
    expect(ui).toContain("  xl: 14,");
    expect(ui).toContain("  well: stone[96],");
    expect(ui).toContain("    well: grey[24],");
    expect(ui).toContain('  body: { family: "sans", weight: 500, size: 14, lineHeight: 18 },');
    expect(ui).toContain('  mono: { family: "mono", weight: 400, size: 12, lineHeight: 20 },');
    expect(ui).toContain("  md: 9,");
    expect(ui.find((line) => line.includes('"lift-thumb"'))).toContain("0.4");
    const patterns = out[PATTERNS_TOKENS] as string;
    expect(patterns).toContain("export const MAP_DURATION = 200;");
    expect(patterns).toContain('"#1F8136"');
    expect(patterns).toContain('ink: "#000000",');
    expect(patterns).toContain('glassEdge: "#1C1C1C40",');
    expect(out[FOOTER]).toContain("border-radius: var(--radius-xl); background: var(--tile)");
  });

  it("changes nothing else: the files differ at those lines alone", () => {
    const out = applied(copy, Object.fromEntries([UI_TOKENS, PATTERNS_TOKENS, FOOTER].map((file) => [file, FILES[file] as string])));
    const before = (FILES[UI_TOKENS] as string).split("\n");
    const after = (out[UI_TOKENS] as string).split("\n");
    expect(after).toHaveLength(before.length);
    // lg, xl, well ×2, lift-thumb, body, mono and md.
    expect(after.filter((line, at) => line !== before[at])).toHaveLength(8);
  });

  it("is one hunk where tokens sit within a hunk's context, and one each where they sit apart", () => {
    const hunks = (list: TweakRecord[]) => (copyChanges(list, { files: FILES }).match(/^@@ /gm) ?? []).length;
    expect(hunks([value("space-lg", 10, 12), value("space-xl", 12, 14)])).toBe(1);
    expect(hunks([value("space-lg", 10, 12), value("radius-md", 8, 9)])).toBe(2);
    expect(hunks([value("space-lg", 10, 12), value("space-xl", 12, 14), value("radius-md", 8, 9)])).toBe(2);
  });

  it("takes one tweak alone: its own line of the header, and the diff that carries it", () => {
    const one = copyOne(records[2] as TweakRecord, { files: FILES });
    expect(one.startsWith("- well, dark: grey[20] → grey[24]\n\ndiff --git")).toBe(true);
    check(one);
    expect(copyOne({ kind: "prop", target: "size", theme: null, from: "md", to: "sm" }, { files: FILES, playground: { spec: SPEC } })).toBe('- Button size md → sm\n\n<Button size="sm">Save</Button>\n');
  });

  it("places every token the host declares, in either theme, and the Toolbar's own", () => {
    const names = (css: string) => [...css.matchAll(/--([\w-]+):/g)].map((match) => match[1] as string);
    const themed = new Set([...Object.keys(COLOR.light), ...Object.keys(SHADOW.light)]);
    const all: TweakRecord[] = [];
    for (const name of names(hostDeclarations("light"))) {
      if (themed.has(name)) {
        for (const theme of ["light", "dark"] as const) all.push(value(name, "x", "grey[1]", { theme }));
      } else if (name.startsWith("font-")) {
        // Each of a role's numbers, by the role's name as the property writes it.
        for (const field of ["size", "lineHeight", "weight"] as const) all.push(value(name, 1, 99, { field }));
      } else {
        all.push(value(name, 0, 99));
      }
    }
    const own = patternTokens(FILES[PATTERNS_TOKENS] as string);
    // The page's five marks, the shadow, the peek's five, seven hues and the map's duration.
    expect(own).toHaveLength(5 + 1 + 5 + 7 + 1);
    for (const { name, value: to } of own) all.push(value(name, 0, to));
    expect(all.length).toBeGreaterThan(Object.keys(TYPE).length * 3 + 100);
    const made = copyChanges(all, { files: FILES });
    expect(made.split("\n").filter((line) => line.includes("not found in the tokens files"))).toEqual([]);
    check(made);
  });
});

describe("a unified diff", () => {
  const text = `${Array.from({ length: 30 }, (_, at) => `line ${at + 1}`).join("\n")}\n`;
  const hunks = (patch: string) => (patch.match(/^@@ .* @@$/gm) ?? []).length;

  it("shares a hunk between changes up to six lines apart, as `git diff` does, and applies", () => {
    const six = lineDiff("a.txt", text, new Map([[10, "ten"], [17, "seventeen"]]));
    const seven = lineDiff("a.txt", text, new Map([[10, "ten"], [18, "eighteen"]]));
    expect([hunks(six), hunks(seven)]).toEqual([1, 2]);
    expect(applied(six, { "a.txt": text })["a.txt"]?.split("\n")[16]).toBe("seventeen");
    expect(applied(seven, { "a.txt": text })["a.txt"]?.split("\n")[17]).toBe("eighteen");
  });

  it("clips its context at the file's ends, with no trailing newline either", () => {
    const bare = text.trimEnd();
    const patch = lineDiff("b.txt", bare, new Map([[1, "one"], [30, "thirty"]]));
    expect(patch).toContain("\\ No newline at end of file");
    expect(applied(patch, { "b.txt": bare })["b.txt"]).toBe(bare.replace("line 1\n", "one\n").replace(/line 30$/, "thirty"));
  });

  it("is empty where no edit changes its line", () => {
    expect(lineDiff("a.txt", text, new Map([[3, "line 3"], [99, "nowhere"]]))).toBe("");
  });
});

describe("a swap", () => {
  const FILE = "packages/patterns/src/x/x.css";
  const css = ["[data-x] { padding: var(--space-lg); gap: var(--space-md); border-radius: 2px; }", "[data-y] {", "  column-gap: var(--space-lg);", "  gap: var(--space-lg);", "}", ""].join("\n");
  const swap = (more: Partial<TokenSwapTweak>): TokenSwapTweak => ({ kind: "token-swap", target: "Part", theme: null, property: "gap", from: "var(--space-md)", to: "var(--space-xl)", file: FILE, line: 1, ...more });
  const copy = (record: TokenSwapTweak) => copyChanges([record], { files: { [FILE]: css } });

  it("edits the declaration of its property alone, on a line shared with others", () => {
    const patch = copy(swap({}));
    expect(applied(patch, { [FILE]: css })[FILE]?.split("\n")[0]).toBe("[data-x] { padding: var(--space-lg); gap: var(--space-xl); border-radius: 2px; }");
  });

  it("swaps a literal to a token, as a whole word", () => {
    const patch = copy(swap({ property: "border-radius", from: "2px", to: "var(--radius-2xs)" }));
    expect(applied(patch, { [FILE]: css })[FILE]?.split("\n")[0]).toContain("border-radius: var(--radius-2xs); }");
    expect(copy(swap({ property: "border-radius", from: "2", to: "var(--radius-2xs)" }))).toContain(`Part (patterns/src/x/x.css): border-radius 2 → var(--radius-2xs)`);
  });

  it("finds `gap` at its own name, not `column-gap`'s end", () => {
    const patch = copy(swap({ line: 3, property: "gap", from: "var(--space-lg)" }));
    expect(patch).not.toContain("diff --git");
    const own = copy(swap({ line: 4, property: "gap", from: "var(--space-lg)" }));
    expect(applied(own, { [FILE]: css })[FILE]?.split("\n")[3]).toBe("  gap: var(--space-xl);");
  });

  it("is a described line where the declaration isn't plainly there, never a guess", () => {
    const words = `Part (patterns/src/x/x.css): padding-top var(--space-lg) → var(--space-xl)`;
    // A shorthand holds the value, but the swap names a side of it.
    expect(copy(swap({ property: "padding-top", from: "var(--space-lg)" }))).toContain(`\n\n${words}\n`);
    // The line moved: it isn't the declaration the record names.
    expect(copy(swap({ line: 2, property: "padding-top", from: "var(--space-lg)" }))).toContain(words);
    // No line, no file, a file the engine wasn't handed, a value that isn't in the declaration, a replacement that isn't a value.
    expect(copy(swap({ line: undefined, property: "padding-top", from: "var(--space-lg)" }))).toContain(words);
    expect(copy(swap({ file: undefined, line: undefined, property: "padding-top", from: "var(--space-lg)" }))).toContain("\n\nPart: padding-top var(--space-lg) → var(--space-xl)\n");
    expect(copyChanges([swap({ file: "packages/patterns/src/none.css", property: "padding-top", from: "var(--space-lg)" })], { files: { [FILE]: css } })).toContain("Part (patterns/src/none.css): padding-top");
    expect(copy(swap({ from: "var(--space-xs)" }))).not.toContain("diff --git");
    expect(copy(swap({ to: "var(--space-xl); color: red" }))).not.toContain("diff --git");
  });

  it("builds on the swaps before it in the same file, and the same line", () => {
    const two = copyChanges([swap({}), swap({ property: "border-radius", from: "2px", to: "var(--radius-2xs)" })], { files: { [FILE]: css } });
    expect(two.match(/^@@ /gm)).toHaveLength(1);
    expect(applied(two, { [FILE]: css })[FILE]?.split("\n")[0]).toBe("[data-x] { padding: var(--space-lg); gap: var(--space-xl); border-radius: var(--radius-2xs); }");
  });
});

describe("sources shaped other than the files here", () => {
  const FILE = "packages/ui/src/tokens.ts";
  const SPACE = ["export const SPACE = {", "  lg: 10,", "  xl: 12,", "};", ""];
  const copy = (lines: string[], record: TweakRecord, eol = "\n") => {
    const text = lines.join(eol);
    return { text, patch: copyChanges([record], { files: { [FILE]: text } }) };
  };
  const described = (patch: string) => expect(patch).not.toContain("diff --git");

  it("ends a hunk on its blank context line, with the line's marker kept", () => {
    const { text, patch } = copy([...SPACE, ""], value("space-lg", 10, 12));
    expect(patch.endsWith("\n \n")).toBe(true);
    expect(applied(patch, { [FILE]: text })[FILE]).toBe(text.replace("lg: 10", "lg: 12"));
  });

  it("keeps the trailing whitespace of an added line", () => {
    const text = "line 1\nline 2 \nline 3\n";
    const patch = lineDiff("a.txt", text, new Map([[2, "two  "]]));
    expect(applied(patch, { "a.txt": text })["a.txt"]).toBe("line 1\ntwo  \nline 3\n");
  });

  it("edits a CRLF file with its own line endings", () => {
    const { text, patch } = copy(SPACE, value("space-lg", 10, 12), "\r\n");
    expect(applied(patch, { [FILE]: text })[FILE]).toBe("export const SPACE = {\r\n  lg: 12,\r\n  xl: 12,\r\n};\r\n");
  });

  it("describes a token whose value runs over lines, or whose object is on one", () => {
    described(copy(["export const COLOR = {", "  dark: {", "    well: grey[20],", "  },", "};", ""], value("well", "grey[20]", "(\n  grey[24]\n)", { theme: "dark" })).patch);
    const one = copy(["export const SPACE = { lg: 10, xl: 12 };", "export const RADIUS = {", "  lg: 8,", "};", ""], value("space-lg", 10, 12)).patch;
    described(one);
    expect(one).toContain("(not found in the tokens files)");
  });

  it("describes a type number written as more than digits", () => {
    const lines = ["export const TYPE = {", '  body: { family: "sans", weight: 4e2, size: 13, lineHeight: 18 },', "};", ""];
    described(copy(lines, value("font-body", 400, 500, { field: "weight" })).patch);
    const { text, patch } = copy(lines, value("font-body", 13, 14, { field: "size" }));
    expect(applied(patch, { [FILE]: text })[FILE]).toContain("size: 14, lineHeight: 18");
  });

  describe("in a stylesheet", () => {
    const CSS = "packages/patterns/src/x/x.css";
    const swap = (css: string[], more: Partial<TokenSwapTweak>) => {
      const text = css.join("\n");
      const record: TokenSwapTweak = { kind: "token-swap", target: "Part", theme: null, property: "gap", from: "4px", to: "var(--space-sm)", file: CSS, line: 1, ...more };
      return { text, patch: copyChanges([record], { files: { [CSS]: text } }) };
    };

    it("edits the declaration, not a comment that says the same", () => {
      const { text, patch } = swap([".x { /* gap: 4px; */ gap: 4px; }", ""], {});
      expect(applied(patch, { [CSS]: text })[CSS]).toBe(".x { /* gap: 4px; */ gap: var(--space-sm); }\n");
    });

    it("describes a line with two declarations of the property, since a line is all the record names", () => {
      described(swap([".x { gap: 4px; gap: 4px; }", ""], {}).patch);
    });

    it("describes a value across lines that the replacement would fold into one", () => {
      const css = [".x {", "  padding: calc(", "    1px * 4", "  );", "  color: red;", "}", ""];
      described(swap(css, { line: 2, property: "padding", from: "calc(\n    1px * 4\n  )", to: "var(--space-xl)" }).patch);
    });
  });
});

describe("the header", () => {
  it("lists each tweak in plain words", () => {
    expect(headerLine(value("space-lg", 10, 12, { alsoMoves: 4 }))).toBe("space-lg 10 → 12 (also moves 4 parts)");
    expect(headerLine(value("space-lg", 10, 12, { alsoMoves: 1 }))).toBe("space-lg 10 → 12 (also moves 1 part)");
    expect(headerLine(value("space-lg", 10, 12, { alsoMoves: 0 }))).toBe("space-lg 10 → 12");
    expect(headerLine(value("well", "grey[20]", "grey[24]", { theme: "dark" }))).toBe("well, dark: grey[20] → grey[24]");
    expect(headerLine(value("font-body", 18, 20, { field: "lineHeight" }))).toBe("font-body line height 18 → 20");
    expect(headerLine({ kind: "token-swap", target: "ScopeMoveButton", theme: null, property: "padding-top", from: "var(--space-lg)", to: "var(--space-xl)" })).toBe("ScopeMoveButton: padding-top var(--space-lg) → var(--space-xl)");
    expect(headerLine({ kind: "prop", target: "size", theme: null, from: "md", to: "sm" }, { playground: { spec: SPEC } })).toBe("Button size md → sm");
    expect(headerLine({ kind: "prop", target: "iconOnly", theme: null, from: false, to: true })).toBe("iconOnly false → true");
  });

  it("leads the whole copy with every tweak, a count first, and is empty for none", () => {
    const text = copyChanges([value("space-lg", 10, 12, { alsoMoves: 4 }), value("well", "grey[20]", "grey[24]", { theme: "dark" })], { files: FILES });
    expect(text.split("\n").slice(0, 5)).toEqual(["2 tweaks", "", "- space-lg 10 → 12 (also moves 4 parts)", "- well, dark: grey[20] → grey[24]", ""]);
    expect(copyChanges([value("space-lg", 10, 10)], { files: FILES })).toBe("");
    expect(copyChanges([], { files: FILES })).toBe("");
  });

  it("is the whole copy of a frame with only tweaks no file can carry", () => {
    const only = copyChanges([value("space-nope", 1, 2), { kind: "prop", target: "tone", theme: null, from: "a", to: "b" }], { files: FILES });
    expect(only).toBe("2 tweaks\n\n- space-nope 1 → 2\n- tone a → b\n\nspace-nope 1 → 2 (not found in the tokens files)\ntone=\"b\"\n");
  });
});

describe("the props line", () => {
  it("is the Playground's code line, from the props it stood at and the ones tweaked", () => {
    const line = (records: TweakRecord[], base?: Record<string, string>) => copyChanges(records, { files: FILES, playground: { spec: SPEC, base } }).trimEnd().split("\n").pop();
    const size: TweakRecord = { kind: "prop", target: "size", theme: null, from: "md", to: "sm" };
    expect(line([size])).toBe('<Button size="sm">Save</Button>');
    expect(line([size], { variant: "secondary" })).toBe('<Button variant="secondary" size="sm">Save</Button>');
    // A prop the Playground doesn't declare is a line of its own.
    expect(line([size, { kind: "prop", target: "tone", theme: null, from: "a", to: "b" }])).toBe('<Button size="sm">Save</Button>');
    expect(copyChanges([size, { kind: "prop", target: "tone", theme: null, from: "a", to: "b" }], { files: FILES, playground: { spec: SPEC } })).toContain('\n\ntone="b"\n\n<Button size="sm">Save</Button>\n');
  });
});

describe("an instance's props", () => {
  /** A prop changed on the example frame's second Button, written `<Button variant="primary">Go</Button>`. */
  const prop = (target: string, from: Value | null, to: Value, more: Partial<PropTweak> = {}): PropTweak => ({
    kind: "prop",
    target,
    theme: null,
    from,
    to,
    component: "Button",
    instance: "0.1",
    written: { variant: "primary", children: "Go" },
    ...more,
  });
  const context = { files: FILES, title: "Button, Variants", address: "button/variants" };

  it("are the instance as it was written, every prop of it changed, under the frame and page they came from", () => {
    const copied = copyChanges([prop("size", null, "md"), prop("variant", "primary", "secondary")], context);
    expect(copied).toBe(
      ["2 tweaks in Button, Variants", "", "- Button size default → md", "- Button variant primary → secondary", "", "Button, Variants (#button/variants):", '<Button variant="secondary" size="md">Go</Button>', ""].join("\n"),
    );
    // The words a child was written with change as a prop does.
    expect(copyChanges([prop("children", "Go", "Ship it")], context).trimEnd().split("\n").pop()).toBe('<Button variant="primary">Ship it</Button>');
  });

  it("writes a string prop a quoted attribute can't hold, and children that aren't JSX text, as a JS string", () => {
    const line = (records: PropTweak[]) => copyChanges(records, context).trimEnd().split("\n").pop();
    expect(line([prop("value", null, "1. A line\n2. A line"), prop("label", null, 'Say "hi"')])).toBe(
      '<Button variant="primary" value={"1. A line\\n2. A line"} label={"Say \\"hi\\""}>Go</Button>',
    );
    expect(line([prop("children", "Go", "a < b {name}")])).toBe('<Button variant="primary">{"a < b {name}"}</Button>');
    expect(line([prop("children", "Go", "a > b }")])).toBe('<Button variant="primary">{"a > b }"}</Button>');
    expect(line([prop("label", null, "a &amp; b"), prop("children", "Go", "&lt;b&gt;")])).toBe('<Button variant="primary" label={"a &amp; b"}>{"&lt;b&gt;"}</Button>');
  });

  it("are each instance's line, in the order each was first changed; an element child leaves the tag open", () => {
    const other = { instance: "0.0", written: { variant: "soft", children: "Edit" } };
    const copied = copyChanges([prop("size", null, "md"), prop("variant", "soft", "tool", other), prop("iconOnly", null, true, { instance: "0.2", elements: true, written: { variant: "primary" } })], context);
    expect(copied.split("Button, Variants (#button/variants):\n")[1]).toBe('<Button variant="primary" size="md">Go</Button>\n<Button variant="tool">Edit</Button>\n<Button variant="primary" iconOnly>\n');
  });

  it("on a Playground's frame, are its component's code line, with the props it presses: one line", () => {
    const size: TweakRecord = { kind: "prop", target: "size", theme: null, from: "md", to: "sm", component: "Button" };
    const onIt = (target: string, from: Value | null, to: Value) => prop(target, from, to, { instance: "0", written: { variant: "primary", size: "md", children: "Save" } });
    const playgroundContext = { files: FILES, playground: { spec: SPEC }, title: "Button, Playground", address: "button/playground" };
    const last = (records: TweakRecord[]) => copyChanges(records, playgroundContext).trimEnd().split("\n").slice(-2);
    expect(last([size, onIt("iconOnly", null, true), onIt("children", "Save", "Ship")])).toEqual(["Button, Playground (#button/playground):", '<Button size="sm" iconOnly>Ship</Button>']);
    expect(last([onIt("iconOnly", null, true)])).toEqual(["Button, Playground (#button/playground):", "<Button iconOnly>Save</Button>"]);
    const json = JSON.parse(copyJSON([size, onIt("iconOnly", null, true)], playgroundContext)) as Record<string, unknown>[];
    expect(json.map(({ jsx }) => jsx)).toEqual(['<Button size="sm" iconOnly>Save</Button>', '<Button size="sm" iconOnly>Save</Button>']);
  });

  it("are written down, never saved: Save leaves each to copy as a prop", () => {
    const save = planSave([prop("variant", "primary", "secondary")], { files: FILES });
    expect(save.writes).toEqual([]);
    expect(save.tweaks.map((tweak) => (tweak.savable ? "saved" : tweak.reason))).toEqual(["a prop"]);
  });

  it("are listed as JSON with their instance's whole JSX, frame and address", () => {
    const json = JSON.parse(copyJSON([prop("size", null, "md"), prop("variant", "primary", "secondary")], context)) as Record<string, unknown>[];
    expect(json.map(({ target, jsx, frame, address, instance }) => ({ target, jsx, frame, address, instance }))).toEqual([
      { target: "size", jsx: '<Button variant="secondary" size="md">Go</Button>', frame: "Button, Variants", address: "button/variants", instance: "0.1" },
      { target: "variant", jsx: '<Button variant="secondary" size="md">Go</Button>', frame: "Button, Variants", address: "button/variants", instance: "0.1" },
    ]);
  });

  it("are two tweaks on two instances of one prop, one where it came back", () => {
    expect(settle([prop("variant", "primary", "soft"), prop("variant", "primary", "soft", { instance: "0.0" })])).toHaveLength(2);
    expect(settle([prop("variant", "primary", "soft"), prop("variant", "soft", "primary")])).toEqual([]);
  });
});

describe("one tweak, however often it was changed", () => {
  it("is from its first `from` to its last `to`, and none where it came back", () => {
    const [first, second] = [value("space-lg", 10, 12), value("space-lg", 12, 14)];
    expect(settle([first, second])).toEqual([{ ...second, from: 10 }]);
    expect(settle([first, value("space-lg", 12, 10)])).toEqual([]);
    expect(settle([value("well", "a", "b", { theme: "light" }), value("well", "c", "d", { theme: "dark" })])).toHaveLength(2);
    expect(settle([value("font-body", 13, 14, { field: "size" }), value("font-body", 400, 500, { field: "weight" })])).toHaveLength(2);
    // A part's property written by two rules is two swaps.
    const rule = (line: number): TweakRecord => ({ kind: "token-swap", target: "Part", theme: null, property: "gap", from: "var(--a)", to: "var(--b)", file: "x.css", line });
    expect(settle([rule(3), rule(9)])).toHaveLength(2);
    // Two parts of one name swapped on one rule are two tweaks: the frame keeps one swap per part's row, by a path the record doesn't carry.
    expect(settle([rule(3), rule(3)])).toEqual([rule(3), rule(3)]);
  });

  it("has no theme on a token that has none, in the header or the JSON", () => {
    const dark = value("space-lg", 10, 12, { theme: "dark" });
    expect(copyChanges([dark], { files: FILES }).split("\n")[2]).toBe("- space-lg 10 → 12");
    expect(JSON.parse(copyJSON([dark], { files: FILES }))[0].theme).toBeNull();
    expect(copyChanges([value("well", "grey[20]", "grey[24]", { theme: "dark" })], { files: FILES })).toContain("- well, dark:");
  });
});

describe("copy as JSON", () => {
  it("lists the records, each with its file and line where they are known", () => {
    const records: TweakRecord[] = [
      value("space-lg", 10, 12, { alsoMoves: 4 }),
      value("well", "grey[20]", "grey[24]", { theme: "dark" }),
      { kind: "token-swap", target: "ScopeMoveButton", theme: null, property: "padding-top", from: "var(--space-lg)", to: "var(--space-xl)", file: "packages/patterns/src/scope-section/scope-section.css", line: 58 },
      { kind: "prop", target: "size", theme: null, from: "md", to: "sm" },
    ];
    const json = JSON.parse(copyJSON(records, { files: FILES })) as Record<string, unknown>[];
    expect(json).toEqual([
      { kind: "token-value", target: "space-lg", theme: null, from: 10, to: 12, alsoMoves: 4, file: UI_TOKENS, line: lineOf(UI_TOKENS, "  lg: 10,") },
      { kind: "token-value", target: "well", theme: "dark", from: "grey[20]", to: "grey[24]", file: UI_TOKENS, line: lineOf(UI_TOKENS, "    well: grey[20],") },
      { kind: "token-swap", target: "ScopeMoveButton", theme: null, from: "var(--space-lg)", to: "var(--space-xl)", property: "padding-top", file: "packages/patterns/src/scope-section/scope-section.css", line: 58 },
      { kind: "prop", target: "size", theme: null, from: "md", to: "sm" },
    ]);
    // Keys in the record's order, so an agent reads kind, target, theme, from and to first.
    expect(Object.keys((JSON.parse(copyJSON(records, { files: FILES })) as object[])[0] as object).slice(0, 5)).toEqual(["kind", "target", "theme", "from", "to"]);
  });

  it("gives a token value the file and line the engine places, whatever a stale record says", () => {
    const json = JSON.parse(copyJSON([value("space-lg", 10, 12, { file: "packages/ui/src/old.ts", line: 3 })], { files: FILES })) as { file: string; line: number }[];
    expect([json[0]?.file, json[0]?.line]).toEqual([UI_TOKENS, lineOf(UI_TOKENS, "  lg: 10,")]);
  });

  it("leaves out a file and line it can't place", () => {
    expect(JSON.parse(copyJSON([value("space-nope", 1, 2)], { files: FILES }))).toEqual([{ kind: "token-value", target: "space-nope", theme: null, from: 1, to: 2 }]);
  });
});

describe("repoFiles", () => {
  it("makes a glob's keys repo-relative, from the folder of the module that imported them", () => {
    expect(repoFiles({ "../src/a.css": "a", "./b.css": "b" }, "packages/ui/workbench")).toEqual({ "packages/ui/src/a.css": "a", "packages/ui/workbench/b.css": "b" });
  });

  it("makes a key with a leading slash relative to Vite's root, which it must be told", () => {
    expect(repoFiles({ "/shell/c.css": "c" }, "packages/ui/workbench/shell/inspect/copy", "packages/ui/workbench")).toEqual({ "packages/ui/workbench/shell/c.css": "c" });
    expect(() => repoFiles({ "/shell/c.css": "c" }, "packages/ui/workbench")).toThrow(/root/);
  });
});
