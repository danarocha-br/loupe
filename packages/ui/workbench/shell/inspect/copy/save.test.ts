// A Save's plan (`planSave`) and the text it writes (`applyEdits`), against the real `tokens.ts` and `.css`
// files: the text equals what `git apply` makes of the copy's own patch, a token whose value moved in the
// file refuses the whole Save, and each tweak a Save leaves to copy says why. The allow-list (`savable.ts`)
// is held to the files the engine reads.

import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
import { EASE, SPACE, TYPE } from "../../../../src/tokens.js";
import { applyEdits, lineDiff } from "./diff.js";
import { copyChanges, copyJSON, type Files, planSave, type SaveRefusal, type TweakRecord } from "./index.js";
import type { TokenSwapTweak, TokenValueTweak } from "./record.js";
import { isSavable, SAVABLE } from "./savable.js";
import { PATTERNS_TOKENS, UI_TOKENS, valueSource } from "./tokens-source.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = execFileSync("git", ["rev-parse", "--show-toplevel"], { cwd: HERE, encoding: "utf8" }).trim();

// The files as the dev server reads them, off the disk by repo-relative path: both packages' `tokens.ts` and
// `.css`, and the workbenches' `frame.css`, which the explain layer can name and a Save never writes. Paths
// read at runtime, not imports: the workbench imports nothing outside its package.
const FILES: Files = (() => {
  const files: Record<string, string> = {};
  for (const folder of ["packages/ui/src", "packages/patterns/src"]) {
    for (const native of readdirSync(path.join(ROOT, folder), { recursive: true, encoding: "utf8" })) {
      const file = native.split(path.sep).join("/");
      if (/(?:^|\/)(?:tokens\.ts|[^/]+\.css)$/.test(file)) files[`${folder}/${file}`] = readFileSync(path.join(ROOT, folder, native), "utf8");
    }
  }
  for (const frame of ["packages/ui/workbench/frame.css", "packages/patterns/workbench/frame.css"]) files[frame] = readFileSync(path.join(ROOT, frame), "utf8");
  return files;
})();

const scratch: string[] = [];
afterAll(() => scratch.forEach((dir) => rmSync(dir, { recursive: true, force: true })));

/** `git apply`'s output: the patch applied to a copy of `files`, outside any repo. */
function applied(patch: string, files: Files): Record<string, string> {
  const dir = mkdtempSync(path.join(tmpdir(), "loupe-save-"));
  scratch.push(dir);
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    writeFileSync(path.join(dir, file), text);
  }
  execFileSync("git", ["apply", "-"], { cwd: dir, input: patch, encoding: "utf8" });
  return Object.fromEntries(Object.keys(files).map((file) => [file, readFileSync(path.join(dir, file), "utf8")]));
}

const value = (target: string, from: number | string, to: number | string, more: Partial<TokenValueTweak> = {}): TokenValueTweak => ({ kind: "token-value", target, theme: null, from, to, ...more });
const lineOf = (file: string, text: string) => (FILES[file] as string).split("\n").findIndex((line) => line.includes(text)) + 1;
/** A Toolbar token's string as its file writes it: `page-ink`'s `#1C1C1C`. */
const patternsValue = (key: string) => new RegExp(`^ {2}${key}: "([^"]+)",$`, "m").exec(FILES[PATTERNS_TOKENS] as string)?.[1] as string;
const swap = (more: Partial<TokenSwapTweak> = {}): TokenSwapTweak => {
  const file = "packages/patterns/src/footer/footer.css";
  return { kind: "token-swap", target: "Footer", theme: null, property: "border-radius", from: "var(--radius-2xl)", to: "var(--radius-xl)", file, line: lineOf(file, "border-radius: var(--radius-2xl)"), ...more };
};
const PROP: TweakRecord = { kind: "prop", target: "size", theme: null, from: "md", to: "sm" };

