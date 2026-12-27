// What the CLI prints of the checkout's own names. A folder and a package here are named with the characters a terminal
// acts on: they are on disk under those names, and no line holds them as they are.

import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { main, run } from "./cli.js";
import { commit, committedRepo, LEDGER, link } from "./compat/repo.fixture.js";
import { loupe } from "./json.fixture.js";
import { forTerminal } from "./terminal.js";

/** Sets the clipboard (OSC 52), rings, clears the screen with a one-byte CSI, and turns the text round. */
const HOSTILE = "\u001b]52;c;aGk=\u0007\u009b2J\u202e";
const APP = `apps/web${HOSTILE}`;
const SHOWN = "apps/web\\u001b]52;c;aGk=\\u0007\\u009b2J\\u202e";
/** All that lays a line out, and nothing else a terminal acts on. */
const ACTS = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u061c\u200e\u200f\u2028\u2029\u202a-\u202e\u2066-\u2069]/u;

/** The fixture's workspace, its app's folder and name holding `HOSTILE`. */
function hostileRepo(): string {
  const root = committedRepo();
  renameSync(path.join(root, "apps/web"), path.join(root, APP));
  const file = path.join(root, APP, "package.json");
  writeFileSync(file, `${JSON.stringify({ ...JSON.parse(readFileSync(file, "utf8")), name: `web${HOSTILE}` }, null, 2)}\n`);
  commit(root, "hostile names");
  return root;
}

const shown = (lines: readonly string[]) => {
  for (const line of lines) expect(line, JSON.stringify(line)).not.toMatch(ACTS);
  expect(lines.join("\n")).toContain(SHOWN);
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
    expect(out[0]).not.toMatch(ACTS);
    expect(JSON.parse(out[0] ?? "").details.app).toBe(APP);
    shown(err);
  });

  it("keeps line breaks and tabs, which lay Loupe's own lines out", () => {
    expect(forTerminal("Usage:\n\tloupe\r\n  check")).toBe("Usage:\n\tloupe\r\n  check");
    expect(forTerminal("a\u001b[2Kb\rc")).toBe("a\\u001b[2Kb\\u000dc");
  });
});
