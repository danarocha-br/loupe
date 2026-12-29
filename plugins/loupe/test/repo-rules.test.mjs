import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, describe, it } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { detectPackageManager, findRoot, lockfileName, readLedger, REASONS } from "../scripts/ledger.mjs";
import { chooseCommand } from "../scripts/loupe.mjs";
import { APP_FOLDER_LEDGER, LEDGER, LOUPE_PACKAGE, LOUPE_VERSION } from "../scripts/pin.mjs";
import { standIn } from "../../../packages/loupe/test/stand-in.mjs";

// The repo root, where the ledger is, the package manager and its lockfile: the plugin's copies of the CLI's rules (ADR
// 0015 and 0017), held equal to the CLI built in this workspace, and what the runner fetches and runs by them.

const workspace = fileURLToPath(new URL("../../..", import.meta.url));
const runner = fileURLToPath(new URL("../scripts/loupe.mjs", import.meta.url));

const cli = async (file) => {
  const built = path.join(workspace, "packages/loupe/dist", file);
  assert.ok(existsSync(built), "build the CLI first: pnpm --filter @danarocha/loupe build");
  return import(pathToFileURL(built).href);
};
const { repoRootAbove, detectPackageManager: detectedByCli } = await cli("compat/repo.js");

const { packageManagerFor } = await cli("package-manager/package-manager.js");
const { placeAt } = await cli("layer-place.js");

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
    "an app under git whose pnpm-workspace.yaml holds settings alone": [
      { ".git/x": "", "pnpm-workspace.yaml": "onlyBuiltDependencies:\n  - sharp\n", "src/x": "" },
      "src",
      ".",
    ],
    "settings alone below the top of the git repository": [
      { ".git/x": "", "app/pnpm-workspace.yaml": "packages: []\n", "app/src/x": "" },
      "app/src",
      ".",
    ],
    "settings alone below a workspace": [
      { "pnpm-workspace.yaml": PNPM_WORKSPACE, "apps/web/pnpm-workspace.yaml": "packages:\n", "apps/web/src/x": "" },
      "apps/web/src",
      ".",
    ],
    "a single app's ledger, with no git": [{ "loupe/loupe.ledger.json": "{}", "src/x": "" }, "src", "."],
    "settings alone, with no git": [{ "pnpm-workspace.yaml": "packages: []\n", "src/x": "" }, "src", "."],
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

describe("a pnpm-workspace.yaml that lists packages", () => {
  // Under a git repository: the file's own folder is the root when it lists packages, and the top of git when not.
  for (const text of [
    "",
    "packages:",
    "packages:\n",
    "packages: []\n",
    "packages: [ ] # none\n",
    "packages: null\n",
    "packages: ~\n",
    "packages: {}\n",
    "packages:\ncatalog:\n  react: 19.2.4\n",
    "# packages:\n#   - apps/*\n",
    "catalog:\n  packages: 1.0.0\n",
    "packages:\n  - apps/*\n",
    "packages:\n- apps/*\n",
    "packages:\r\n  - apps/*\r\n",
    "packages:\n\n  # the apps\n  - apps/*\n",
    'packages: ["apps/*"]\n',
    '"packages":\n  - apps/*\n',
    "'packages' : [apps/*]\n",
    `${BOM}packages:\n  - apps/*\n`,
    "overrides:\n  x: 1.0.0\npackages:\n  - .\n",
  ]) {
    it(`is the CLI's reading of ${JSON.stringify(text)}`, () => {
      const top = scratch({ ".git/x": "", "app/pnpm-workspace.yaml": text, "app/src/x": "" });
      const from = path.join(top, "app/src");
      assert.ok([top, path.join(top, "app")].includes(findRoot(from)));
      assert.equal(findRoot(from), repoRootAbove(from));
    });
  }
});

