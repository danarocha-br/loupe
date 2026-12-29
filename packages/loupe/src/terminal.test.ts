// What the CLI prints of the checkout's own names. A folder and a package here are named with the characters a terminal
// acts on: they are on disk under those names, and no line holds them as they are.

import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { main, run } from "./cli.js";
import { commit, committedRepo, type Files, installable, LEDGER, link } from "./compat/repo.fixture.js";
import { loupe } from "./json.fixture.js";
import { blockForTerminal, lineForTerminal } from "./terminal.js";
import { windows } from "../test/any-system.mjs";

/** Sets the clipboard (OSC 52), rings, clears the screen with a one-byte CSI, and turns the text round. */
const HOSTILE = "\u001b]52;c;aGk=\u0007\u009b2J\u202e";
/** `HOSTILE` as the app's folder holds it: Windows forbids the characters below U+0020 in a name. */
const APP = `apps/web${windows ? "\u009b2J\u202e" : HOSTILE}`;
const SHOWN = windows ? "apps/web\\u009b2J\\u202e" : "apps/web\\u001b]52;c;aGk=\\u0007\\u009b2J\\u202e";
/** All that breaks a line or that a terminal acts on: a printed line holds none of it. */
const ACTS = /[\u0000-\u001f\u007f-\u009f\u061c\u200e\u200f\u2028\u2029\u202a-\u202e\u2066-\u2069]/u;

/** The fixture's workspace, its app's folder and name holding `HOSTILE`. */
function hostileRepo(): string {
  const root = committedRepo();
  renameSync(path.join(root, "apps/web"), path.join(root, APP));
  const file = path.join(root, APP, "package.json");
  writeFileSync(file, `${JSON.stringify({ ...JSON.parse(readFileSync(file, "utf8")), name: `web${HOSTILE}` }, null, 2)}\n`);
  commit(root, "hostile names");
  return root;
}

/** Each of `lines` is one line a terminal only prints, and `holding` is in them. */
const shown = (lines: readonly string[], holding = SHOWN) => {
  for (const line of lines) expect(line, JSON.stringify(line)).not.toMatch(ACTS);
  expect(lines.join("\n")).toContain(holding);
};

describe("what the CLI prints of the checkout's names", () => {
  it("is escaped by every command, while the files keep their names", async () => {
    const root = hostileRepo();
    for (const argv of [
      ["check", "--app", APP],
      ["init", "--app", APP],
    ]) {
      const { code, out, err, printed } = await loupe(root, argv);
      expect(code, printed.join("\n")).toBe(0);
      shown([...out, ...err]);
    }
    expect(existsSync(path.join(root, LEDGER))).toBe(true);
    expect(JSON.parse(readFileSync(path.join(root, LEDGER), "utf8")).productLayer.app).toBe(APP);

    link(root, undefined, APP);
    for (const argv of [["doctor"], ["generate", "--check"]]) {
      const { printed } = await loupe(root, argv);
      for (const line of printed) expect(line, JSON.stringify(line)).not.toMatch(ACTS);
    }
    commit(root, "init");
    const removed = await loupe(root, ["remove"], { install: () => 0 });
    expect(removed.code, removed.printed.join("\n")).toBe(0);
    shown(removed.printed);
  });

  it("is escaped in a question, and in an error nobody expected", async () => {
    const root = hostileRepo();
    const lines: string[] = [];
    const print = (line: string) => lines.push(line);
    const io = {
      out: print,
      err: print,
      ask: async (question: string) => {
        print(question);
        return "";
      },
      cwd: root,
      nodeVersion: "22.22.2",
    };
    expect((await loupe(root, ["init", "--app", APP])).code).toBe(0);
    commit(root, "init");
    link(root, undefined, APP);
    const code = await main(["doctor", "--build"], {
      ...io,
      build: async () => {
        throw new Error(`no such file, open '${APP}/next.config.ts'`);
      },
    });
    expect(code).toBe(1);
    shown(lines);
    await expect(run(["doctor", "--build"], { ...io, build: async () => Promise.reject(new Error(HOSTILE)) })).rejects.toThrow(HOSTILE);
  });

  it("keeps the real value in the JSON Result, as JSON writes it", async () => {
    const root = hostileRepo();
    const { out, err } = await loupe(root, ["check", "--json", "--app", APP]);
    expect(out).toHaveLength(1);
    // Indented JSON, its own line breaks kept.
    expect(out[0]).toContain("\n  ");
    for (const line of (out[0] ?? "").split("\n")) expect(line).not.toMatch(ACTS);
    expect(JSON.parse(out[0] ?? "").details.app).toBe(APP);
    shown(err);
  });
});