/** Token values of every shape, each `from` the value its file holds now. */
const TOKENS: TokenValueTweak[] = [
  value("space-lg", SPACE.lg, SPACE.lg + 2, { alsoMoves: 4 }),
  value("space-xl", SPACE.xl, SPACE.xl + 2),
  value("well", valueSource(FILES, "well", "dark") as string, "grey[24]", { theme: "dark" }),
  value("well", valueSource(FILES, "well", "light") as string, "stone[96]", { theme: "light" }),
  value("lift-thumb", valueSource(FILES, "lift-thumb", "light") as string, "`0 1px 2px ${alpha(pine[24], 0.4)}`", { theme: "light" }),
  value("font-body", TYPE.body.size, TYPE.body.size + 1, { field: "size" }),
  value("font-body", TYPE.body.weight, TYPE.body.weight + 100, { field: "weight" }),
  value("ease-out", EASE.out, "cubic-bezier(0.3, 0, 0, 1)"),
  value("page-ink", patternsValue("ink"), "#000000"),
  value("peek-glass-edge", patternsValue("glassEdge"), "#1C1C1C40"),
];

describe("applyEdits", () => {
  it("writes what `git apply` makes of the same edits' diff, in the real files", () => {
    const save = planSave(TOKENS, { files: FILES });
    expect(save.refusals).toEqual([]);
    expect(save.writes.map((write) => write.file)).toEqual([UI_TOKENS, PATTERNS_TOKENS]);
    for (const write of save.writes) {
      const text = FILES[write.file] as string;
      expect(write.text).toBe(applyEdits(text, write.edits));
      expect(write.text).toBe(applied(lineDiff(write.file, text, write.edits), { [write.file]: text })[write.file]);
      expect(write.text).not.toBe(text);
    }
  });

  it("writes what `git apply` makes of the copy's whole block, so the copy and the Save can't drift", () => {
    const records = [...TOKENS, PROP, swap()];
    const save = planSave(records, { files: FILES });
    const savable = save.tweaks.filter((tweak) => tweak.savable).map((tweak) => tweak.record);
    const touched = Object.fromEntries(save.writes.map((write) => [write.file, FILES[write.file] as string]));
    const out = applied(copyChanges(savable, { files: FILES }), touched);
    for (const write of save.writes) expect(write.text).toBe(out[write.file]);
  });

  it("edits a `.css` as `git apply` does", () => {
    const file = "packages/patterns/src/footer/footer.css";
    const text = FILES[file] as string;
    const line = lineOf(file, "border-radius: var(--radius-2xl)");
    const edits = new Map([[line, (text.split("\n")[line - 1] as string).replace("--radius-2xl", "--radius-xl")]]);
    expect(applyEdits(text, edits)).toBe(applied(lineDiff(file, text, edits), { [file]: text })[file]);
  });

  describe("on text shaped other than the files here", () => {
    const FILE = "a.txt";
    const cases: [string, string, Map<number, string>][] = [
      ["a CRLF file, each line keeping its `\\r`", "one\r\ntwo\r\nthree\r\n", new Map([[2, "TWO"]])],
      ["a CRLF file, an edit that brings its own `\\r`", "one\r\ntwo\r\nthree\r\n", new Map([[2, "TWO\r"]])],
      ["a CRLF file with no final newline, its last line edited", "one\r\ntwo\r\nthree", new Map([[3, "THREE"]])],
      ["a file with no final newline, its last line edited", "one\ntwo\nthree", new Map([[3, "THREE"]])],
      ["a file with no final newline, a line before its last edited", "one\ntwo\nthree", new Map([[1, "ONE"]])],
      ["a file of mixed endings", "one\r\ntwo\nthree\r\n", new Map([[1, "ONE"], [2, "TWO"]])],
      ["a file of blank lines", "\n\n\n", new Map([[2, "two"]])],
      ["changes in two hunks", Array.from({ length: 30 }, (_, at) => `line ${at + 1}`).join("\n"), new Map([[2, "two"], [29, "twenty-nine"]])],
    ];
    it.each(cases)("%s", (_, text, edits) => {
      expect(applyEdits(text, edits)).toBe(applied(lineDiff(FILE, text, edits), { [FILE]: text })[FILE]);
    });

    it("keeps a CRLF file's endings and a missing final newline", () => {
      expect(applyEdits("one\r\ntwo\r\n", new Map([[1, "ONE"]]))).toBe("ONE\r\ntwo\r\n");
      expect(applyEdits("one\ntwo", new Map([[2, "TWO"]]))).toBe("one\nTWO");
      expect(applyEdits("one\r\ntwo", new Map([[2, "TWO"]]))).toBe("one\r\nTWO");
    });

    it("changes nothing where no edit lands on a line the text has, as `lineDiff` writes no diff", () => {
      for (const text of ["", "\n", "one", "one\n", "one\r\n"]) {
        const edits = new Map([[0, "x"], [9, "y"]]);
        expect(applyEdits(text, edits)).toBe(text);
        expect(lineDiff(FILE, text, edits)).toBe("");
      }
    });

    it("refuses an edit of more than one line, which would shift the lines after it", () => {
      expect(() => applyEdits("one\ntwo\n", new Map([[1, "o\nne"]]))).toThrow(RangeError);
    });
  });
});