describe("where the ledger is", () => {
  const YES = { formatVersion: 1, untestedAccepted: [{ app: ".", item: "runtime", seen: "x", acceptedAt: "2026-12-27" }] };
  const installed = (version, app) => ({ formatVersion: 1, loupe: { package: LOUPE_PACKAGE, version }, productLayer: { app } });
  const WORKSPACE = { ...installed("0.1.1", "apps/web"), ...YES };
  const SINGLE = installed("0.2.0", ".");
  const none = { version: undefined, app: undefined };
  const inWorkspace = { version: "0.1.1", app: "apps/web" };
  const inApp = { version: "0.2.0", app: "." };

  /** The ledgers in the repo, what the plugin reads, and where the CLI says Loupe is. */
  const cases = {
    "a workspace's": [{ [LEDGER]: WORKSPACE }, inWorkspace, "packages/loupe"],
    "a single app's": [{ [APP_FOLDER_LEDGER]: SINGLE }, inApp, "loupe"],
    "neither": [{}, none],
    "a workspace's yes alone": [{ [LEDGER]: YES }, none],
    "a single app's yes alone": [{ [APP_FOLDER_LEDGER]: YES }, none],
    "a yes alone beside a single app's": [{ [LEDGER]: YES, [APP_FOLDER_LEDGER]: SINGLE }, inApp, "loupe"],
    "a yes alone beside a workspace's": [{ [LEDGER]: WORKSPACE, [APP_FOLDER_LEDGER]: YES }, inWorkspace, "packages/loupe"],
  };
  for (const [name, [files, want, place]] of Object.entries(cases)) {
    // What is installed decides, whatever shape the repo has now.
    for (const shape of [{}, { "pnpm-workspace.yaml": PNPM_WORKSPACE }]) {
      it(`is the CLI's for ${name}, ${"pnpm-workspace.yaml" in shape ? "in a workspace" : "in a single app"}`, () => {
        const root = scratch({ ".git/x": "", "package.json": {}, ...shape, ...files });
        assert.deepEqual({ ...none, ...readLedger(root) }, want);
        if (place) assert.equal(placeAt(root).path, place);
      });
    }
  }

  it("is refused for two installs, in the CLI's words", () => {
    // A ledger that isn't JSON can't be said to be no install.
    for (const other of [SINGLE, "{", {}]) {
      const root = scratch({ ".git/x": "", [LEDGER]: WORKSPACE, [APP_FOLDER_LEDGER]: other });
      const thrown = (read) => {
        try {
          read(root);
        } catch (error) {
          return { message: error.message, reason: error.reason };
        }
        return undefined;
      };
      const mine = thrown(readLedger);
      assert.deepEqual(mine, thrown(placeAt));
      assert.deepEqual(mine, {
        message: "Loupe is recorded in two places, packages/loupe and loupe/. Remove one of them before running this again.",
        reason: REASONS.ledger,
      });
    }
  });

  it("is not in packages/ when that is a file, as for the CLI", () => {
    const root = scratch({ ".git/x": "", packages: "", [APP_FOLDER_LEDGER]: SINGLE });
    assert.deepEqual(readLedger(root), inApp);
    assert.equal(placeAt(root).path, "loupe");
    assert.deepEqual(readLedger(scratch({ ".git/x": "", packages: "" })), {});
  });

  it("is never through a link at loupe/, as for the CLI", () => {
    const root = scratch({ ".git/x": "", "elsewhere/loupe.ledger.json": SINGLE, [LEDGER]: WORKSPACE });
    symlinkSync(path.join(root, "elsewhere"), path.join(root, "loupe"));
    assert.deepEqual(readLedger(root), inWorkspace);
    assert.equal(placeAt(root).path, "packages/loupe");
  });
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
    const say = (name) =>
      `const fs = require("node:fs");\n` +
      `fs.appendFileSync(${JSON.stringify(record)}, [${JSON.stringify(name)}, process.cwd(), ...process.argv.slice(2)].join("\\n") + "\\n");\n`;
    const release = path.join(top, "release.cjs");
    write(
      top,
      "release.cjs",
      `require("node:fs").appendFileSync(${JSON.stringify(record)}, ["--", "loupe", process.cwd(), ...process.argv.slice(2)].join("\\n") + "\\n");\n`,
    );
    const manifest = JSON.stringify({ name: LOUPE_PACKAGE, version: LOUPE_VERSION, bin: { loupe: "dist/bin.cjs" } });
    const copy = `node_modules/${LOUPE_PACKAGE}`;
    const installs =
      `fs.mkdirSync(${JSON.stringify(`${copy}/dist`)}, { recursive: true });\n` +
      `fs.writeFileSync(${JSON.stringify(`${copy}/package.json`)}, ${JSON.stringify(manifest)});\n` +
      `fs.copyFileSync(${JSON.stringify(release)}, ${JSON.stringify(`${copy}/dist/bin.cjs`)});\n`;
    const shadows = path.join(top, "repo/node_modules/.bin");
    for (const [dir, name, body] of [
      [bin, "pnpm", say("pnpm") + installs],
      [bin, "npm", say("npm") + installs],
      [bin, "npx", say("npx")],
      [shadows, "node", say("the-repo's-node")],
    ]) {
      standIn(dir, name, body);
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
