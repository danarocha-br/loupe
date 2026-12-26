import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, describe, it } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { detectPackageManager, findRoot, lockfileName } from "../scripts/ledger.mjs";
import { chooseCommand } from "../scripts/loupe.mjs";
import { LOUPE_PACKAGE, LOUPE_VERSION } from "../scripts/pin.mjs";

// The repo root, the package manager and its lockfile: the plugin's copies of the CLI's rules (ADR 0015), held equal to the CLI
// built in this workspace, and what the runner fetches and runs by them.

const workspace = fileURLToPath(new URL("../../..", import.meta.url));
const runner = fileURLToPath(new URL("../scripts/loupe.mjs", import.meta.url));

const cli = async (file) => {
  const built = path.join(workspace, "packages/loupe/dist", file);
  assert.ok(existsSync(built), "build the CLI first: pnpm --filter @danarocha/loupe build");
  return import(pathToFileURL(built).href);
};
const { repoRootAbove, detectPackageManager: detectedByCli } = await cli("compat/repo.js");

const { packageManagerFor } = await cli("package-manager/package-manager.js");

const made = [];
after(() => made.forEach((dir) => rmSync(dir, { recursive: true, force: true })));

/** A scratch folder holding `files`; a value that isn't a string is written as JSON. */
function scratch(files = {}) {
  const root = realpathSync(mkdtempSync(path.join(tmpdir(), "loupe-rules-")));
  made.push(root);
  for (const [rel, value] of Object.entries(files)) write(root, rel, value);
  return root;
}

function write(root, rel, value) {
  const file = path.join(root, rel);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, typeof value === "string" ? value : JSON.stringify(value));
}

const BOM = "\uFEFF";
const marked = (value) => `${BOM}${JSON.stringify(value)}`;
const PNPM_WORKSPACE = "packages:\n  - apps/*\n";

describe("the repo root", () => {
  /** Each layout, the folder below it to start from, and where the root is (undefined for none). */
  const layouts = {
    "a pnpm workspace": [{ "pnpm-workspace.yaml": PNPM_WORKSPACE, "apps/web/x": "" }, "apps/web", "."],
    "npm workspaces, with no pnpm-workspace.yaml": [{ "package.json": { workspaces: ["apps/*"] }, "apps/web/x": "" }, "apps/web", "."],
    "a marked package.json that declares workspaces": [{ "package.json": marked({ workspaces: ["apps/*"] }), "apps/web/x": "" }, "apps/web", "."],
    "an empty workspaces list": [{ "package.json": { workspaces: [] }, "apps/web/x": "" }, "apps/web", "."],
    "one app in a git repository": [{ ".git/x": "", "package.json": {}, "src/x": "" }, "src", "."],
    "a worktree, whose .git is a file": [{ ".git": "gitdir: elsewhere\n", "src/x": "" }, "src", "."],
    "a pnpm-workspace.yaml above a package.json with workspaces": [
      { "pnpm-workspace.yaml": PNPM_WORKSPACE, "apps/web/package.json": { workspaces: ["x"] }, "apps/web/src/x": "" },
      "apps/web/src",
      ".",
    ],
    "a workspace above a nested git repository": [
      { "package.json": { workspaces: ["apps/*"] }, "apps/web/.git/x": "", "apps/web/src/x": "" },
      "apps/web/src",
      ".",
    ],
    "a git repository above a workspace": [
      { ".git/x": "", "code/package.json": { workspaces: ["*"] }, "code/app/x": "" },
      "code/app",
      "code",
    ],
    "a package.json that isn't JSON, under git": [{ ".git/x": "", "src/package.json": "{", "src/x": "" }, "src", "."],
    "a folder no repository holds": [{ "src/x": "" }, "src", undefined],
  };

  for (const [name, [files, from, want]] of Object.entries(layouts)) {
    it(`is the CLI's for ${name}`, () => {
      const top = scratch(files);
      const root = want === undefined ? undefined : path.join(top, want);
      assert.equal(findRoot(path.join(top, from)), root);
      assert.equal(repoRootAbove(path.join(top, from)), root);
    });
  }
});

