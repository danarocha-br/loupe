// The README's first run, typed line by line as it is written: into `sh`, and on Windows, where CI's windows job runs
// this, into cmd.exe, Windows PowerShell and PowerShell 7. npm and pnpm are the machine's own. A stand-in takes the
// place of the published release, served by a registry on this machine, and says what reached it and where it ran.

import { type ChildProcess, execSync, spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { readLf, removeScratch, windows } from "../test/any-system.mjs";

const readme = readLf(new URL("../README.md", import.meta.url));
const VERSION = "0.0.0";

/** The lines of the `bash` blocks in `part`, as a person types them. */
function commandLines(part: string): string[] {
  const blocks = [...part.matchAll(/```bash\n([\s\S]*?)```/g)].map((match) => match[1] ?? "");
  return blocks.flatMap((block) => block.split("\n")).map((line) => line.trim().replace("<version>", VERSION)).filter(Boolean);
}

const typedLines = (from: string, to: string) => commandLines(readme.split(from)[1]?.split(to)[0] ?? "");

// cmd.exe has no comments: it hands the words after a command on to it.
it("has no # comment in any of the README's command blocks", () => {
  const lines = commandLines(readme);
  expect(lines).toContain("pnpm exec loupe remove --allow-dirty");
  expect(lines.filter((line) => /(^|\s)#/.test(line))).toEqual([]);
});

// A registry that has the one release. Its own process: the tests wait on the shells, and would never answer.
const REGISTRY = `
const { createHash } = require("node:crypto");
const tarball = require("node:fs").readFileSync(process.argv[1]);
const server = require("node:http").createServer((request, response) => {
  if (request.url.endsWith(".tgz")) return response.end(tarball);
  const dist = { tarball: "http://127.0.0.1:" + server.address().port + "/loupe.tgz", integrity: "sha512-" + createHash("sha512").update(tarball).digest("base64") };
  // npm runs only the install scripts the registry says a release has.
  const release = { name: "@danarocha/loupe", version: "${VERSION}", bin: { loupe: "dist/bin.js" }, scripts: { postinstall: "node postinstall.js" }, hasInstallScript: true, dist };
  response.setHeader("content-type", "application/json");
  // Published long ago: pnpm can hold back a release younger than a day.
  response.end(JSON.stringify({ name: release.name, "dist-tags": { latest: release.version }, versions: { [release.version]: release }, time: { [release.version]: "2020-01-01T00:00:00.000Z" } }));
});
server.listen(0, "127.0.0.1", () => console.log(server.address().port));
`;

const SHELLS = windows ? ["cmd.exe", "powershell.exe", "pwsh.exe"] : ["/bin/sh"];

describe.each(SHELLS)("the README's first run, typed into %s", (shell) => {
  let root: string;
  let registry: ChildProcess;
  let env: NodeJS.ProcessEnv;

  const put = (at: string, text: string) => {
    mkdirSync(path.dirname(path.join(root, at)), { recursive: true });
    writeFileSync(path.join(root, at), text);
  };

  beforeAll(async () => {
    root = mkdtempSync(path.join(tmpdir(), "loupe readme "));
    // The tests run under pnpm, which hands its settings down in variables that outrank every file below. The
    // person's own settings and caches are left out too.
    const own = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^p?npm_/i.test(key)));
    const scratch = (name: string) => path.join(root, name);
    env = {
      ...own,
      npm_config_userconfig: scratch("npmrc"),
      npm_config_cache: scratch("npm-cache"),
      npm_config_cache_dir: scratch("pnpm-cache"),
      pnpm_config_cache_dir: scratch("pnpm-cache"),
      npm_config_store_dir: scratch("pnpm-store"),
      pnpm_config_store_dir: scratch("pnpm-store"),
      XDG_CONFIG_HOME: scratch("xdg-config"),
      XDG_DATA_HOME: scratch("xdg-data"),
    };
    put("release/package.json", JSON.stringify({ name: "@danarocha/loupe", version: VERSION, bin: { loupe: "dist/bin.js" }, scripts: { postinstall: "node postinstall.js" } }));
    put("release/postinstall.js", `require("node:fs").writeFileSync(${JSON.stringify(path.join(root, "postinstall-ran"))}, "");\n`);
    put("release/dist/bin.js", "#!/usr/bin/env node\nconsole.log(JSON.stringify({ args: process.argv.slice(2), cwd: process.cwd() }));\n");
    execSync("npm pack --pack-destination ..", { cwd: path.join(root, "release"), env, stdio: "ignore", timeout: 60_000 });

    registry = spawn(process.execPath, ["-e", REGISTRY, path.join(root, `danarocha-loupe-${VERSION}.tgz`)], { stdio: ["ignore", "pipe", "inherit"] });
    const port = await new Promise<string>((resolve, reject) => {
      registry.stdout?.once("data", (chunk) => resolve(String(chunk).trim()));
      registry.once("exit", (code) => reject(new Error(`the registry stopped (${code}) before it listened`)));
    });
    // pnpm 11 takes a registry from a variable of its own; npm doesn't read it, so the repo's file still counts there.
    env.pnpm_config_registry = `http://127.0.0.1:${port}/`;

    put("npmrc", `registry=http://127.0.0.1:${port}/\nupdate-notifier=false\n`);
    put("npm-repo/package.json", JSON.stringify({ name: "root", private: true, workspaces: ["apps/app"] }));
    put("npm-repo/apps/app/package.json", JSON.stringify({ name: "app", version: "0.0.0", private: true }));
    // A registry nothing listens on: an install that reads the repo's settings gets nothing.
    put("npm-repo/.npmrc", "registry=http://127.0.0.1:9/\nfetch-retries=0\n");
    put("pnpm-repo/package.json", JSON.stringify({ name: "root", private: true }));
    put("pnpm-repo/pnpm-workspace.yaml", "packages:\n  - apps/*\n");
    put("pnpm-repo/apps/app/package.json", JSON.stringify({ name: "app", version: "0.0.0", private: true }));
  }, 120_000);

  afterAll(() => {
    registry?.kill();
    removeScratch(root);
  });

  /** `line` as typed into the shell in `repo`: the exit status, what it said, and what reached the stand-in. */
  function typed(line: string, repo: string) {
    const options = { cwd: path.join(root, repo), env, encoding: "utf8", timeout: 120_000 } as const;
    const run =
      shell === "cmd.exe" || shell === "/bin/sh"
        ? spawnSync(line, { ...options, shell })
        : spawnSync(shell, ["-NoProfile", "-NonInteractive", "-EncodedCommand", Buffer.from(line, "utf16le").toString("base64")], options);
    // A shell that isn't there leaves no output, only an error.
    const report = run.stdout?.split("\n").find((printed) => printed.startsWith("{"));
    return { status: run.status, said: run.error?.message ?? `${run.stdout}${run.stderr}`, ran: report === undefined ? null : (JSON.parse(report) as { args: string[]; cwd: string }) };
  }

  /** Types each line in `repo`, and gives the arguments of each one that reached the stand-in, run from the root. */
  function follow(lines: string[], repo: string): string[][] {
    const reached: string[][] = [];
    for (const line of lines) {
      const { status, said, ran } = typed(line, repo);
      expect(status, `${line}\n${said}`).toBe(0);
      if (!ran) continue;
      expect(realpathSync.native(ran.cwd)).toBe(realpathSync.native(path.join(root, repo)));
      reached.push(ran.args);
    }
    return reached;
  }

  it("under npm, installs the release beside the repo, runs no install script, and checks the app", () => {
    const lines = typedLines("**the first run**", "**the install after it**");
    expect(follow(lines, "npm-repo")).toEqual([["check", "--app", "apps/app"]]);
    expect(existsSync(path.join(root, "loupe-release/node_modules/@danarocha/loupe"))).toBe(true);
    expect(existsSync(path.join(root, "npm-repo/node_modules"))).toBe(false);
    expect(existsSync(path.join(root, "postinstall-ran"))).toBe(false);
  }, 180_000);

  it("under pnpm, checks the app, runs init and installs", () => {
    const lines = typedLines("## Running the CLI", "Run from a repo");
    expect(follow(lines, "pnpm-repo")).toEqual([
      ["check", "--app", "apps/app"],
      ["init", "--app", "apps/app"],
    ]);
    expect(existsSync(path.join(root, "pnpm-repo/pnpm-lock.yaml"))).toBe(true);
  }, 180_000);

  it("under pnpm, checks with and without an app before the install", () => {
    const lines = typedLines("Before the install the app has no copy yet", "Once installed");
    expect(follow(lines, "pnpm-repo")).toEqual([["check"], ["check", "--app", "apps/app"]]);
  }, 180_000);

  // What cmd.exe does with a comment, which is why the README has none.
  it.runIf(shell === "cmd.exe")("passes a comment typed after a command on to it", () => {
    const { ran } = typed(`pnpm dlx @danarocha/loupe@${VERSION} check # asks which app`, "pnpm-repo");
    expect(ran?.args).toEqual(["check", "#", "asks", "which", "app"]);
  }, 180_000);
});