describe("planSave", () => {
  const moved = (save: ReturnType<typeof planSave>) => save.refusals.filter((refusal): refusal is Extract<SaveRefusal, { kind: "moved" }> => refusal.kind === "moved");

  it("refuses a token whose value moved in the file, naming the file, the token and its value now, and writes nothing", () => {
    const save = planSave([value("space-lg", SPACE.lg + 4, SPACE.lg + 6), value("space-xl", SPACE.xl, SPACE.xl + 2)], { files: FILES });
    expect(save.writes).toEqual([]);
    expect(moved(save).map(({ file, token, now, line }) => ({ file, token, now, line }))).toEqual([{ file: UI_TOKENS, token: "space-lg", now: String(SPACE.lg), line: lineOf(UI_TOKENS, `  lg: ${SPACE.lg},`) }]);
    // Both are savable: the refusal is of the Save, not a tag on the tweak.
    expect(save.tweaks.every((tweak) => tweak.savable)).toBe(true);
  });

  it("reads each kind of value now as a record's `from` writes it", () => {
    const save = planSave(
      [
        value("font-body", TYPE.body.size + 7, 30, { field: "size" }),
        value("well", "grey[1]", "grey[24]", { theme: "dark" }),
        value("page-ink", "#123456", "#000000"),
        value("map-hue-2", "#000000", "#1F8136"),
      ],
      { files: FILES },
    );
    expect(save.writes).toEqual([]);
    expect(moved(save).map(({ token, now }) => [token, now])).toEqual([
      ["font-body size", String(TYPE.body.size)],
      ["well", valueSource(FILES, "well", "dark")],
      ["page-ink", patternsValue("ink")],
      ["map-hue-2", "#2F9146"],
    ]);
  });

  it("leaves a prop and a swap to copy, each with its reason, and saves the rest", () => {
    const records: TweakRecord[] = [
      PROP,
      swap({ file: undefined, line: undefined }),
      swap({ file: "packages/ui/workbench/frame.css", line: 1 }),
      swap(),
      value("space-lg", SPACE.lg, SPACE.lg + 2),
    ];
    const save = planSave(records, { files: FILES });
    expect(save.tweaks.map((tweak) => (tweak.savable ? "saved" : tweak.reason))).toEqual(["a prop", "no rule found", "frame.css isn't saved", "a swap", "saved"]);
    expect(save.refusals).toEqual([]);
    expect(save.writes.map((write) => write.file)).toEqual([UI_TOKENS]);
  });

  it("refuses the whole Save where a savable tweak isn't in the files' layout, never a part of it", () => {
    const save = planSave([value("space-lg", SPACE.lg, SPACE.lg + 2), value("space-nowhere", 1, 2)], { files: FILES });
    expect(save.writes).toEqual([]);
    expect(save.refusals).toEqual([{ kind: "unplaced", record: value("space-nowhere", 1, 2), words: "space-nowhere 1 → 2 (not found in the tokens files)" }]);
  });

  it("refuses a token in a `tokens.ts` the files don't hold, as the other workbench's page lacks it", () => {
    const { [PATTERNS_TOKENS]: _, ...ui } = FILES;
    const save = planSave([value("page-ink", patternsValue("ink"), "#000000")], { files: ui });
    expect(save.refusals.map((refusal) => refusal.kind)).toEqual(["unplaced"]);
  });

  it("settles first, as a copy does: a tweak changed twice is one, from its first `from`, and one changed back is none", () => {
    const save = planSave([value("space-lg", SPACE.lg, SPACE.lg + 2), value("space-lg", SPACE.lg + 2, SPACE.lg + 4), value("space-xl", SPACE.xl, 99), value("space-xl", 99, SPACE.xl)], { files: FILES });
    expect(save.tweaks.map((tweak) => [tweak.record.target, tweak.record.from, tweak.record.to])).toEqual([["space-lg", SPACE.lg, SPACE.lg + 4]]);
    expect((save.writes[0]?.text ?? "").split("\n")).toContain(`  lg: ${SPACE.lg + 4},`);
  });

  it("has nothing to write for no tweaks, or only tweaks to copy", () => {
    expect(planSave([], { files: FILES })).toEqual({ tweaks: [], writes: [], refusals: [] });
    expect(planSave([PROP], { files: FILES }).writes).toEqual([]);
  });

  it("checks a CRLF `tokens.ts` and keeps its endings", () => {
    const text = ["export const SPACE = {", "  lg: 10,", "  xl: 12,", "};", ""].join("\r\n");
    const save = planSave([value("space-lg", 10, 12)], { files: { [UI_TOKENS]: text } });
    expect(save.writes.map((write) => write.text)).toEqual(["export const SPACE = {\r\n  lg: 12,\r\n  xl: 12,\r\n};\r\n"]);
    expect(moved(planSave([value("space-lg", 11, 12)], { files: { [UI_TOKENS]: text } })).map((refusal) => refusal.now)).toEqual(["10"]);
  });
});

