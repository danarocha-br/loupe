import { execFileSync, execSync, spawnSync } from "node:child_process";
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cli, git as fixtureGit, installedRepo } from "./compat/repo.fixture.js";
import { git } from "./git.js";
import { removeScratch, windows as onWindows, withoutPath } from "../test/any-system.mjs";
import { standIn } from "../test/stand-in.mjs";
import { childEnv, launch, type Launch } from "./program.js";

const made: string[] = [];
afterEach(() => {
  vi.unstubAllEnvs();
  for (const dir of made.splice(0)) removeScratch(dir);
});

function scratch(): string {
  const dir = realpathSync.native(mkdtempSync(path.join(tmpdir(), "loupe-program-")));
  made.push(dir);
  return dir;
}

/** A file anyone may run, at `dir/name`. */
function program(dir: string, name: string, text = "#!/bin/sh\n"): string {
  const file = path.join(dir, name);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, text);
  chmodSync(file, 0o755);
  return file;
}

/** A repository, and a folder outside it that holds programs. */
function places() {
  const top = scratch();
  const repo = path.join(top, "repo");
  const tools = path.join(top, "tools");
  mkdirSync(path.join(repo, ".git"), { recursive: true });
  mkdirSync(path.join(repo, "apps/web"), { recursive: true });
  mkdirSync(tools);
  return { top, repo, app: path.join(repo, "apps/web"), tools };
}

/** The name of the file this system runs for `name`: Windows goes by the ending, and npm and pnpm are batch files there. */
const fileName = (name: string) => (!onWindows ? name : name === "git" ? "git.exe" : `${name}.cmd`);

/** What `launch` is given to find programs in `folders`, by this system's own rules. */
function here(...folders: string[]): { env: NodeJS.ProcessEnv; platform: NodeJS.Platform } {
  if (!onWindows) return { env: { PATH: folders.join(":") }, platform: "linux" };
  return { env: { ...withoutPath(process.env), Path: folders.join(";") }, platform: "win32" };
}

