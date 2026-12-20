// A Save's plan (`planSave`) and the text it writes (`applyEdits`), against the real `tokens.ts` and `.css`
// files: the text equals what `git apply` makes of the copy's own patch, a token whose value moved in the
// file refuses the whole Save, as does a swap whose declaration's line isn't as it was placed, and each
// tweak a Save leaves to copy says why. The allow-list (`savable.ts`) is held to the files the engine reads.

import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
import { COLOR, EASE, SHADOW, SPACE, TYPE } from "../../../../src/tokens.js";
import { editSwap } from "./css-source.js";
import { applyEdits, lineDiff } from "./diff.js";
import { copyChanges, copyJSON, type Files, headerLine, lineAt, oneEditWords, planSave, type SaveRefusal, type TweakRecord } from "./index.js";
import type { TokenSwapTweak, TokenValueTweak } from "./record.js";
import { isSavable, SAVABLE } from "./savable.js";
import { editToken, PATTERNS_TOKENS, UI_TOKENS, valueSource } from "./tokens-source.js";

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
/** A Toolbar token's string as its file writes it: `page-ink`'s `oklch(0.2264 0 0)`. */
const patternsValue = (key: string) => new RegExp(`^ {2}${key}: "([^"]+)",$`, "m").exec(FILES[PATTERNS_TOKENS] as string)?.[1] as string;
const FOOTER_CSS = "packages/patterns/src/footer/footer.css";
/** A swap both boards place alike, its line as the file holds it now (`written`). */
const swap = (more: Partial<TokenSwapTweak> = {}): TokenSwapTweak => {
  const line = lineOf(FOOTER_CSS, "border-radius: var(--radius-2xl)");
  return { kind: "token-swap", target: "Footer", theme: null, property: "border-radius", from: "var(--radius-2xl)", to: "var(--radius-xl)", file: FOOTER_CSS, line, written: lineAt(FILES[FOOTER_CSS] as string, line), ...more };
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
  value("page-ink", patternsValue("ink"), "oklch(0 0 0)"),
  value("peek-glass-edge", patternsValue("glassEdge"), "oklch(0.2264 0 0 / 0.25)"),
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
      // U+2028 and U+2029 are line terminators in JavaScript and not `\n`.
      expect(() => applyEdits("one\ntwo\n", new Map([[1, "o\u2028ne"]]))).toThrow(RangeError);
      expect(() => applyEdits("one\ntwo\n", new Map([[1, "o\u2029ne"]]))).toThrow(RangeError);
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
        value("page-ink", "oklch(0.3192 0.0725 251.17)", "oklch(0 0 0)"),
        value("map-hue-2", "oklch(0 0 0)", "oklch(0.531 0.1421 147.08)"),
      ],
      { files: FILES },
    );
    expect(save.writes).toEqual([]);
    expect(moved(save).map(({ token, now }) => [token, now])).toEqual([
      ["font-body size", String(TYPE.body.size)],
      ["well", valueSource(FILES, "well", "dark")],
      ["page-ink", patternsValue("ink")],
      ["map-hue-2", "oklch(0.582 0.1433 147.86)"],
    ]);
  });

  it("leaves a prop and the swaps it can't write to copy, each with its reason, and saves the rest", () => {
    const records: TweakRecord[] = [
      PROP,
      swap({ target: "Unfound", file: undefined, line: undefined, written: undefined }),
      swap({ target: "Framed", file: "packages/ui/workbench/frame.css", line: 1 }),
      swap({ target: "Shell", file: "packages/ui/workbench/shell/frames.css", line: 1 }),
      swap({ target: "Themed", stays: "themes" }),
      swap({ target: "Changed", line: undefined, written: undefined, stays: "changed" }),
      swap({ target: "Unchecked", written: undefined }),
      swap(),
      value("space-lg", SPACE.lg, SPACE.lg + 2),
    ];
    const save = planSave(records, { files: FILES });
    expect(save.tweaks.map((tweak) => (tweak.savable ? "saved" : tweak.reason))).toEqual([
      "a prop",
      "no rule found",
      "frame.css isn't saved",
      "frames.css isn't saved",
      "the themes' rules differ",
      "its rule changed: swap it again",
      "its rule changed: swap it again",
      "saved",
      "saved",
    ]);
    expect(save.refusals).toEqual([]);
    expect(save.writes.map((write) => write.file)).toEqual([UI_TOKENS, FOOTER_CSS]);
  });

  it("refuses the whole Save where a savable tweak isn't in the files' layout, never a part of it", () => {
    const save = planSave([value("space-lg", SPACE.lg, SPACE.lg + 2), value("space-nowhere", 1, 2)], { files: FILES });
    expect(save.writes).toEqual([]);
    expect(save.refusals).toEqual([{ kind: "unplaced", record: value("space-nowhere", 1, 2), words: "space-nowhere 1 → 2 (not found in the tokens files)" }]);
  });

  it("refuses a token in a `tokens.ts` the files don't hold, as the other workbench's page lacks it", () => {
    const { [PATTERNS_TOKENS]: _, ...ui } = FILES;
    const save = planSave([value("page-ink", patternsValue("ink"), "oklch(0 0 0)")], { files: ui });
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

  it("leaves a colour or shadow whose `to` isn't a form `tokens.ts` writes unplaced, and writes nothing", () => {
    // Pasted into the file as an expression, then imported by the dev server. A line separator is the same shape.
    const payload = "(process.getBuiltinModule('child_process').execSync('id'), grey[20])";
    for (const to of [payload, payload.replace(", ", ",\u2028")]) {
      const record = value("well", "grey[20]", to, { theme: "dark" });
      const save = planSave([record], { files: FILES });
      expect(save.writes).toEqual([]);
      expect(save.refusals).toEqual([{ kind: "unplaced", record, words: `well, dark: grey[20] → ${to} (not found in the tokens files)` }]);
    }
  });

  it("writes a swatch change and a lift swap", () => {
    const card = valueSource(FILES, "lift-card", "light") as string;
    const popover = valueSource(FILES, "lift-popover", "light") as string;
    const darkPopover = valueSource(FILES, "lift-popover", "dark") as string;
    const save = planSave(
      [
        value("well", "grey[20]", "grey[24]", { theme: "dark" }),
        value("edge", valueSource(FILES, "edge", "dark") as string, "alpha(grey[84], 0.07)", { theme: "dark" }),
        value("lift-card", card, popover, { theme: "light" }),
        value("lift-popover", darkPopover, '"none"', { theme: "dark" }),
      ],
      { files: FILES },
    );
    expect(save.refusals).toEqual([]);
    const text = save.writes.find((write) => write.file === UI_TOKENS)?.text ?? "";
    expect(text).toContain("    well: grey[24],");
    expect(text).toContain("    edge: alpha(grey[84], 0.07),");
    expect(text).toContain(`  "lift-card": ${popover},`);
    expect(text).toContain(`    "lift-popover": "none",`);
  });

  it("places every colour and shadow the file writes now", () => {
    for (const theme of ["light", "dark"] as const) {
      for (const token of [...Object.keys(COLOR[theme]), ...Object.keys(SHADOW[theme])]) {
        const source = valueSource(FILES, token, theme);
        const edit = editToken(FILES, value(token, source ?? "", source ?? "", { theme }));
        expect(edit, `${token}, ${theme}: ${source}`).not.toBeNull();
        if (!edit) continue;
        expect(edit.rewrite(edit.before)).toBe(edit.before);
      }
    }
  });

  it("checks a CRLF `tokens.ts` and keeps its endings", () => {
    const text = ["export const SPACE = {", "  lg: 10,", "  xl: 12,", "};", ""].join("\r\n");
    const save = planSave([value("space-lg", 10, 12)], { files: { [UI_TOKENS]: text } });
    expect(save.writes.map((write) => write.text)).toEqual(["export const SPACE = {\r\n  lg: 12,\r\n  xl: 12,\r\n};\r\n"]);
    expect(moved(planSave([value("space-lg", 11, 12)], { files: { [UI_TOKENS]: text } })).map((refusal) => refusal.now)).toEqual(["10"]);
  });
});

