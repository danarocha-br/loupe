// A printed command holds only what a POSIX shell, cmd.exe and PowerShell all read alike, whatever the repository's
// folders are called. The names are strings: Windows can't make most of these folders.

import { execFileSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { commandText, installedBinCommand, loupeCommand, type PrintedCommand, REPO_ROOT } from "./command-line.js";
import { APP_FOLDER, PRODUCT_LAYER } from "./names.js";
import { npm } from "./package-manager/npm.js";
import { pnpm } from "./package-manager/pnpm.js";
import { howToApply } from "./proposal/types.js";
import { posixShell } from "../test/any-system.mjs";

const layer = PRODUCT_LAYER.path;

/** Names that a shell reads as more than a name, bare or in its quotes. */
const HOSTILE = [
  "a&calc&",
  "a|calc",
  "%PATH%",
  "a^b",
  "a;calc",
  "$(calc)",
  "$HOME",
  "`calc`",
  "it's",
  'a"b',
  'a" & calc & "',
  "a & calc",
  "a\ncalc",
  "a\r\ncalc",
  "a\u2028calc",
  "a>b",
  "a<b",
  "a(b)",
  "a,b",
  "a{b}",
  "a#b",
  "a!b!",
  "a*b",
  "~",
  "a\\b",
  "a\tb",
  // Windows can turn these into `"` and `|` on their way to a program.
  "a\u201dcalc",
  "a\uff5ccalc",
  "é",
];

/** What the two shells that read quotes apart agree on: plain words, and double quotes that hold nothing but plain words and spaces. */
const PLAIN = /^(?:[A-Za-z0-9._/@-]+|"[A-Za-z0-9._/@ -]+"|&&|<layer>)(?: (?:[A-Za-z0-9._/@-]+|"[A-Za-z0-9._/@ -]+"|&&|<layer>))*$/;

const PRINTERS: [string, (paths: { app: string; layer: string }) => PrintedCommand][] = [
  ["pnpm", (paths) => loupeCommand("generate", paths, pnpm)],
  ["npm", (paths) => loupeCommand("generate", paths, npm)],
  ["the installed bin", (paths) => installedBinCommand("generate", paths, "../../node_modules/.bin/loupe")],
];

describe.each(PRINTERS)("the command %s runs", (_, print) => {
  it.each(HOSTILE)("leaves out an app's folder called %j, and names it on one line", (name) => {
    const { text, from } = print({ app: `apps/${name}`, layer });
    expect(text).toMatch(PLAIN);
    // The command for an app at the root: nothing of the folder is left in it.
    expect(text).toBe(print({ app: "", layer }).text);
    expect(from.startsWith('the app\'s folder "apps/')).toBe(true);
    expect(from).not.toMatch(/[\r\n\t\u2028]/);
    expect(from).not.toContain(REPO_ROOT);
  });

  it.each(HOSTILE)("leaves out a layer's folder called %j, and says what stands for it", (name) => {
    const { text, from } = print({ app: "apps/web", layer: `layers/${name}` });
    expect(text).toMatch(PLAIN);
    expect(text).toBe(`${print({ app: "apps/web", layer }).text} --out <layer>`);
    expect(from.startsWith(`${REPO_ROOT} (<layer> is the path from the app's folder to "../../layers/`)).toBe(true);
    expect(from).not.toMatch(/[\r\n\t\u2028]/);
  });

  it("keeps a layer it can print beside an app it can't", () => {
    const { text, from } = print({ app: "apps/a&b", layer: "apps/a&b/loupe layer" });
    expect(text).toBe(`${print({ app: "", layer }).text} --out "loupe layer"`);
    expect(from).toBe('the app\'s folder "apps/a&b"');
  });
});

describe("a layer whose path the command can't print", () => {
  it("says the --out value from the app for a layer outside it", () => {
    expect(loupeCommand("generate", { app: "apps/web", layer: "layers/foo(bar)" }, pnpm)).toEqual({
      text: "pnpm -C apps/web exec loupe generate --out <layer>",
      from: `${REPO_ROOT} (<layer> is the path from the app's folder to "../../layers/foo(bar)")`,
    });
  });

  it("says the --out value from the app for a layer inside it", () => {
    expect(loupeCommand("generate", { app: "apps/web", layer: "apps/web/loupe (old)" }, pnpm)).toEqual({
      text: "pnpm -C apps/web exec loupe generate --out <layer>",
      from: `${REPO_ROOT} (<layer> is the path from the app's folder to "loupe (old)")`,
    });
  });
});

describe("a folder with a space", () => {
  it("is printed in double quotes, the ones every shell reads", () => {
    const paths = { app: "apps/my app", layer: "layers/product layer" };
    expect(PRINTERS.map(([, print]) => print(paths))).toEqual([
      { text: 'pnpm -C "apps/my app" exec loupe generate --out "../../layers/product layer"', from: REPO_ROOT },
      { text: 'npm exec --no -w "apps/my app" -- loupe generate --out "../../layers/product layer"', from: REPO_ROOT },
      { text: 'cd "apps/my app" && ../../node_modules/.bin/loupe generate --out "../../layers/product layer"', from: REPO_ROOT },
    ]);
  });

  it("reaches the command as one argument", () => {
    const { text } = loupeCommand("generate", { app: "apps/Web  App", layer: "layers/product layer" }, pnpm);
    const argv = execFileSync(posixShell(), ["-c", `set -- ${text}; printf '%s\\n' "$@"`], { encoding: "utf8" });
    expect(argv.split("\n").slice(0, -1)).toEqual(["pnpm", "-C", "apps/Web  App", "exec", "loupe", "generate", "--out", "../../layers/product layer"]);
  });
});

describe("a folder a program or PowerShell reads as its own", () => {
  it("is left out when it starts as an option does, at the root of the repo", () => {
    expect(loupeCommand("generate", { app: "--dir=x", layer }, pnpm).from).toBe('the app\'s folder "--dir=x"');
    expect(loupeCommand("generate", { app: "-x", layer }, pnpm)).toEqual({ text: "pnpm exec loupe generate", from: 'the app\'s folder "-x"' });
    // Only the first character counts.
    expect(loupeCommand("generate", { app: "apps/-x", layer }, pnpm).text).toBe("pnpm -C apps/-x exec loupe generate");
  });

  it("is quoted when it starts with the @ PowerShell splats", () => {
    expect(loupeCommand("generate", { app: "@web", layer }, pnpm).text).toBe('pnpm -C "@web" exec loupe generate');
  });
});

describe("commandText", () => {
  it("refuses an argument it can't print, rather than print it", () => {
    for (const name of HOSTILE) expect(() => commandText({ argv: ["pnpm", "-C", name], cwd: "." }), name).toThrow("can't be printed in a command");
  });
});

describe("a Proposal's rules", () => {
  // A Proposal's own names hold no space, quote, backtick, `;`, `|`, `%` or `^`; these are the rest that a shell reads.
  it.each(["a&calc&", "$(calc)", "a!b", "é"])("print no command with a folder called %j, and say where to run it", (name) => {
    const rules = howToApply({ app: `apps/${name}`, layer: `apps/${name}/${APP_FOLDER.path}` }, "pnpm");
    expect(rules).toContain(`run \`pnpm exec loupe locate --out ${APP_FOLDER.path}\` from the app's folder "apps/${name}" with this whole Proposal`);
    const spans = [...rules.matchAll(/`([^`]*)`/g)].map((match) => match[1]);
    expect(spans.filter((span) => span?.includes(name))).toEqual([]);
  });

  it("say nothing more where the command runs from the repo root", () => {
    expect(howToApply({ app: "apps/web", layer }, "pnpm")).toContain("run `pnpm -C apps/web exec loupe locate` with this whole Proposal");
  });
});