/** The program `launch` chose: a batch file is handed to cmd.exe, whose last argument names it. */
const chosen = (run: Launch) => (run.options.windowsVerbatimArguments ? /^""([^"]+)"/.exec(run.args.at(-1)!)?.[1] : run.file);

// On a real disk, by the rules of the system it is on; "on Windows", below, holds what Windows does that no other does.
describe("where a program is taken from", () => {
  it("is the first absolute folder of PATH that holds it, by its full path", () => {
    const { repo, tools, top } = places();
    const second = path.join(top, "second");
    program(tools, fileName("git"));
    program(second, fileName("git"));
    const run = launch("git", ["status"], repo, here(second, tools));
    expect(run).toMatchObject({ file: path.join(second, fileName("git")), args: ["status"], options: { cwd: repo } });
  });

  it("is never a folder PATH names from the current one", () => {
    const { repo, tools } = places();
    program(repo, fileName("git"));
    program(repo, `bin/${fileName("git")}`);
    const real = program(tools, fileName("git"));
    for (const relative of ["", ".", "bin", "./bin"]) expect(launch("git", [], repo, here(relative, tools)).file, relative).toBe(real);
    expect(() => launch("git", [], repo, here(".", "bin", ""))).toThrow("no folder on PATH outside this repository holds git");
  });

  it("is never in the repository, from its root or a folder below", () => {
    const { repo, app, tools } = places();
    program(repo, fileName("npm"));
    program(repo, `node_modules/.bin/${fileName("npm")}`);
    program(app, fileName("npm"));
    const real = program(tools, fileName("npm"));
    const env = here(app, repo, path.join(repo, "node_modules/.bin"), tools);
    for (const cwd of [repo, app]) expect(chosen(launch("npm", [], cwd, env)), cwd).toBe(real);
  });

  it("is never in a repository around that one", () => {
    const { repo, tools } = places();
    const nested = path.join(repo, "vendor/kit");
    mkdirSync(path.join(nested, ".git"), { recursive: true });
    program(repo, `node_modules/.bin/${fileName("git")}`);
    const real = program(tools, fileName("git"));
    expect(launch("git", [], nested, here(path.join(repo, "node_modules/.bin"), tools)).file).toBe(real);
  });

  it("is never a link into the repository, by its folder or itself", () => {
    const { repo, tools, top } = places();
    const planted = program(repo, `bin/${fileName("pnpm")}`);
    // On Windows a junction, which anyone may make; a link to a file takes Developer Mode or an administrator, as CI is.
    symlinkSync(path.join(repo, "bin"), path.join(top, "folder-link"), "junction");
    mkdirSync(path.join(top, "file-link"));
    symlinkSync(planted, path.join(top, "file-link", fileName("pnpm")), "file");
    const real = program(tools, fileName("pnpm"));
    const env = here(path.join(top, "folder-link"), path.join(top, "file-link"), tools);
    expect(chosen(launch("pnpm", [], repo, env))).toBe(real);
  });

  it("is never in a project folder around that one, in a copy with no .git", () => {
    for (const marker of ["package.json", "pnpm-workspace.yaml"]) {
      const top = scratch();
      const root = path.join(top, "workspace");
      const app = path.join(root, "apps/web");
      const tools = path.join(top, "tools");
      const elsewhere = path.join(top, "cache");
      mkdirSync(app, { recursive: true });
      mkdirSync(elsewhere);
      writeFileSync(path.join(root, marker), "");
      writeFileSync(path.join(app, "package.json"), "{}\n");
      const bin = path.join(root, "node_modules/.bin");
      program(bin, fileName("pnpm"));
      const real = program(tools, fileName("pnpm"));
      const env = here(bin, tools);
      expect(chosen(launch("pnpm", [], app, env)), marker).toBe(real);
      expect(chosen(launch("pnpm", [], elsewhere, { ...env, apart: [app] })), marker).toBe(real);
      expect(childEnv(env.env, env.platform, [app])[onWindows ? "Path" : "PATH"], marker).toBe(tools);
    }
  });

  it("keeps out the repository of a folder named apart from where the program runs", () => {
    const { repo, tools, top } = places();
    const elsewhere = path.join(top, "cache");
    mkdirSync(elsewhere);
    program(repo, `node_modules/.bin/${fileName("npm")}`);
    const real = program(tools, fileName("npm"));
    const env = here(path.join(repo, "node_modules/.bin"), tools);
    expect(chosen(launch("npm", [], elsewhere, { ...env, apart: [repo] }))).toBe(real);
  });

  it("is still a tool in the home folder, when that folder is under git", () => {
    const home = scratch();
    mkdirSync(path.join(home, ".git"));
    mkdirSync(path.join(home, "work/shop"), { recursive: true });
    const real = program(home, `.local/bin/${fileName("pnpm")}`);
    vi.stubEnv("HOME", home);
    // Where Windows takes the home folder from.
    vi.stubEnv("USERPROFILE", home);
    expect(chosen(launch("pnpm", [], path.join(home, "work/shop"), here(path.join(home, ".local/bin"))))).toBe(real);
  });

  // A file nobody may run is, on Windows, one whose name has no ending it starts.
  it("passes over a folder and a file nobody may run", () => {
    const { repo, tools, top } = places();
    mkdirSync(path.join(top, "folder", fileName("git")), { recursive: true });
    mkdirSync(path.join(top, "plain"));
    writeFileSync(path.join(top, "plain/git"), "text");
    const real = program(tools, fileName("git"));
    expect(launch("git", [], repo, here(path.join(top, "folder"), path.join(top, "plain"), tools)).file).toBe(real);
  });

  it("says it couldn't find one as Node does", () => {
    const { repo } = places();
    expect(() => launch("git", [], repo, here("/nowhere"))).toThrow(expect.objectContaining({ code: "ENOENT" }));
  });
});

describe("what the program it starts gets", () => {
  it("is PATH without the folders named from the current one", () => {
    const [a, b] = [path.resolve("/a"), path.resolve("/b")];
    const separator = process.platform === "win32" ? ";" : ":";
    const env = childEnv({ PATH: [".", a, "", "bin", b].join(separator), KEPT: "yes" });
    expect(env).toMatchObject({ PATH: [a, b].join(separator), KEPT: "yes" });
  });

  it("is PATH without the folders of the repositories named", () => {
    const { repo, app, tools } = places();
    const bin = path.join(repo, "node_modules/.bin");
    mkdirSync(bin, { recursive: true });
    const separator = process.platform === "win32" ? ";" : ":";
    const env = { PATH: [bin, tools].join(separator) };
    expect(childEnv(env, process.platform, [app]).PATH).toBe(tools);
    expect(childEnv(env).PATH).toBe(env.PATH);
  });

  // With no PATH, or an empty one, a shell goes by a list of its own, and macOS's ends in the current folder.
  it("is the system's folders when PATH has none to keep, or was never set", () => {
    const system = { PATH: "/usr/bin:/bin", KEPT: "yes" };
    expect(childEnv({ PATH: ".:bin", KEPT: "yes" }, "linux")).toEqual(system);
    expect(childEnv({ KEPT: "yes" }, "linux")).toEqual(system);
    const root = path.resolve("/Windows");
    const folder = path.join(root, "System32");
    expect(childEnv({ Path: ".", SystemRoot: root }, "win32")).toMatchObject({ Path: folder });
    expect(childEnv({ SystemRoot: root }, "win32")).toMatchObject({ Path: folder });
  });

  it("on Windows, is told not to look in the folder it runs in, whatever case PATH is written in", () => {
    const folder = scratch();
    const env = childEnv({ Path: `.;${folder};` }, "win32");
    expect(env).toMatchObject({ Path: folder, NoDefaultCurrentDirectoryInExePath: "1" });
    expect(env).not.toHaveProperty("PATH");
    expect(childEnv({ PATH: folder }, "linux")).not.toHaveProperty("NoDefaultCurrentDirectoryInExePath");
  });
});

// Windows' own rules, decided from `platform`, on a disk of any system.
describe("on Windows", () => {
  const windows = (...folders: string[]) => ({ env: { Path: folders.join(";"), SystemRoot: path.resolve("/Windows") }, platform: "win32" as const });

  it("takes git as a program of its own, and never a batch file", () => {
    const { repo, tools, top } = places();
    program(path.join(top, "shims"), "git.cmd");
    const real = program(tools, "git.exe");
    expect(launch("git", ["log"], repo, windows(path.join(top, "shims"), tools))).toMatchObject({ file: real, args: ["log"] });
  });

  it("runs npm's batch file through cmd.exe, both by their full paths", () => {
    const { repo, top } = places();
    const folder = path.join(top, "Program Files", "nodejs");
    const npm = program(folder, "npm.cmd");
    program(folder, "npm");
    const run = launch("npm", ["install", "--no-frozen-lockfile"], repo, windows(`"${folder}"`));
    expect(run.file).toBe(path.join(path.resolve("/Windows"), "System32", "cmd.exe"));
    expect(run.args).toEqual(["/d", "/v:off", "/s", "/c", `""${npm}" install --no-frozen-lockfile"`]);
    expect(run.options).toMatchObject({ cwd: repo, windowsVerbatimArguments: true });
  });

  it("refuses what cmd.exe would read as more than text", () => {
    const { repo, tools, top } = places();
    program(tools, "pnpm.cmd");
    for (const argument of ["a b", "a&b", "a|b", "a^b", "%PATH%", 'a"b', "a>b", "(a)"]) {
      expect(() => launch("pnpm", [argument], repo, windows(tools)), argument).toThrow("can't be run through cmd.exe");
    }
    program(path.join(top, "%odd%"), "pnpm.cmd");
    expect(() => launch("pnpm", [], repo, windows(path.join(top, "%odd%")))).toThrow("can't be run through cmd.exe");
  });

  it("takes an exact version of Loupe as it is", () => {
    const { repo, tools } = places();
    program(tools, "npm.cmd");
    expect(() => launch("npm", ["install", "@danarocha/loupe@0.3.0-beta.1+build.2"], repo, windows(tools))).not.toThrow();
  });
});

// The commands themselves, with a program of the repository's own where a bare name would find it first: a `.` ahead
// in PATH here, as Windows looks in that folder by itself.
describe("a program the repository holds", () => {
  const planted = (root: string, name: string) =>
    standIn(root, name, `require("node:fs").writeFileSync(${JSON.stringify(path.join(root, "ran"))}, "");\n`);
  const dotFirst = (...before: string[]) => vi.stubEnv("PATH", [".", ...before, process.env.PATH ?? ""].join(path.delimiter));

  /** Fails unless a shell in `root` that takes `name` by its name runs the one planted there, or a test proves nothing. */
  function runsByName(root: string, name: string): void {
    vi.stubEnv("NoDefaultCurrentDirectoryInExePath", undefined);
    execSync(`${name} --version`, { cwd: root, stdio: "ignore" });
    expect(existsSync(path.join(root, "ran")), `the planted ${name}`).toBe(true);
    rmSync(path.join(root, "ran"));
  }

  it("is not the git that check and init run", async () => {
    const { root } = await installedRepo();
    planted(root, "git");
    dotFirst();
    runsByName(root, "git");
    expect(realpathSync.native(git(root, ["rev-parse", "--show-toplevel"]).trim())).toBe(realpathSync.native(root));
    await cli(root, ["check", "--json"]);
    await cli(root, ["init"]);
    expect(existsSync(path.join(root, "ran"))).toBe(false);
  });

  it("is not the node a package manager's own script asks for", () => {
    const { repo, tools } = places();
    if (onWindows) {
      copyFileSync(process.execPath, path.join(tools, "node.exe"));
      program(tools, "pnpm.cmd", `@node -e "process.stdout.write('outside')"\r\n`);
      program(repo, "node_modules/.bin/node.cmd", "@echo planted\r\n");
    } else {
      symlinkSync(process.execPath, path.join(tools, "node"));
      program(tools, "pnpm", '#!/usr/bin/env node\nprocess.stdout.write("outside");\n');
      program(repo, "node_modules/.bin/node", "#!/bin/sh\necho planted\n");
    }
    const unfiltered = here(path.join(repo, "node_modules/.bin"), tools);
    const run = launch("pnpm", [], repo, unfiltered);
    const output = (env: NodeJS.ProcessEnv) => spawnSync(run.file, run.args, { ...run.options, env, encoding: "utf8" }).stdout.trim();
    // With the PATH it was given, not the one `launch` hands on, the repository's node is what answers.
    expect([output(unfiltered.env), output(run.options.env)]).toEqual(["planted", "outside"]);
  });

  it("is not what a shell takes when a child of its has no folder of PATH left", () => {
    const { repo } = places();
    if (onWindows) program(repo, "loupe-planted-tool.cmd", "@echo planted\r\n");
    else program(repo, "loupe-planted-tool", "#!/bin/sh\necho planted\n");
    const code = `try { process.stdout.write(require("node:child_process").execSync("loupe-planted-tool", { stdio: "pipe" })) } catch { process.stdout.write("none") }`;
    // ComSpec too, or Node on Windows looks for cmd.exe in that PATH, finds none, and nothing is put to the test.
    const given = { PATH: [".", "bin"].join(path.delimiter), SystemRoot: process.env.SystemRoot, ComSpec: process.env.ComSpec };
    const output = (env: NodeJS.ProcessEnv) => spawnSync(process.execPath, ["-e", code], { cwd: repo, env, encoding: "utf8" }).stdout.trim();
    expect([output(given), output(childEnv(given))]).toEqual(["planted", "none"]);
  });

  it("is not the package manager remove installs with", async () => {
    const { root } = await installedRepo();
    const tools = scratch();
    const calls = path.join(tools, "calls");
    standIn(tools, "pnpm", `require("node:fs").appendFileSync(${JSON.stringify(calls)}, ["pnpm", ...process.argv.slice(2)].join(" ") + "\\n");\n`);
    planted(root, "pnpm");
    fixtureGit(root, "add", ".");
    fixtureGit(root, "-c", "user.name=t", "-c", "user.email=t@t", "commit", "-qm", "planted");
    dotFirst(tools);
    runsByName(root, "pnpm");
    const { code, text } = await cli(root, ["remove"]);
    expect(code, text).toBe(0);
    expect(readFileSync(calls, "utf8")).toBe("pnpm install --no-frozen-lockfile\n");
    expect(existsSync(path.join(root, "ran"))).toBe(false);
  });
});

// Only Windows can say what Windows does: these run on a Windows machine, and nowhere else.
describe.runIf(process.platform === "win32")("on a Windows machine", () => {
  /** A repository holding `git.exe`: a copy of Node, which answers `--version` with `v…`, not `git version …`. */
  function trapped(): string {
    const repo = scratch();
    execFileSync("git", ["init", "-q"], { cwd: repo });
    copyFileSync(process.execPath, path.join(repo, "git.exe"));
    return repo;
  }

  it("runs a bare name from the repository's folder, which is what launch keeps from happening", () => {
    const repo = trapped();
    vi.stubEnv("NoDefaultCurrentDirectoryInExePath", undefined);
    expect(spawnSync("git", ["--version"], { cwd: repo, encoding: "utf8" }).stdout).toMatch(/^v\d/);
    expect(git(repo, ["--version"])).toMatch(/^git version/);
  });

  it("runs the machine's own npm and pnpm, not the repository's", () => {
    const repo = trapped();
    for (const name of ["npm", "pnpm"]) {
      program(repo, `${name}.cmd`, "@echo off\r\necho planted\r\n");
      const run = launch(name, ["--version"], repo);
      const out = spawnSync(run.file, run.args, { ...run.options, encoding: "utf8" });
      expect([out.status, out.stdout.trim()], `${name}: ${out.stderr}`).toEqual([0, expect.stringMatching(/^\d+\.\d+\.\d+/)]);
    }
  });

  it("gives a child with no folder of PATH left the system's, not its parent's", () => {
    const env = childEnv({ SystemRoot: process.env.SystemRoot, Path: "." });
    const out = spawnSync(process.execPath, ["-p", "process.env.Path"], { env, encoding: "utf8" });
    expect(out.stdout.trim()).toBe(path.join(process.env.SystemRoot!, "System32"));
  });

  it("runs a batch file in a folder with a space in its name, with its arguments and exit code", () => {
    const repo = trapped();
    const tools = path.join(scratch(), "Program Files");
    program(tools, "npm.cmd", "@echo off\r\necho %*\r\nexit /b 3\r\n");
    const run = launch("npm", ["install", "@danarocha/loupe@0.2.2"], repo, { env: { ...process.env, Path: tools, PATH: tools } });
    const out = spawnSync(run.file, run.args, { ...run.options, encoding: "utf8" });
    expect([out.status, out.stdout.trim()]).toEqual([3, "install @danarocha/loupe@0.2.2"]);
  });
});