describe("the allow-list", () => {
  it("names the two `tokens.ts` the engine places tokens in", () => {
    expect(SAVABLE.flatMap((rule) => ("file" in rule ? [rule.file] : []))).toEqual([UI_TOKENS, PATTERNS_TOKENS]);
  });

  it("takes every `tokens.ts` and `.css` of both packages' `src`, and no workbench's `frame.css`", () => {
    const keys = Object.keys(FILES);
    expect(keys.filter((file) => !isSavable(file))).toEqual(["packages/ui/workbench/frame.css", "packages/patterns/workbench/frame.css"]);
    expect(keys.filter((file) => file.endsWith(".css") && isSavable(file)).length).toBeGreaterThan(10);
  });

  it("takes a path spelled plainly, never one that would resolve elsewhere", () => {
    for (const file of [
      "packages/ui/src/../src/tokens.ts",
      "packages/ui/src/./button/button.css",
      "packages/ui/src//button/button.css",
      "/packages/ui/src/tokens.ts",
      "packages\\ui\\src\\tokens.ts",
      "packages/ui/src/.css",
      "packages/ui/src/button/button.ts",
      "packages/ui/workbench/frame.css",
      "packages/loupe/src/x.css",
      "packages/ui/src/tokens.ts.css/../../tokens.ts",
    ])
      expect(isSavable(file), file).toBe(false);
    expect(isSavable("packages/ui/src/button/button.css")).toBe(true);
  });
});

