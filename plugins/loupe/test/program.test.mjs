import assert from "node:assert/strict";
import { execFileSync, execSync, spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, describe, it } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { removeScratch } from "../../../packages/loupe/test/any-system.mjs";
import { realProgram, standIn } from "../../../packages/loupe/test/stand-in.mjs";
import { childEnv, launch } from "../scripts/program.mjs";

const SCRIPTS = fileURLToPath(new URL("../scripts/", import.meta.url));
const CLI = fileURLToPath(new URL("../../../packages/loupe/dist/program.js", import.meta.url));

const made = [];
after(() => made.forEach(removeScratch));

function scratch() {
  const dir = realpathSync(mkdtempSync(path.join(tmpdir(), "loupe-program-")));
  made.push(dir);
  return dir;
}

function program(dir, name, text = "#!/bin/sh\n") {
  const file = path.join(dir, name);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, text);
  chmodSync(file, 0o755);
  return file;
}

/** What `fn` gives, or the words it throws. */
const outcome = (fn) => {
  try {
    return fn();
  } catch (error) {
    return { threw: error.message, code: error.code };
  }
};

describe("how a program is started", () => {
  it("is decided as the CLI decides it", async () => {
    assert.ok(existsSync(CLI), "build the CLI first: pnpm --filter @danarocha/loupe build");
    const cli = await import(pathToFileURL(CLI).href);
    const top = scratch();
    const repo = path.join(top, "repo");
    const tools = path.join(top, "Program Files");
    mkdirSync(path.join(repo, ".git"), { recursive: true });
    for (const name of ["git", "npm", "git.exe", "npm.cmd", "pnpm.exe"]) {
      program(repo, name);
      program(tools, name);
    }
    const nested = path.join(repo, "vendor/kit");
    const elsewhere = path.join(top, "cache");
    mkdirSync(path.join(nested, ".git"), { recursive: true });
    mkdirSync(elsewhere);
    // A copy with no .git: its package.json and pnpm's workspace file say where it is.
    const copy = path.join(top, "copy");
    mkdirSync(path.join(copy, "apps/web"), { recursive: true });
    writeFileSync(path.join(copy, "pnpm-workspace.yaml"), "");
    writeFileSync(path.join(copy, "apps/web/package.json"), "{}\n");
    program(copy, "git");
    /** Where a program runs, and the folders named beside it. */
    const places = [[repo, []], [nested, []], [elsewhere, [repo]], [path.join(copy, "apps/web"), []]];
    const environments = [
      { env: { PATH: `.:bin::${repo}:${tools}`, KEPT: "1" }, platform: "linux" },
      { env: { Path: `.;${repo};"${tools}"`, SystemRoot: path.resolve("/Windows") }, platform: "win32" },
      { env: { PATH: tools }, platform: "win32" },
      { env: { PATH: repo }, platform: "linux" },
      { env: {}, platform: "win32" },
      { env: {}, platform: "linux" },
      { env: { PATH: `.:${copy}` }, platform: "linux" },
    ];
    for (const options of environments) {
      for (const [cwd, apart] of places) {
        const repositories = [cwd, ...apart];
        assert.deepEqual(childEnv(options.env, options.platform, repositories), cli.childEnv(options.env, options.platform, repositories));
        for (const name of ["git", "npm", "pnpm", "absent"]) {
          for (const args of [["--version"], ["a&b"]]) {
            assert.deepEqual(
              outcome(() => launch(name, args, cwd, { ...options, apart })),
              outcome(() => cli.launch(name, args, cwd, { ...options, apart })),
              `${name} ${args} in ${cwd} with ${JSON.stringify(options)}`,
            );
          }
        }
      }
    }
  });
});

