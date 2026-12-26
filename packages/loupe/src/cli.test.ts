import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { run } from "./cli.js";
import { resultSchema } from "./result.fixture.js";

const { version } = JSON.parse(
  readFileSync(new URL("../package.json", import.meta.url), "utf8"),
) as { version: string };

const validate = resultSchema();

async function capture(argv: string[]) {
  const out: string[] = [];
  const err: string[] = [];
  const code = await run(argv, {
    out: (line) => out.push(line),
    err: (line) => err.push(line),
  });
  return { code, out, err };
}

describe("loupe CLI", () => {
  it.each([["--version"], ["-v"]])("%s prints the package version alone", async (flag) => {
    expect(await capture([flag])).toEqual({ code: 0, out: [version], err: [] });
  });

  it("prints usage with no arguments", async () => {
    const { code, out } = await capture([]);
    expect(code).toBe(0);
    expect(out.join("\n")).toContain("Usage: loupe");
    expect(out.join("\n")).toContain("locate [--check]");
  });

  it("prints locate's usage, and refuses an option it doesn't know", async () => {
    const help = await capture(["locate", "--help"]);
    expect(help.code).toBe(0);
    expect(help.out.join("\n")).toContain("Usage: loupe locate [file] [options]");
    const bad = await capture(["locate", "--json"]);
    expect(bad.code).toBe(1);
    expect(bad.err.join("\n")).toContain("Unknown option: --json");
  });

  it.each(["--help", "-h"])("prints check's usage for %s, and refuses an option it doesn't know", async (flag) => {
    const help = await capture(["check", flag]);
    expect(help.code).toBe(0);
    expect(help.out.join("\n")).toContain("Usage: loupe check [options]");
    expect(help.err).toEqual([]);
    const bad = await capture(["check", "--force"]);
    expect(bad.code).toBe(1);
    expect(bad.err).toEqual(["Unknown option: --force", ...help.out]);
  });

  // `init`, `doctor` and `remove` answer `--help --json` with an `ok` Result, so `check` does too.
  it.each(["check", "init", "doctor", "remove"])("answers %s --help --json with an ok Result and its usage on standard error", async (command) => {
    const { code, out, err } = await capture([command, "--help", "--json"]);
    expect(code).toBe(0);
    expect(out).toHaveLength(1);
    const result: unknown = JSON.parse(out[0] ?? "");
    expect(validate(result), JSON.stringify(validate.errors)).toBe(true);
    expect(result).toMatchObject({ command, outcome: "ok", next: [], details: null });
    expect(err.join("\n")).toContain(`Usage: loupe ${command}`);
  });

  it("refuses an unknown command", async () => {
    const { code, err } = await capture(["frobnicate"]);
    expect(code).toBe(1);
    expect(err.join("\n")).toContain("Unknown command: frobnicate");
  });

  it("prints remove's usage, and refuses an option it doesn't know", async () => {
    const help = await capture(["remove", "--help"]);
    expect(help.code).toBe(0);
    expect(help.out.join("\n")).toContain("Usage: loupe remove");
    const bad = await capture(["remove", "--force"]);
    expect(bad.code).toBe(1);
    expect(bad.err.join("\n")).toContain("Unknown option: --force");
  });
});