describe("the copy, built on `applyEdits`", () => {
  // Pinned when `lineDiff` was rebuilt on `applyEdits` (the save plan's S1), from the engine before it: the copy reads byte for byte as it did.
  const SPACE_LF = ["// The spaces.", "export const SPACE = {", "  xs: 2,", "  sm: 4,", "  md: 8,", "  lg: 10,", "  xl: 12,", "  xxl: 16,", "};", "", "export const RADIUS = {", "  sm: 4,", "  md: 8,", "};"].join("\n");
  const records = [value("space-xs", 2, 3), value("space-xl", 12, 14), value("radius-md", 8, 9), PROP];

  it("copies a file with no final newline as it did", () => {
    expect(copyChanges(records, { files: { [UI_TOKENS]: SPACE_LF }, title: "Button, Looks" })).toMatchInlineSnapshot(`
      "4 tweaks in Button, Looks

      - space-xs 2 → 3
      - space-xl 12 → 14
      - radius-md 8 → 9
      - size md → sm

      diff --git a/packages/ui/src/tokens.ts b/packages/ui/src/tokens.ts
      --- a/packages/ui/src/tokens.ts
      +++ b/packages/ui/src/tokens.ts
      @@ -1,14 +1,14 @@
       // The spaces.
       export const SPACE = {
      -  xs: 2,
      +  xs: 3,
         sm: 4,
         md: 8,
         lg: 10,
      -  xl: 12,
      +  xl: 14,
         xxl: 16,
       };
       
       export const RADIUS = {
         sm: 4,
      -  md: 8,
      +  md: 9,
       };
      \\ No newline at end of file

      size="sm"
      "
    `);
  });

  it("copies a CRLF file as it did, and its JSON", () => {
    const files = { [UI_TOKENS]: `${SPACE_LF.replace(/\n/g, "\r\n")}\r\n` };
    // As a JSON string, so each `\r` shows: a snapshot reads `\r\n` as `\n`.
    expect(JSON.stringify(copyChanges(records, { files }))).toMatchInlineSnapshot(`""4 tweaks\\n\\n- space-xs 2 → 3\\n- space-xl 12 → 14\\n- radius-md 8 → 9\\n- size md → sm\\n\\ndiff --git a/packages/ui/src/tokens.ts b/packages/ui/src/tokens.ts\\n--- a/packages/ui/src/tokens.ts\\n+++ b/packages/ui/src/tokens.ts\\n@@ -1,14 +1,14 @@\\n // The spaces.\\r\\n export const SPACE = {\\r\\n-  xs: 2,\\r\\n+  xs: 3,\\r\\n   sm: 4,\\r\\n   md: 8,\\r\\n   lg: 10,\\r\\n-  xl: 12,\\r\\n+  xl: 14,\\r\\n   xxl: 16,\\r\\n };\\r\\n \\r\\n export const RADIUS = {\\r\\n   sm: 4,\\r\\n-  md: 8,\\r\\n+  md: 9,\\r\\n };\\r\\n\\nsize=\\"sm\\"\\n""`);
    expect(copyJSON(records, { files })).toMatchInlineSnapshot(`
      "[
        {
          "kind": "token-value",
          "target": "space-xs",
          "theme": null,
          "from": 2,
          "to": 3,
          "file": "packages/ui/src/tokens.ts",
          "line": 3
        },
        {
          "kind": "token-value",
          "target": "space-xl",
          "theme": null,
          "from": 12,
          "to": 14,
          "file": "packages/ui/src/tokens.ts",
          "line": 7
        },
        {
          "kind": "token-value",
          "target": "radius-md",
          "theme": null,
          "from": 8,
          "to": 9,
          "file": "packages/ui/src/tokens.ts",
          "line": 13
        },
        {
          "kind": "prop",
          "target": "size",
          "theme": null,
          "from": "md",
          "to": "sm"
        }
      ]"
    `);
  });
});
