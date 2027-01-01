// A printed command holds only what a POSIX shell, cmd.exe and PowerShell all read alike, whatever the repository's
// folders are called. The names are strings: Windows can't make most of these folders.

import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { commandText, installedBinCommand, loupeCommand, type PrintedCommand, REPO_ROOT } from "./command-line.js";
import { generateCommand } from "./layer-status.js";
import { APP_FOLDER, PRODUCT_LAYER } from "./names.js";
import { npm } from "./package-manager/npm.js";
import { pnpm } from "./package-manager/pnpm.js";
import { howToApply } from "./proposal/types.js";
import { posixShell, removeScratch, windows } from "../test/any-system.mjs";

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
const PLAIN = /^(?:[A-Za-z0-9._/@-]+|"[A-Za-z0-9._/@ -]+"|<layer>)(?: (?:[A-Za-z0-9._/@-]+|"[A-Za-z0-9._/@ -]+"|<layer>))*$/;

const PRINTERS: [string, (paths: { app: string; layer: string }) => PrintedCommand][] = [
  ["pnpm", (paths) => loupeCommand("generate", paths, pnpm)],
  ["npm", (paths) => loupeCommand("generate", paths, npm)],
  ["the installed bin", (paths) => installedBinCommand("generate", paths, "../../node_modules/@danarocha/loupe/dist/bin.js")],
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
    const printable = print({ app: "apps/web", layer });
    expect(text).toBe(`${printable.text} --out <layer>`);
    expect(from.startsWith(`${printable.from} (<layer> is the path from the app's folder to "../../layers/`)).toBe(true);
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
      { text: 'node ../../node_modules/@danarocha/loupe/dist/bin.js generate --out "../../layers/product layer"', from: 'the app\'s folder "apps/my app"' },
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

describe("the installed bin", () => {
  // No `cd`: the folder is said in words, as it is for an app whose name can't be printed.
  it("is run by node from the app's folder, or from the root for an app there", () => {
    const bin = "node_modules/@danarocha/loupe/dist/bin.js";
    expect(installedBinCommand("generate", { app: "apps/web", layer }, `../../${bin}`)).toEqual({
      text: `node ../../${bin} generate`,
      from: 'the app\'s folder "apps/web"',
    });
    expect(installedBinCommand("generate", { app: "", layer: APP_FOLDER.path }, bin)).toEqual({ text: `node ${bin} generate`, from: REPO_ROOT });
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
    expect(rules).toContain(`run \`pnpm exec loupe locate --out ${APP_FOLDER.path} "<file>"\` from the app's folder "apps/${name}", with`);
    const spans = [...rules.matchAll(/`([^`]*)`/g)].map((match) => match[1]);
    expect(spans.filter((span) => span?.includes(name))).toEqual([]);
  });

  it("say nothing more where the command runs from the repo root", () => {
    expect(howToApply({ app: "apps/web", layer }, "pnpm")).toContain('run `pnpm -C apps/web exec loupe locate "<file>"`, with');
  });

  // PowerShell refuses `<`, and the command runs in the app's folder, where a relative path would be read from.
  it.each([
    ["pnpm", { app: "apps/web", layer }],
    ["npm", null],
    [null, { app: "apps/web", layer }],
  ] as const)("name the Proposal's file by its absolute path, and redirect nothing (%s)", (packageManager, install) => {
    const rules = howToApply(install, packageManager);
    const spans = [...rules.matchAll(/`([^`]*)`/g)].map((match) => match[1] ?? "");
    const commands = spans.filter((span) => span.includes("loupe locate"));
    expect(commands.length).toBeGreaterThanOrEqual(2);
    for (const command of commands) expect(command).toContain('"<file>"');
    expect(commands.at(-1)).toContain('--check "<file>"');
    expect(rules).toContain("with that file's absolute path for `<file>`, escaping anything your shell would expand.");
    expect(spans.filter((span) => / < /.test(span))).toEqual([]);
  });
});

// What the text claims, in the shells themselves: CI's windows job runs these. pnpm and npm are the runner's own, with
// their Windows shims; a stand-in takes the place of the installed `loupe`, and says what reached it and where it ran.
describe.runIf(windows)("in cmd.exe and Windows PowerShell", () => {
  const SHELLS = ["cmd.exe", "powershell.exe"] as const;
  type Shell = (typeof SHELLS)[number];
  const REPORT = "console.log(JSON.stringify({ args: process.argv.slice(2), cwd: process.cwd() }));\n";
  let root: string;
  let file: string;

  beforeAll(() => {
    root = mkdtempSync(path.join(tmpdir(), "loupe shell "));
    file = path.join(root, "a Proposal.md");
    const put = (at: string, text: string) => {
      mkdirSync(path.dirname(path.join(root, at)), { recursive: true });
      writeFileSync(path.join(root, at), text);
    };
    put("package.json", JSON.stringify({ name: "root", private: true, workspaces: ["apps/web"] }));
    put("apps/web/package.json", JSON.stringify({ name: "web", version: "0.0.0", private: true }));
    put("apps/my app/.keep", "");
    put("node_modules/@danarocha/loupe/dist/bin.js", REPORT);
    // As a package manager links a bin on Windows: a `.cmd` shim, and a file of the bare name beside it.
    for (const bins of ["node_modules/.bin", "apps/web/node_modules/.bin"]) {
      put(`${bins}/report.js`, REPORT);
      put(`${bins}/loupe`, "#!/bin/sh\n");
      put(`${bins}/loupe.cmd`, '@node "%~dp0report.js" %*\r\n');
    }
  });
  afterAll(() => removeScratch(root));

  /** `text` as typed into `shell` at the root, or in `cwd`: what reached the stand-in, or null when nothing did. */
  function typed(shell: Shell, text: string, cwd = root): { args: string[]; cwd: string } | null {
    const run =
      shell === "cmd.exe"
        ? spawnSync(text, { shell, cwd, encoding: "utf8" })
        : spawnSync(shell, ["-NoProfile", "-NonInteractive", "-EncodedCommand", Buffer.from(text, "utf16le").toString("base64")], { cwd, encoding: "utf8" });
    const line = run.stdout.split("\n").find((printed) => printed.startsWith("{"));
    return line === undefined ? null : (JSON.parse(line) as { args: string[]; cwd: string });
  }

  const sameFolder = (ran: string | undefined, folder: string) => expect(realpathSync.native(ran ?? "")).toBe(realpathSync.native(path.join(root, folder)));

  // `--check` has to reach `loupe`: npm takes it for itself where PowerShell drops the `--` before it.
  it.each(SHELLS.flatMap((shell) => (["pnpm", "npm"] as const).map((manager) => [manager, shell] as const)))(
    "runs a Proposal's %s command, the file's path in it: %s",
    (manager, shell) => {
      // A Proposal's own paths hold no space, so the one here is the file's.
      const rules = howToApply({ app: "apps/web", layer }, manager);
      const printed = /`((?:pnpm|npm) [^`]*--check [^`]*)`/.exec(rules)?.[1] ?? "";
      expect(printed).toContain('loupe locate --check "<file>"');
      const ran = typed(shell, printed.replace("<file>", file));
      expect(ran?.args).toEqual(["locate", "--check", file]);
      sameFolder(ran?.cwd, "apps/web");
    },
    60_000,
  );

  it.each(SHELLS)("runs the installed bin's command from the folder it names: %s", (shell) => {
    const app = path.join(root, "apps/my app");
    // `root` has no lockfile and no `packageManager` field, so there is no Package manager to name.
    const { text, from } = generateCommand({ root, adaptList: path.join(root, "layers/product layer/adapt-list.json"), app });
    expect(from).toBe('the app\'s folder "apps/my app"');
    const ran = typed(shell, text, app);
    expect(ran?.args).toEqual(["generate", "--out", "../../layers/product layer"]);
    sameFolder(ran?.cwd, "apps/my app");
  }, 30_000);

  // The forms Loupe printed before run nothing, so the tests above can fail. cmd.exe's is the `/`: the same line with
  // `\` runs.
  it.each([
    ["powershell.exe", "pnpm -C apps/web exec loupe locate < file"],
    ["powershell.exe", 'cd "apps/my app" && ..\\..\\node_modules\\.bin\\loupe generate'],
    ["cmd.exe", 'cd "apps/my app" && ../../node_modules/.bin/loupe generate'],
  ] as const)("%s runs nothing of the old form %s", (shell, text) => {
    writeFileSync(path.join(root, "apps/web/file"), "");
    expect(typed(shell, text)).toBeNull();
  }, 30_000);

  it("cmd.exe runs that old form written with a backslash", () => {
    expect(typed("cmd.exe", 'cd "apps/my app" && ..\\..\\node_modules\\.bin\\loupe generate')?.args).toEqual(["generate"]);
  }, 30_000);
});