describe("a swap's Save", () => {
  const BUTTON_CSS = "packages/ui/src/button/button.css";
  const LEGEND_CSS = "packages/patterns/src/legend/legend.css";
  const placed = (file: string, text: string, more: Partial<TokenSwapTweak>): TokenSwapTweak => {
    const line = lineOf(file, text);
    return { kind: "token-swap", target: "Part", theme: null, property: "", from: "", to: "", file, line, written: lineAt(FILES[file] as string, line), ...more };
  };
  /** The spec's two: Button's corners at `radius-full` (`button.css:16`), and the Legend's least height, a literal, at `height-lg` (`legend.css:8`). */
  const BUTTON = placed(BUTTON_CSS, '[data-button][data-size="md"]', { target: "Button", property: "border-radius", from: "var(--radius-md)", to: "var(--radius-full)", alsoMoves: 4 });
  const LEGEND = placed(LEGEND_CSS, "min-height: 34px", { target: "Legend", property: "min-height", from: "34px", to: "var(--height-lg)" });

  it("writes what `git apply` makes of the copy's diff, in the real files", () => {
    for (const record of [BUTTON, LEGEND, swap()]) {
      const save = planSave([record], { files: FILES });
      expect(save.refusals).toEqual([]);
      expect(save.tweaks).toEqual([{ record, savable: true }]);
      const file = record.file as string;
      expect(save.writes.map((write) => write.file)).toEqual([file]);
      const write = save.writes[0] as (typeof save.writes)[number];
      expect([...write.edits.keys()]).toEqual([record.line]);
      expect(write.text).toBe(applied(copyChanges([record], { files: FILES }), { [file]: FILES[file] as string })[file]);
      expect(lineAt(write.text, record.line as number)).toContain(record.to);
    }
  });

  it("saves beside token values, all or nothing across `tokens.ts` and the `.css`", () => {
    const save = planSave([value("space-lg", SPACE.lg, SPACE.lg + 2), BUTTON], { files: FILES });
    expect(save.writes.map((write) => write.file)).toEqual([UI_TOKENS, BUTTON_CSS]);
    const moved = planSave([value("space-lg", SPACE.lg + 1, SPACE.lg + 2), BUTTON], { files: FILES });
    expect(moved.writes).toEqual([]);
    expect(moved.refusals.map((refusal) => refusal.kind)).toEqual(["moved"]);
  });

  it("refuses a shifted line, even onto a look-alike declaration the edit alone would take, and a changed one, as moved", () => {
    const record = swap();
    const lines = (FILES[FOOTER_CSS] as string).split("\n");
    const at = (record.line as number) - 1;
    // A look-alike line inserted above: the record's line now holds it, and its edit alone would write it.
    const shifted = [...lines.slice(0, at), ".elsewhere { border-radius: var(--radius-2xl); }", ...lines.slice(at)];
    expect(editSwap(record, shifted)).not.toBeNull();
    const changed = lines.map((line, index) => (index === at ? `${line} /* edited */` : line));
    // And a file cut short above it: its line is gone, moved as surely.
    const cut = lines.slice(0, at);
    for (const text of [shifted, changed, cut]) {
      const save = planSave([record], { files: { ...FILES, [FOOTER_CSS]: text.join("\n") } });
      expect(save.writes).toEqual([]);
      expect(save.refusals).toEqual([{ kind: "moved", record, file: FOOTER_CSS, line: record.line as number, token: "Footer's border-radius" } satisfies SaveRefusal]);
    }
  });

  it("checks a CRLF `.css` and keeps its endings", () => {
    const crlf = (FILES[FOOTER_CSS] as string).replace(/\n/g, "\r\n");
    const save = planSave([swap()], { files: { ...FILES, [FOOTER_CSS]: crlf } });
    expect(save.refusals).toEqual([]);
    const text = save.writes[0]?.text as string;
    expect(text.split("\r\n").length).toBe(crlf.split("\r\n").length);
    expect(text).toContain("border-radius: var(--radius-xl); background: var(--tile);");
  });

  it("writes two swaps of one declaration to one token as one edit, and saves both", () => {
    const save = planSave([swap(), swap({ target: "FooterAgain" })], { files: FILES });
    expect(save.tweaks.map((tweak) => tweak.savable)).toEqual([true, true]);
    expect(save.refusals).toEqual([]);
    expect(save.writes.map((write) => write.text)).toEqual(planSave([swap()], { files: FILES }).writes.map((write) => write.text));
  });

  it("keeps two parts of one name swapped on one declaration to one token as two tweaks, one edit; the copy as it is for two names", () => {
    const save = planSave([swap(), swap()], { files: FILES });
    expect(save.tweaks.map((tweak) => tweak.savable)).toEqual([true, true]);
    expect(save.refusals).toEqual([]);
    expect(save.writes.map((write) => write.text)).toEqual(planSave([swap()], { files: FILES }).writes.map((write) => write.text));
    // Two lines in the header, as two names have, then the first one's diff and the second's described line.
    const copied = copyChanges([swap(), swap()], { files: FILES });
    expect(copied.split("\n")[0]).toBe("2 tweaks");
    expect(copied).toBe(copyChanges([swap(), swap({ target: "FooterAgain" })], { files: FILES }).replaceAll("FooterAgain", "Footer"));
    expect(JSON.parse(copyJSON([swap(), swap()], { files: FILES }))).toHaveLength(2);
  });

  it("says where savable swaps write one rule, whatever their parts' names, and nothing for one swap a rule", () => {
    const words = `2 of these swap one rule, border-radius at footer.css:${swap().line}: one edit.`;
    expect(oneEditWords([swap(), swap({ target: "FooterAgain" })])).toEqual([words]);
    expect(oneEditWords([swap(), swap()])).toEqual([words]);
    expect(oneEditWords([swap(), value("space-lg", SPACE.lg, SPACE.lg + 2)])).toEqual([]);
  });

  it("leaves two swaps of one declaration to different tokens to copy, and saves the rest", () => {
    const save = planSave([swap(), swap({ target: "FooterAgain", to: "var(--radius-lg)" }), value("space-lg", SPACE.lg, SPACE.lg + 2)], { files: FILES });
    expect(save.tweaks.map((tweak) => (tweak.savable ? "saved" : tweak.reason))).toEqual(["its rule is swapped twice", "its rule is swapped twice", "saved"]);
    expect(save.refusals).toEqual([]);
    expect(save.writes.map((write) => write.file)).toEqual([UI_TOKENS]);
    // The copy is as it was: the first one's diff, then the second's described line.
    expect(copyChanges([swap(), swap({ target: "FooterAgain", to: "var(--radius-lg)" })], { files: FILES })).toContain("FooterAgain (patterns/src/footer/footer.css): border-radius var(--radius-2xl) → var(--radius-lg)");
  });

  it("leaves a swap whose `to` isn't `var(--token)` unplaced, and places one that is", () => {
    // Pasted into the declaration: a backslash escapes the `;` after it, `/*` comments out the rest of the sheet, and a line separator makes `applyEdits` throw.
    const lines = (FILES[FOOTER_CSS] as string).split("\n");
    for (const to of ["0\\", "0/*", "0\u2028"]) {
      const record = swap({ to });
      expect(editSwap(record, lines)).toBeNull();
      const save = planSave([record], { files: FILES });
      expect(save.writes).toEqual([]);
      expect(save.refusals).toEqual([{ kind: "unplaced", record, words: `Footer (patterns/src/footer/footer.css): border-radius var(--radius-2xl) → ${to}` }]);
    }
    const record = swap({ to: "var(--x)" });
    expect(editSwap(record, lines)).not.toBeNull();
    const save = planSave([record], { files: FILES });
    expect(save.refusals).toEqual([]);
    expect(save.writes[0]?.text).toContain("border-radius: var(--x);");
  });

  describe("takes `from` only where it is a token or a whole literal of its declaration", () => {
    const CSS = "packages/ui/src/x/x.css";
    const REST = "\n.y { color: red; }\n";
    const planned = (lines: string[], line: number, property: string, from: string) => {
      const record: TokenSwapTweak = { kind: "token-swap", target: "X", theme: null, property, from, to: "var(--x)", file: CSS, line, written: lines[line - 1] };
      return { record, save: planSave([record], { files: { ...FILES, [CSS]: lines.join("\n") } }) };
    };
    const saved = (property: string, value: string, from: string) => planned(`.x { ${property}: ${value}; }${REST}`.split("\n"), 1, property, from);

    it.each([
      // An unclosed paren swallowed the CSS after it: `var(--avar(--x)`, and `varvar(--x)--a)`.
      ["gap", "var(--a)", ")"],
      ["gap", "var(--a)", "("],
      ["gap", "var(--a)", ""],
      ["gap", "var(--a)", "var("],
      ["gap", "var(--a)", "--a"],
      ["gap", "var(--a)", "--a)"],
      ["gap", "var(--a, 4px)", "4px"],
      ["gap", "var(--a, 4px)", "var(--a, 4px)"],
      ["gap", "calc(var(--a) + 1px)", "calc(var(--a) + 1px)"],
      // A piece of a value, or of its `!important`.
      ["width", "calc(100% - 20px)", "20px"],
      ["width", "calc(100% - 20px)", "calc(100%"],
      ["width", "calc(100% - 20px)", "-"],
      ["padding", "0 4px 8px", "0 4px"],
      ["padding", "0 4px", " "],
      ["padding", "0 4px", " 4px"],
      ["border-radius", "4px / 6px", "/"],
      ["transition-duration", "4px, 6px", ","],
      ["transition-duration", "4px, 6px", "4px,"],
      ["color", "#fff", "#"],
      ["gap", "4px !important", "!important"],
      ["gap", "4px !important", "important"],
      ["gap", "4px !important", "4px !important"],
      // A literal in a string, or after an escape, is no value, nor is a custom property's block.
      ["content", '"a 4px b"', "4px"],
      ["content", '") 4px ("', "4px"],
      ["fill", 'url("#g")', '"'],
      ["width", "4px \\ ", "\\"],
      ["--p", "{ a", "{"],
    ])("leaves `%s: %s` from `%s` unplaced", (property, value, from) => {
      const { record, save } = saved(property, value, from);
      expect(save.writes).toEqual([]);
      expect(save.refusals).toEqual([{ kind: "unplaced", record, words: expect.stringContaining(`${property} ${from} → var(--x)`) as string }]);
    });

    it.each([
      // A token, wherever it is named: alone, in a shorthand, twice, in a formula.
      ["gap", "var(--a)", "var(--a)", "var(--x)"],
      ["padding", "0 var(--space-sm)", "var(--space-sm)", "0 var(--x)"],
      ["padding", "var(--a) var(--b) var(--a)", "var(--a)", "var(--x) var(--b) var(--x)"],
      ["min-height", "max(var(--height-lg), calc(var(--loupe-px) * 36))", "var(--height-lg)", "max(var(--x), calc(var(--loupe-px) * 36))"],
      ["box-shadow", "inset 0 0 0 1px var(--edge), var(--lift-card)", "var(--lift-card)", "inset 0 0 0 1px var(--edge), var(--x)"],
      ["gap", "var(--a)!important", "var(--a)", "var(--x)!important"],
      // A literal, the whole value.
      ["opacity", "0.45", "0.45", "var(--x)"],
      ["min-height", "34px", "34px", "var(--x)"],
      ["margin-top", "-1px", "-1px", "var(--x)"],
      ["width", "100%", "100%", "var(--x)"],
      ["color", "transparent", "transparent", "var(--x)"],
      ["fill", 'url("#g")', 'url("#g")', "var(--x)"],
      ["color", "rgba(0, 0, 0, 0.5)", "rgba(0, 0, 0, 0.5)", "var(--x)"],
      ["width", "calc(100% - (20px + 1em))", "calc(100% - (20px + 1em))", "var(--x)"],
      ["border-top-left-radius", "4px 6px", "4px 6px", "var(--x)"],
      ["box-shadow", "rgb(0, 0, 0) 0px 1px 2px 0px, red 0px 0px 1px 0px", "rgb(0, 0, 0) 0px 1px 2px 0px, red 0px 0px 1px 0px", "var(--x)"],
      ["gap", "4px !important", "4px", "var(--x) !important"],
      ["border-top-left-radius", "4px 6px!important", "4px 6px", "var(--x)!important"],
      ["gap", "/* was 4px */ 4px /* tight */", "4px", "/* was 4px */ var(--x) /* tight */"],
      // A literal, one value of a list, everywhere the list has it.
      ["padding", "4px 4px", "4px", "var(--x) var(--x)"],
      ["padding", "14px 4px 4px", "4px", "14px var(--x) var(--x)"],
      ["border-radius", "4px / 4px", "4px", "var(--x) / var(--x)"],
      ["border-radius", "4px/4px", "4px", "var(--x)/var(--x)"],
      ["transition-duration", "4px, 6px, 4px", "4px", "var(--x), 6px, var(--x)"],
      ["border-color", "rgb(0, 0, 0) rgb(0, 0, 0)", "rgb(0, 0, 0)", "var(--x) var(--x)"],
    ])("places `%s: %s` from `%s`", (property, value, from, to) => {
      const { save } = saved(property, value, from);
      expect(save.refusals).toEqual([]);
      expect(save.writes.map((write) => write.text)).toEqual([`.x { ${property}: ${to}; }${REST}`]);
    });

    it("reads a `/*` in a string above the line as no comment", () => {
      for (const string of ['"/*"', "'/*'", '"\\"/*"']) {
        const above = `.a { content: ${string}; }`;
        const { save } = planned([above, ".x { gap: 4px; }"], 2, "gap", "4px");
        expect(save.writes.map((write) => write.text)).toEqual([`${above}\n.x { gap: var(--x); }`]);
      }
    });

    it.each([
      ["opened above it", [".x {", "  /* was", "  gap: 4px */", "  color: red;", "}"]],
      ["holding an apostrophe", [".x {", "  /* it's", "  gap: 4px */", "  color: red;", "}"]],
      // `/*/` opens a comment and ends none: read from the string's `/*`, it would end one.
      ["opened after a string that holds a `/*`", ['.a { content: "/*"; }', "  /*/ was", "  gap: 4px */", "  color: red;", "}"]],
      ["opened above it and ended below", [".x {", "  /* was", "  gap: 4px;", "  */", "}"]],
      // The escaped quote pairs with the comment's first, and the comment's start is missed.
      ["opened after an escaped quote", ["", '.a\\"b { /* "x" was', "  gap: 4px */", "  color: red;", "}"]],
    ])("leaves a line of a comment %s unplaced", (_, lines) => {
      for (const from of ["4px", "*", "4px */"]) {
        const { save } = planned(lines, 3, "gap", from);
        expect(save.writes).toEqual([]);
        expect(save.refusals.map((refusal) => refusal.kind)).toEqual(["unplaced"]);
      }
    });
  });

  it("says what else it moves, in the header and in Copy as JSON, which never carries `written`", () => {
    expect(headerLine(BUTTON)).toBe("Button: border-radius var(--radius-md) → var(--radius-full) (also moves 4 parts)");
    expect(copyChanges([BUTTON], { files: FILES }).split("\n")[2]).toBe("- Button: border-radius var(--radius-md) → var(--radius-full) (also moves 4 parts)");
    const [listed] = JSON.parse(copyJSON([BUTTON, LEGEND], { files: FILES })) as Record<string, unknown>[];
    expect(listed).toEqual({ kind: "token-swap", target: "Button", theme: null, from: "var(--radius-md)", to: "var(--radius-full)", property: "border-radius", alsoMoves: 4, file: BUTTON_CSS, line: BUTTON.line });
    expect(copyJSON([BUTTON], { files: FILES })).not.toContain("written");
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
    expect(copyChanges(records, { files: { [UI_TOKENS]: SPACE_LF }, title: "Button, Variants" })).toMatchInlineSnapshot(`
      "4 tweaks in Button, Variants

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
