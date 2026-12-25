import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, describe, it } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { detectPackageManager, findRoot } from "../scripts/ledger.mjs";
import { chooseCommand } from "../scripts/loupe.mjs";
import { LOUPE_PACKAGE, LOUPE_VERSION } from "../scripts/pin.mjs";

// The repo root and the package manager: the plugin's copies of the CLI's rules (ADR 0015), held equal to the CLI
// built in this workspace, and what the runner spawns by them.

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

describe("running a release before there is a copy", () => {
  const args = ["init", "--app", "apps/web"];
  const choice = (packageManager) => chooseCommand({ args, pinned: true, packageManager });

  it("is the Package manager's runRelease under pnpm", () => {
    const release = packageManagerFor({ name: "pnpm", field: null, signs: [] }).runRelease(LOUPE_PACKAGE, LOUPE_VERSION, args);
    const { command, argv } = choice("pnpm");
    assert.deepEqual([command, ...argv], release.argv);
    // The runner spawns from the repo root (below).
    assert.equal(release.cwd, ".");
  });

  it("is npx, never asking, everywhere else", () => {
    for (const packageManager of ["npm", "yarn", "bun", null]) {
      const { command, argv } = choice(packageManager);
      assert.deepEqual([command, ...argv], ["npx", "--yes", `${LOUPE_PACKAGE}@${LOUPE_VERSION}`, ...args], String(packageManager));
    }
  });

  /** Runs the runner in `from`, with stand-ins for pnpm and npx that record who ran, where and with what. */
  function ran(files, from = ".") {
    const top = scratch(files);
    const bin = path.join(top, "bin");
    const record = path.join(top, "ran");
    for (const name of ["pnpm", "npx"]) {
      write(bin, name, `#!/bin/sh\n{ echo ${name}; pwd -P; printf '%s\\n' "$@"; } > ${JSON.stringify(record)}\n`);
      chmodSync(path.join(bin, name), 0o755);
    }
    const result = spawnSync(process.execPath, [runner, "generate"], {
      cwd: path.join(top, "repo", from),
      encoding: "utf8",
      env: { ...process.env, PATH: `${bin}${path.delimiter}${process.env.PATH}` },
    });
    assert.equal(result.status, 0, result.stderr);
    const [program, cwd, ...argv] = readFileSync(record, "utf8").trim().split("\n");
    return { program, cwd: path.relative(path.join(top, "repo"), cwd) || ".", argv };
  }

  const spec = `${LOUPE_PACKAGE}@${LOUPE_VERSION}`;

  it("runs pnpm dlx from the root of a pnpm workspace", () => {
    const files = { "repo/pnpm-workspace.yaml": PNPM_WORKSPACE, "repo/apps/web/x": "" };
    assert.deepEqual(ran(files, "apps/web"), { program: "pnpm", cwd: ".", argv: ["dlx", spec, "generate"] });
  });

  it("runs pnpm dlx for one app with pnpm's lockfile and no workspace file, which it no longer refuses", () => {
    const files = { "repo/.git/x": "", "repo/pnpm-lock.yaml": "", "repo/src/x": "" };
    assert.deepEqual(ran(files, "src"), { program: "pnpm", cwd: ".", argv: ["dlx", spec, "generate"] });
  });

  it("runs npx from the root of an npm workspaces repo", () => {
    const files = { "repo/package.json": { workspaces: ["apps/*"] }, "repo/package-lock.json": "{}", "repo/apps/web/x": "" };
    assert.deepEqual(ran(files, "apps/web"), { program: "npx", cwd: ".", argv: ["--yes", spec, "generate"] });
  });

  it("runs npx, for the check to refuse, in a yarn repo and in a folder no repository holds", () => {
    assert.equal(ran({ "repo/.git/x": "", "repo/yarn.lock": "" }).program, "npx");
    assert.equal(ran({ "repo/src/x": "" }, "src").cwd, "src");
  });
});