describe("the scripts", () => {
  // A script that comes to start programs goes on this list once it starts them by `launch` or by a full path.
  it("that start a program start none by a bare name", () => {
    const starting = readdirSync(SCRIPTS).filter((file) => /["'](?:node:)?child_process["']/.test(readFileSync(path.join(SCRIPTS, file), "utf8")));
    assert.deepEqual(starting.sort(), ["git.mjs", "lockfile.mjs", "loupe.mjs"]);
    for (const file of starting) assert.doesNotMatch(readFileSync(path.join(SCRIPTS, file), "utf8"), /\b(?:exec|execFile|spawn)(?:Sync)?\(\s*["'`]/, file);
  });
});

/** A script that leaves the file `file`. */
const leaving = (file) => `require("node:fs").writeFileSync(${JSON.stringify(file)}, "");\n`;

/** A script that adds `tool` and its arguments to `calls`. */
const recording = (tool, calls) =>
  `require("node:fs").appendFileSync(${JSON.stringify(calls)}, [${JSON.stringify(tool)}, ...process.argv.slice(2)].join(" ") + "\\n");\n`;

/** This process's environment with `folders` first in PATH, under that one name: Windows writes it `Path`. */
function ahead(...folders) {
  const rest = Object.fromEntries(Object.entries(process.env).filter(([key]) => key.toUpperCase() !== "PATH"));
  return { ...rest, PATH: [...folders, process.env.PATH].join(path.delimiter) };
}

// A `.` ahead in PATH finds a repository's own program by a bare name, as Windows does by itself.
describe("a program the repository holds", () => {
  /** A committed repository holding a `git`, `npm` and `pnpm` that each leave `ran`, with stand-ins outside it. */
  function trap() {
    const top = scratch();
    const repo = path.join(top, "repo");
    const tools = path.join(top, "tools");
    const calls = path.join(top, "calls");
    const ran = path.join(top, "ran");
    mkdirSync(repo);
    // By its full path: run by its name here, Windows would take the one planted below.
    const real = realProgram("git");
    const git = (...args) => execFileSync(real, ["-c", "user.name=t", "-c", "user.email=t@t", ...args], { cwd: repo });
    git("init", "-q");
    writeFileSync(path.join(repo, "package.json"), "{}\n");
    writeFileSync(path.join(repo, "pnpm-lock.yaml"), "lockfileVersion: '9.0'\nimporters:\n  .: {}\n");
    for (const name of ["git", "npm", "pnpm"]) standIn(repo, name, leaving(ran));
    git("add", ".");
    git("commit", "-qm", "a repository");
    for (const name of ["npm", "pnpm"]) standIn(tools, name, recording(name, calls));
    // Each does run where a shell there takes it by its name, or the tests would prove nothing.
    const env = ahead(".");
    delete env.NoDefaultCurrentDirectoryInExePath;
    for (const name of ["git", "npm", "pnpm"]) {
      execSync(`${name} --version`, { cwd: repo, env, stdio: "ignore" });
      assert.ok(existsSync(ran), `the planted ${name} doesn't run`);
      rmSync(ran);
    }
    /** Runs a script in the repository, with `first` first in PATH and the stand-ins next. */
    const run = (first, script, ...args) => {
      const env = { ...ahead(first, tools), XDG_CACHE_HOME: path.join(top, "cache") };
      return spawnSync(process.execPath, [path.join(SCRIPTS, script), ...args], { cwd: repo, encoding: "utf8", env });
    };
    return { repo, run, ran: () => existsSync(ran), calls: () => (existsSync(calls) ? readFileSync(calls, "utf8") : "") };
  }

  it("is not the package manager that fetches for a copy of a workspace with no .git, started in an app", () => {
    const top = scratch();
    const root = path.join(top, "copy");
    const app = path.join(root, "apps/web");
    const tools = path.join(top, "tools");
    const calls = path.join(top, "calls");
    mkdirSync(app, { recursive: true });
    writeFileSync(path.join(root, "package.json"), '{ "workspaces": ["apps/*"] }\n');
    writeFileSync(path.join(root, "pnpm-lock.yaml"), "lockfileVersion: '9.0'\n");
    writeFileSync(path.join(app, "package.json"), "{}\n");
    const bin = path.join(root, "node_modules/.bin");
    standIn(bin, "pnpm", leaving(path.join(top, "ran")));
    standIn(tools, "pnpm", recording("pnpm", calls));
    const env = { ...ahead(bin, tools), XDG_CACHE_HOME: path.join(top, "cache") };
    spawnSync(process.execPath, [path.join(SCRIPTS, "loupe.mjs"), "check"], { cwd: app, encoding: "utf8", env });
    assert.equal(existsSync(path.join(top, "ran")), false);
    assert.match(readFileSync(calls, "utf8"), /^pnpm add --ignore-scripts /);
  });
  it("is not the git the scripts run", () => {
    const { run, ran } = trap();
    const out = run(".", "lockfile.mjs", "report");
    assert.equal(ran(), false);
    assert.equal(out.status, 0, out.stderr);
  });

  it("is not the package manager that fetches a release", () => {
    const { repo, run, ran, calls } = trap();
    // It fetches in a folder of its own, where `.` finds nothing of the repository's: the repository itself in PATH,
    // as running through the package manager puts its `node_modules/.bin` there.
    run(repo, "loupe.mjs", "check");
    assert.equal(ran(), false);
    assert.match(calls(), /^pnpm add --ignore-scripts /);
  });
});