describe("a name with a line break in it", () => {
  const NAME = "@repo/design\nsystem";
  const ON_ONE_LINE = "@repo/design\\nsystem";
  const DESIGN_SYSTEM = "packages/design-system/package.json";
  const web = (...designSystems: string[]): Files => ({
    "apps/web/package.json": {
      ...(installable["apps/web/package.json"] as object),
      dependencies: { next: "16.3.6", react: "19.2.4", ...Object.fromEntries(designSystems.map((name) => [name, "workspace:*"])) },
    },
  });
  /** The fixture's workspace, its design system named `NAME`. */
  const named = (files: Files = {}) =>
    committedRepo({ ...web(NAME), [DESIGN_SYSTEM]: { ...(installable[DESIGN_SYSTEM] as object), name: NAME }, ...files });

  const oneLineEach = (lines: readonly string[], holding = ON_ONE_LINE) => shown(lines, holding);

  it("stays on its line in every command", async () => {
    const root = named();
    const checked = await loupe(root, ["check"]);
    expect(checked.code, checked.printed.join("\n")).toBe(0);
    oneLineEach(checked.printed);
    const installed = await loupe(root, ["init"]);
    expect(installed.code, installed.printed.join("\n")).toBe(0);
    oneLineEach(installed.printed);
    link(root);
    oneLineEach((await loupe(root, ["doctor"])).printed);
    commit(root, "init");
    // Windows forbids a line break in a file's name, so there remove has no such file to leave behind and name.
    const left = windows ? undefined : "packages/loupe/left\nhere.txt";
    if (left) writeFileSync(path.join(root, left), "");
    const removed = (await loupe(root, ["remove"], { install: () => 0 })).printed;
    oneLineEach(removed, left ? "packages/loupe/left\\nhere.txt" : "root-layout");
    if (left) expect(existsSync(path.join(root, left))).toBe(true);
  });

  it("stays on its line in the text of an error", async () => {
    const root = named();
    const { code, printed } = await loupe(root, ["generate", "--app", "apps/my\napp"]);
    expect(code).toBe(1);
    expect(printed).toEqual(["Not a directory: apps/my\\napp"]);

    expect((await loupe(root, ["init"])).code).toBe(0);
    link(root);
    const failing = async (argv: string[]) => {
      const out: string[] = [];
      const err: string[] = [];
      const code = await main(argv, {
        out: (line) => out.push(line),
        err: (line) => err.push(line),
        cwd: root,
        nodeVersion: "22.22.2",
        build: async () => {
          throw new Error("no such file, open 'apps/my\napp/next.config.ts'\n");
        },
      });
      expect(code).toBe(1);
      expect(err.at(-1)).toBe("no such file, open 'apps/my\\napp/next.config.ts'");
      oneLineEach(err, "my\\napp");
      return out;
    };
    await failing(["doctor", "--build"]);
    const [result = "", ...more] = await failing(["doctor", "--build", "--json"]);
    expect(more).toEqual([]);
    expect(JSON.parse(result).outcome).toBe("failed");
  });

  it("stays on its line in the choices of a question, and answers it as it is", async () => {
    const root = named({
      ...web(NAME, "@repo/kit"),
      "packages/kit/package.json": { name: "@repo/kit", dependencies: { "class-variance-authority": "^0.7.1" } },
      "packages/kit/src/components/badge.tsx": "export function Badge() {}\n",
    });
    const { printed, questions, code } = await loupe(root, ["check"], { answers: ["1"] });
    expect(code, printed.join("\n")).toBe(0);
    expect(printed.slice(0, 3)).toEqual(["apps/web depends on several design systems. Loupe covers one:", `  1. ${ON_ONE_LINE} (packages/design-system)`, "  2. @repo/kit (packages/kit)"]);
    expect(questions).toEqual(["Which design system should Loupe cover? (1-2)"]);
    oneLineEach(printed);
  });

  // No command asks with a name in the question yet, so the check stands in for one that does.
  it("stays on its line in a question", async () => {
    vi.resetModules();
    vi.doMock("./compat/check.js", async (original) => ({
      ...(await original<typeof import("./compat/check.js")>()),
      checkCompatibility: async ({ io }: { io: { ask: (question: string) => Promise<string> } }) => {
        expect(await io.ask(`Cover ${NAME}?`)).toBe("yes");
        return { ok: true };
      },
    }));
    try {
      const questions: string[] = [];
      const asking = await import("./cli.js");
      const ask = async (question: string) => {
        questions.push(question);
        return "yes";
      };
      expect(await asking.run(["check"], { out: () => {}, err: () => {}, ask })).toBe(0);
      expect(questions).toEqual([`Cover ${ON_ONE_LINE}?`]);
    } finally {
      vi.doUnmock("./compat/check.js");
      vi.resetModules();
    }
  });

  it("is a string of the JSON Result, whose own lines are kept", async () => {
    const root = named();
    const { out, err } = await loupe(root, ["check", "--json"]);
    expect(out).toHaveLength(1);
    oneLineEach((out[0] ?? "").split("\n"));
    oneLineEach(err);
    const { items } = JSON.parse(out[0] ?? "").details as { items: { key: string; label: string }[] };
    expect(items.find((item) => item.key === "designSystem")?.label).toContain(NAME);
  });

  it("leaves a usage laid out as it was, after the option it refuses on one line", async () => {
    const root = named();
    const help = await loupe(root, ["check", "--help"]);
    expect(help.out[0]?.split("\n").length).toBeGreaterThan(10);
    expect(help.out[0]).not.toContain("\\n");
    const { err } = await loupe(root, ["check", "--my\noption"]);
    expect(err).toEqual(["Unknown option: --my\\noption", ...help.out]);
  });
});

describe("a line and a block", () => {
  it("escapes a line break and a tab in a line, in any spelling", () => {
    expect(lineForTerminal("a\nb\r\nc\td\u0085e\u2028f\u2029g\u001b[2K")).toBe("a\\nb\\r\\nc\\td\\u0085e\\u2028f\\u2029g\\u001b[2K");
  });

  it("keeps a block's own line breaks, and nothing else", () => {
    expect(blockForTerminal("Usage:\n  loupe\n\tcheck\rb\u001b[2K")).toBe("Usage:\n  loupe\n\\tcheck\\rb\\u001b[2K");
  });
});