describe("the package manager", () => {
  // Read from the CLI's source, so a sign added there fails here until the plugin reads it too.
  const source = readFileSync(path.join(workspace, "packages/loupe/src/compat/repo.ts"), "utf8");
  const signs = [...source.matchAll(/\{ file: "([^"]+)", name: "(\w+)" \}/g)].map((m) => m[1]);
  const fields = [undefined, "", "pnpm@10.18.3", "pnpm", "npm@11.0.0", "yarn@4.0.0", "bun@1.2.0", "deno@2.5.0", "@10", 9];

  /** What both say of a root holding `present`, its package.json as `manifest`. */
  function both(present, manifest) {
    const files = Object.fromEntries(present.map((file) => [file, ""]));
    const root = scratch(manifest === undefined ? files : { ...files, "package.json": manifest });
    return [detectPackageManager(root), detectedByCli(root).name];
  }

  it("is the CLI's for every set of signs", () => {
    assert.ok(signs.length >= 7, `found ${signs.length} signs in the CLI`);
    for (let bits = 0; bits < 2 ** signs.length; bits += 1) {
      const present = signs.filter((_, i) => bits & (1 << i));
      const [mine, theirs] = both(present);
      assert.equal(mine, theirs, present.join(" + ") || "no sign");
    }
  });

  it("is the CLI's for every packageManager field, which wins over the signs, marked file or not", () => {
    for (const field of fields) {
      for (const present of [[], ["pnpm-workspace.yaml"], ["package-lock.json"], ["yarn.lock", "pnpm-lock.yaml"]]) {
        const manifest = { packageManager: field };
        for (const written of [manifest, marked(manifest)]) {
          const [mine, theirs] = both(present, written);
          assert.equal(mine, theirs, `${JSON.stringify(field)} with ${present.join(" + ") || "no sign"}`);
        }
      }
    }
  });
});

describe("the lockfile", () => {
  it("is the one the CLI names, for pnpm and for npm, npm-shrinkwrap.json first", () => {
    for (const [present, want] of [
      [["pnpm-lock.yaml"], "pnpm-lock.yaml"],
      [["pnpm-workspace.yaml"], "pnpm-lock.yaml"],
      [["package-lock.json"], "package-lock.json"],
      [["npm-shrinkwrap.json"], "npm-shrinkwrap.json"],
      [["package-lock.json", "npm-shrinkwrap.json"], "npm-shrinkwrap.json"],
    ]) {
      const root = scratch(Object.fromEntries(present.map((file) => [file, ""])));
      assert.equal(lockfileName(root), want, present.join(" + "));
      assert.equal(packageManagerFor(detectedByCli(root))?.lockfile, want, present.join(" + "));
    }
  });
});

describe("running a release before there is a copy", () => {
  const args = ["init", "--app", "apps/web"];
  const choice = (packageManager) => chooseCommand({ args, pinned: true, packageManager });

  it("is the pinned release, fetched with pnpm under pnpm", () => {
    const { tool, fetch, argv } = choice("pnpm");
    assert.deepEqual({ tool, fetch, argv }, { tool: "pnpm", fetch: `${LOUPE_PACKAGE}@${LOUPE_VERSION}`, argv: args });
  });

  it("is fetched with npm everywhere else", () => {
    for (const packageManager of ["npm", "yarn", "bun", null]) {
      const { tool, fetch, argv } = choice(packageManager);
      assert.deepEqual({ tool, fetch, argv }, { tool: "npm", fetch: `${LOUPE_PACKAGE}@${LOUPE_VERSION}`, argv: args });
    }
  });

  /**
   * Runs the runner in `from`, with stand-ins for pnpm and npm that record who ran, where and with what, and install
   * a loupe that records the same of its own run. Both `npx` and a `node` in the repo's `node_modules/.bin` record
   * too, and neither may run.
   */
  function ran(files, from = ".") {
    const top = scratch(files);
    const bin = path.join(top, "bin");
    const record = path.join(top, "ran");
    const say = (name) => `#!/bin/sh\n{ echo ${name}; pwd -P; printf '%s\\n' "$@"; } >> ${JSON.stringify(record)}\n`;
    const release = path.join(top, "release.cjs");
    write(
      top,
      "release.cjs",
      `require("node:fs").appendFileSync(${JSON.stringify(record)}, ["--", "loupe", process.cwd(), ...process.argv.slice(2)].join("\\n") + "\\n");\n`,
    );
    const manifest = JSON.stringify({ name: LOUPE_PACKAGE, version: LOUPE_VERSION, bin: { loupe: "dist/bin.cjs" } });
    const copy = `node_modules/${LOUPE_PACKAGE}`;
    const installs = `mkdir -p ${copy}/dist\necho '${manifest}' > ${copy}/package.json\ncp ${JSON.stringify(release)} ${copy}/dist/bin.cjs\n`;
    const shadows = path.join(top, "repo/node_modules/.bin");
    for (const [dir, name, body] of [
      [bin, "pnpm", say("pnpm") + installs],
      [bin, "npm", say("npm") + installs],
      [bin, "npx", say("npx")],
      [shadows, "node", say("the-repo's-node")],
    ]) {
      write(dir, name, body);
      chmodSync(path.join(dir, name), 0o755);
    }
    const result = spawnSync(process.execPath, [runner, "generate"], {
      cwd: path.join(top, "repo", from),
      encoding: "utf8",
      env: { ...process.env, PATH: `${bin}${path.delimiter}${process.env.PATH}`, XDG_CACHE_HOME: path.join(top, "cache") },
    });
    assert.equal(result.status, 0, result.stderr);
    const inRepo = (cwd) => path.relative(path.join(top, "repo"), cwd) || ".";
    return readFileSync(record, "utf8")
      .trim()
      .split("\n--\n")
      .map((run) => {
        const [program, cwd, ...argv] = run.split("\n");
        return { program, cwd: inRepo(cwd), dir: cwd, argv };
      });
  }

  const spec = `${LOUPE_PACKAGE}@${LOUPE_VERSION}`;
  const INSTALLS = { pnpm: ["add", "--ignore-scripts", "--ignore-workspace", spec], npm: ["install", "--ignore-scripts", "--no-audit", "--no-fund", spec] };

  /** One run of each program: `tool`'s outside the repo, in a folder that is gone after, then loupe's at `root`. */
  function assertFetched(runs, tool, root) {
    assert.deepEqual(
      runs.map((run) => run.program),
      [tool, "loupe"],
    );
    const [got, loupe] = runs;
    assert.ok(got.cwd.startsWith(".."), `${tool} ran in the repo, at ${got.cwd}`);
    assert.equal(existsSync(got.dir), false, `the folder ${tool} installed into is left behind`);
    assert.deepEqual(got.argv, INSTALLS[tool]);
    assert.deepEqual({ cwd: loupe.cwd, argv: loupe.argv }, { cwd: root, argv: ["generate"] });
  }

  it("fetches with pnpm outside a pnpm workspace, and runs loupe from its root", () => {
    const files = { "repo/pnpm-workspace.yaml": PNPM_WORKSPACE, "repo/apps/web/x": "" };
    assertFetched(ran(files, "apps/web"), "pnpm", ".");
  });

  it("does so for one app with pnpm's lockfile and no workspace file, which it no longer refuses", () => {
    const files = { "repo/.git/x": "", "repo/pnpm-lock.yaml": "", "repo/src/x": "" };
    assertFetched(ran(files, "src"), "pnpm", ".");
  });

  it("fetches with npm outside an npm workspaces repo", () => {
    const files = { "repo/package.json": { workspaces: ["apps/*"] }, "repo/package-lock.json": "{}", "repo/apps/web/x": "" };
    assertFetched(ran(files, "apps/web"), "npm", ".");
  });

  it("does the same, for the check to refuse, in a yarn repo and in a folder no repository holds", () => {
    assertFetched(ran({ "repo/.git/x": "", "repo/yarn.lock": "" }), "npm", ".");
    assertFetched(ran({ "repo/src/x": "" }, "src"), "npm", "src");
  });
});
