// Tweak mode's theme-bound values (`themed.ts`): a colour role chosen among its ramp's steps at the
// alpha it is written at, a shadow among its theme's lifts or none, each from its theme's block of
// `tokens.ts` as written; set on its own theme's board alone; kept per theme as a frame's tweaks,
// copied into its theme's block, and taken by `git apply --check` on the real file.

import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { COLOR, RAMPS, SHADOW } from "../../../../src/tokens.js";
import { copyChanges, copyJSON, copyOne } from "../copy/index.js";
import { UI_TOKENS } from "../copy/tokens-source.js";
import { editKey, hostValues } from "./editable.js";
import { changesOf, forgetTweaks, setTweak, tweaksOf } from "./state.js";
import { isThemedEditable, stepOf, themedOf } from "./themed.js";

const TOKENS = Object.values(import.meta.glob<string>("../../../../src/tokens.ts", { query: "?raw", import: "default", eager: true }))[0] as string;
const FILES = { [UI_TOKENS]: TOKENS };

/** The repository's root, from this folder. */
const ROOT = new URL("../../../../../../", import.meta.url).pathname;

/** Whether `git apply --check` takes a patch against this checkout. */
function applies(patch: string): boolean {
  const folder = mkdtempSync(join(tmpdir(), "loupe-themed-"));
  try {
    const file = join(folder, "change.patch");
    writeFileSync(file, patch);
    execFileSync("git", ["apply", "--check", file], { cwd: ROOT, stdio: "pipe" });
    return true;
  } catch {
    return false;
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

describe("the colours Tweak mode edits", () => {
  it("reads a colour role in each theme as tokens.ts writes it, among its ramp's steps, lightest first", () => {
    expect(themedOf("well", "dark")).toMatchObject({ token: "well", theme: "dark", kind: "colour", from: "grey[20]", label: "well, dark" });
    expect(themedOf("well", "light")).toMatchObject({ from: "stone[98]", label: "well, light" });
    expect(themedOf("well", "light")?.steps.map((step) => step.name)).toEqual(Object.keys(RAMPS.stone).sort((a, b) => Number(b) - Number(a)).map((step) => `stone[${step}]`));
    expect(stepOf(themedOf("well", "dark") as NonNullable<ReturnType<typeof themedOf>>, "grey[24]")).toEqual({ source: "grey[24]", value: RAMPS.grey[24], name: "grey[24]" });
  });

  it("keeps a faded role's alpha on every step it offers", () => {
    const edge = themedOf("edge", "dark");
    expect(edge?.from).toBe("alpha(grey[100], 0.07)");
    expect(stepOf(edge as NonNullable<typeof edge>, "alpha(grey[84], 0.07)")).toEqual({ source: "alpha(grey[84], 0.07)", value: "oklch(0.8328 0 0 / 0.07)", name: "grey[84]" });
  });

  it("offers every colour role written as a ramp step, its step drawing what the module draws; none written otherwise", () => {
    const unedited: string[] = [];
    for (const theme of ["light", "dark"] as const) {
      for (const [role, value] of Object.entries(COLOR[theme])) {
        const edit = themedOf(role, theme);
        if (!edit) {
          unedited.push(`${role}, ${theme}`);
          continue;
        }
        expect(stepOf(edit, edit.from)?.value, `${role}, ${theme}`).toBe(value);
      }
    }
    expect(unedited).toEqual(["focus-wash, dark"]);
  });
});

describe("the shadows Tweak mode edits", () => {
  it("offers a shadow its theme's lifts, each once by what it draws, then none", () => {
    const card = themedOf("lift-card", "light");
    expect(card).toMatchObject({ kind: "shadow", label: "lift-card, light" });
    expect(card?.steps.map((step) => step.name)).toEqual([...Object.keys(SHADOW.light), "none"]);
    expect(card?.steps.map((step) => step.value)).toEqual([...Object.values(SHADOW.light), "none"]);
    expect(card?.from.startsWith("`0 0 0 1px ${alpha(pine[24], 0.06)}")).toBe(true);
    // Dark draws three lifts as none: one step.
    expect(themedOf("lift-bar", "dark")?.steps.map((step) => step.name)).toEqual(["none", "lift-popover", "lift-window", "lift-handle"]);
    expect(themedOf("lift-bar", "dark")?.from).toBe('"none"');
  });

  it("leaves a token that is no colour or shadow to editable.ts", () => {
    for (const token of ["space-lg", "font-control", "duration-hover", "page-ink", "nope"]) expect(isThemedEditable(token), token).toBe(false);
  });
});

describe("a theme-bound tweak", () => {
  afterEach(forgetTweaks);
  const part = { name: "Button", theme: "dark" as const, path: [0] };

  it("draws on its own theme's board alone, as its step draws", () => {
    const changes = [
      { token: "well", theme: "dark" as const, to: "grey[24]" },
      { token: "lift-card", theme: "light" as const, to: themedOf("lift-card", "light")?.steps[1]?.source as string },
      { token: "space-lg", theme: null, to: 12 },
    ];
    expect(hostValues(changes, "dark")).toEqual({ "--well": RAMPS.grey[24], "--space-lg": "12px" });
    expect(hostValues(changes, "light")).toEqual({ "--lift-card": SHADOW.light["lift-popover"], "--space-lg": "12px" });
    // A step the token doesn't offer draws nothing.
    expect(hostValues([{ token: "well", theme: "dark", to: "red[64]" }], "dark")).toEqual({});
    // Motion (T5) is theme-free: a duration and a curve go on both boards, a colour on its own board alone.
    const moving = [
      { token: "well", theme: "dark" as const, to: "grey[24]" },
      { token: "duration-hover", to: 480 },
      { token: "ease-out", to: "cubic-bezier(0.3, 0, 0, 1)" },
    ];
    expect(hostValues(moving, "dark")).toEqual({ "--well": RAMPS.grey[24], "--duration-hover": "480ms", "--ease-out": "cubic-bezier(0.3, 0, 0, 1)" });
    expect(hostValues(moving, "light")).toEqual({ "--duration-hover": "480ms", "--ease-out": "cubic-bezier(0.3, 0, 0, 1)" });
  });

  it("is a tweak per theme, keyed by it, its record in that theme", () => {
    setTweak("button/variants", { token: "well", theme: "dark", from: "grey[20]", to: "grey[24]", part });
    setTweak("button/variants", { token: "well", theme: "light", from: "stone[98]", to: "stone[96]", part });
    setTweak("button/variants", { token: "well", theme: "dark", from: "grey[24]", to: "grey[26]", part });
    expect(tweaksOf("button/variants").map((tweak) => [tweak.key, tweak.record.theme, tweak.record.from, tweak.record.to])).toEqual([
      [editKey("well", undefined, "dark"), "dark", "grey[20]", "grey[26]"],
      ["well:light", "light", "stone[98]", "stone[96]"],
    ]);
    expect(changesOf(tweaksOf("button/variants"))[0]).toEqual({ token: "well", field: undefined, theme: "dark", to: "grey[26]" });
    // Changed back, it is none.
    setTweak("button/variants", { token: "well", theme: "dark", from: "grey[26]", to: "grey[20]", part });
    expect(tweaksOf("button/variants").map((tweak) => tweak.key)).toEqual(["well:light"]);
  });

  it("keeps a shadow's first name with its first value", () => {
    const card = themedOf("lift-card", "light") as NonNullable<ReturnType<typeof themedOf>>;
    const [, popover, window] = card.steps;
    setTweak("button/variants", { token: "lift-card", theme: "light", from: card.from, to: popover?.source as string, names: { from: "lift-card", to: "lift-popover" }, part });
    setTweak("button/variants", { token: "lift-card", theme: "light", from: card.from, to: window?.source as string, names: { from: "lift-popover", to: "lift-window" }, part });
    expect(tweaksOf("button/variants")[0]?.record).toMatchObject({ from: card.from, to: window?.source, names: { from: "lift-card", to: "lift-window" } });
  });

  it("copies into its theme's block of COLOR or SHADOW, the header naming the theme, and git apply takes it", () => {
    const card = themedOf("lift-card", "light") as NonNullable<ReturnType<typeof themedOf>>;
    const popover = card.steps[1] as NonNullable<(typeof card.steps)[number]>;
    setTweak("button/variants", { token: "well", theme: "dark", from: "grey[20]", to: "grey[24]", part, alsoMoves: 2 });
    setTweak("button/variants", { token: "well", theme: "light", from: "stone[98]", to: "stone[96]", part });
    setTweak("button/variants", { token: "edge", theme: "dark", from: "alpha(grey[100], 0.07)", to: "alpha(grey[84], 0.07)", part });
    setTweak("button/variants", { token: "lift-card", theme: "light", from: card.from, to: popover.source, names: { from: "lift-card", to: "lift-popover" }, part });
    const records = tweaksOf("button/variants").map(({ record }) => record);
    const text = copyChanges(records, { files: FILES, title: "Button, Variants" });
    expect(text.split("\n\n")[1]).toBe(
      [
        "- well, dark: grey[20] → grey[24] (also moves 2 parts)",
        "- well, light: stone[98] → stone[96]",
        "- edge, dark: alpha(grey[100], 0.07) → alpha(grey[84], 0.07)",
        "- lift-card, light: lift-card → lift-popover",
      ].join("\n"),
    );
    expect(text).toContain("\n-    well: grey[20],\n+    well: grey[24],\n");
    expect(text).toContain("\n-  well: stone[98],\n+  well: stone[96],\n");
    expect(text).toContain("\n+    edge: alpha(grey[84], 0.07),\n");
    expect(text).toContain(`\n+  "lift-card": ${popover.source},\n`);
    expect(applies(text)).toBe(true);
    expect(copyOne(records[0] as (typeof records)[number], { files: FILES })).toMatch(/^- well, dark: grey\[20\] → grey\[24\] \(also moves 2 parts\)\n\ndiff --git /);
    const json = JSON.parse(copyJSON(records, { files: FILES })) as { target: string; theme: string; to: string; names?: object; line: number }[];
    expect(json.map(({ target, theme, to }) => [target, theme, to])).toEqual([
      ["well", "dark", "grey[24]"],
      ["well", "light", "stone[96]"],
      ["edge", "dark", "alpha(grey[84], 0.07)"],
      ["lift-card", "light", popover.source],
    ]);
    expect(json[3]?.names).toEqual({ from: "lift-card", to: "lift-popover" });
    expect(TOKENS.split("\n")[(json[0]?.line as number) - 1]).toBe("    well: grey[20],");
  });
});
