import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { unsealable, windows } from "../../../packages/loupe/test/any-system.mjs";
import { standIn } from "../../../packages/loupe/test/stand-in.mjs";
import { predatesJson } from "../scripts/loupe.mjs";
import { APP_FOLDER_LEDGER, LEDGER, LOUPE_PACKAGE } from "../scripts/pin.mjs";

// A cloned repo decides what its ledger and its node_modules say. These run the plugin's scripts as the skills do,
// on hostile values, with a stand-in `pnpm` and `npm` on PATH that record what they were asked to install, and a stand-in bin
// that records that it ran: nothing any of them records is something the person chose.

const RUNNER = fileURLToPath(new URL("../scripts/loupe.mjs", import.meta.url));
const UPGRADE = fileURLToPath(new URL("../scripts/upgrade.mjs", import.meta.url));
const made = [];
after(() => {
  for (const dir of made) rmSync(dir, { recursive: true, force: true });
});

function write(root, rel, value) {
  const file = path.join(root, rel);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, typeof value === "string" ? value : JSON.stringify(value));
  return file;
}

/** A bin that leaves `ran` beside it when Node runs it. */
const marker = (dir) => `require("node:fs").writeFileSync(${JSON.stringify(path.join(dir, "ran"))}, __filename);\n`;

/**
 * A scratch folder holding a pnpm workspace (`repo`), or an npm one, a folder beside it (`outside`) and a stand-in
 * `pnpm` and `npm` (`bin`), each writing its arguments to `pnpm-ran` or `npm-ran` and installing a release into the
 * folder it runs in. That release's bin writes its own to `loupe-ran`, printing a Result when the arguments ask for one.
 */
function scratch({ npm = false } = {}) {
  const top = realpathSync(mkdtempSync(path.join(tmpdir(), "loupe-ledger-")));
  made.push(top);
  const repo = path.join(top, "repo");
  if (npm) {
    write(repo, "package.json", { name: "repo", workspaces: ["apps/*", "packages/*"] });
    write(repo, "package-lock.json", { lockfileVersion: 3, packages: {} });
  } else {
    write(repo, "pnpm-workspace.yaml", "packages:\n  - apps/*\n");
  }
  write(repo, "apps/web/package.json", { name: "web" });
  const bin = path.join(top, "bin");
  write(top, "release/package.json", { name: LOUPE_PACKAGE, version: "0.0.7", bin: { loupe: "bin.cjs" } });
  write(
    top,
    "release/bin.cjs",
    `const args = process.argv.slice(2);\n` +
      `require("node:fs").writeFileSync(${JSON.stringify(path.join(top, "loupe-ran"))}, args.join("\\n"));\n` +
      `if (args.includes("--json")) console.log(JSON.stringify({ formatVersion: 1, command: args[0], outcome: "ok" }));\n`,
  );
  const into = `node_modules/${LOUPE_PACKAGE}`;
  for (const tool of ["pnpm", "npm"]) {
    standIn(
      bin,
      tool,
      `const fs = require("node:fs");\n` +
        `fs.writeFileSync(${JSON.stringify(path.join(top, `${tool}-ran`))}, process.argv.slice(2).join("\\n") + "\\n");\n` +
        `fs.cpSync(${JSON.stringify(path.join(top, "release"))}, ${JSON.stringify(into)}, { recursive: true });\n`,
    );
  }
  return { top, repo, outside: path.join(top, "outside"), bin };
}

/** A copy of Loupe under `<root>/<app>`, its bin a marker. */
function copy(root, app, pkg = {}) {
  const dir = path.join(root, app, "node_modules", ...LOUPE_PACKAGE.split("/"));
  write(dir, "dist/bin.js", marker(dir));
  write(dir, "package.json", { name: LOUPE_PACKAGE, version: "0.0.7", bin: { loupe: "dist/bin.js" }, ...pkg });
  return dir;
}

function ledger(repo, { version = "0.0.7", app = "apps/web" } = {}) {
  write(repo, LEDGER, { formatVersion: 1, loupe: { package: LOUPE_PACKAGE, version }, productLayer: { app, name: "@repo/loupe", path: "packages/loupe" } });
}

function run(s, script, args) {
  const result = spawnSync(process.execPath, [script, ...args], {
    cwd: s.repo,
    encoding: "utf8",
    env: { ...process.env, PATH: `${s.bin}${path.delimiter}${process.env.PATH}`, XDG_CACHE_HOME: path.join(s.top, "cache") },
  });
  const lines = (name) => {
    const file = path.join(s.top, name);
    return existsSync(file) ? readFileSync(file, "utf8").trim().split("\n") : undefined;
  };
  return { ...result, pnpm: lines("pnpm-ran"), npm: lines("npm-ran"), loupe: lines("loupe-ran") };
}

/** Every `ran` marker under `dir`, following no link. */
function ranUnder(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(dir, entry.name);
    if (entry.name === "ran") return [file];
    return entry.isDirectory() ? ranUnder(file) : [];
  });
}

describe("the runner and a crafted ledger version", () => {
  const hostile = [
    "github:someone/else",
    "git+https://example.com/x.git",
    "git+file:///tmp/x",
    "https://example.com/x.tgz",
    "file:../x",
    "npm:cowsay@1.6.0",
    "latest",
    "next",
    "^0.0.7",
    "~0.0.7",
    ">=0.0.7",
    "0.0.x",
    "*",
    "0.0.7 || 9.9.9",
    "0.0.7 --help",
    "-x",
    " 0.0.7",
    "0.0.7\n",
    "v0.0.7",
    "0.0.07",
    "0.0.7+build",
    "0.0.7-01",
    "0.0.7-beta..1",
    // Past what npm's semver reads as a version (a core number above Number.MAX_SAFE_INTEGER, or more than 256
    // characters), so pnpm would take it for a dist-tag.
    "9007199254740992.0.0",
    "0.0.9007199254740992",
    `0.0.7-${"a".repeat(251)}`,
    "",
    7,
    null,
    { toString: "0.0.7" },
  ];

  for (const version of hostile) {
    it(`refuses ${JSON.stringify(version)} for doctor, before anything is fetched, and names the file and the field`, () => {
      const s = scratch();
      ledger(s.repo, { version });
      const result = run(s, RUNNER, ["doctor"]);
      assert.equal(result.pnpm, undefined, `pnpm ran: ${result.pnpm?.join(" ")}`);
      assert.equal(result.status, 4, result.stderr);
      assert.match(result.stderr, new RegExp(`${LEDGER.replace(/[./]/g, "\\$&")}: loupe\\.version`));
      assert.match(result.stderr, /Nothing was run or written\./);
    });
  }

  it("refuses it under --pinned too, and in upgrade status, which reads the same ledger", () => {
    const s = scratch();
    ledger(s.repo, { version: "github:someone/else" });
    const pinned = run(s, RUNNER, ["--pinned", "check"]);
    assert.equal(pinned.pnpm, undefined);
    assert.equal(pinned.status, 4);
    const status = run(s, UPGRADE, ["status"]);
    assert.equal(status.status, 2);
    assert.match(status.stderr, /loupe\.version/);
    assert.equal(status.stdout, "");
  });

  it("refuses a ledger that isn't JSON, rather than running as if there were none", () => {
    const s = scratch();
    write(s.repo, LEDGER, "{ not json");
    const result = run(s, RUNNER, ["doctor"]);
    assert.equal(result.pnpm, undefined);
    assert.equal(result.status, 4);
    assert.match(result.stderr, /isn't JSON/);
  });

  it("fetches an exact version the ledger records, a prerelease included, and the pin with no ledger", () => {
    const accepted = [
      "0.0.1",
      "0.0.7",
      "1.2.3-beta.1",
      "10.20.30-rc.0.x-y",
      "1.0.0-0a.1",
      "9007199254740991.0.0",
      `0.0.7-${"a".repeat(250)}`,
    ];
    for (const version of accepted) {
      const s = scratch();
      ledger(s.repo, { version });
      const result = run(s, RUNNER, ["doctor"]);
      assert.equal(result.status, 0, result.stderr);
      const json = predatesJson(version) ? [] : ["--json"];
      assert.deepEqual(result.pnpm, ["add", "--ignore-scripts", "--ignore-workspace", `${LOUPE_PACKAGE}@${version}`]);
      assert.deepEqual(result.loupe, ["doctor", ...json]);
    }
    const none = scratch();
    write(none.repo, LEDGER, { untestedAccepted: [] });
    assert.equal(run(none, RUNNER, ["--pinned", "check"]).status, 0);
  });
});

describe("the runner and a crafted app", () => {
  it("refuses an app that leads out of the repo by `..`, and runs nothing there", () => {
    const s = scratch();
    copy(s.outside, ".");
    ledger(s.repo, { app: "../outside" });
    const result = run(s, RUNNER, ["doctor"]);
    assert.deepEqual(ranUnder(s.top), []);
    assert.equal(result.pnpm, undefined);
    assert.equal(result.status, 4);
    assert.match(result.stderr, /loupe\.ledger\.json: productLayer\.app is "\.\.\/outside"/);
  });

  it("refuses an absolute app", () => {
    const s = scratch();
    ledger(s.repo, { app: s.outside });
    const result = run(s, RUNNER, ["doctor"]);
    assert.equal(result.pnpm, undefined);
    assert.equal(result.status, 4);
    assert.match(result.stderr, /productLayer\.app/);
  });

  it("refuses an app inside the repo whose real path is a symlink out of it", () => {
    const s = scratch();
    copy(s.outside, ".");
    mkdirSync(path.join(s.repo, "apps"), { recursive: true });
    symlinkSync(s.outside, path.join(s.repo, "apps/link"));
    ledger(s.repo, { app: "apps/link" });
    const result = run(s, RUNNER, ["doctor"]);
    assert.deepEqual(ranUnder(s.top), []);
    assert.equal(result.status, 4);
    assert.match(result.stderr, /productLayer\.app is "apps\/link"/);
  });

  it("refuses --app out of the repo, naming --app", () => {
    const s = scratch();
    copy(s.outside, ".");
    const result = run(s, RUNNER, ["--pinned", "check", "--app", "../outside"]);
    assert.deepEqual(ranUnder(s.top), []);
    assert.equal(result.pnpm, undefined);
    assert.equal(result.status, 4);
    assert.match(result.stderr, /--app is "\.\.\/outside"/);
  });

  it("judges the last --app, the one loupe acts on, however it is spelled", () => {
    for (const args of [
      ["--app", "apps/web", "--app", "../outside"],
      ["--app=apps/web", "--app", "../outside"],
      ["--app", "apps/web", "--app=../outside"],
    ]) {
      const s = scratch();
      copy(s.repo, "apps/web");
      copy(s.outside, ".");
      const result = run(s, RUNNER, ["--pinned", "check", ...args]);
      assert.deepEqual(ranUnder(s.top), [], args.join(" "));
      assert.equal(result.pnpm, undefined, args.join(" "));
      assert.equal(result.status, 4, args.join(" "));
      assert.match(result.stderr, /--app is "\.\.\/outside"/, args.join(" "));
    }
  });

  it("refuses a last --app with no folder after it, rather than fall back to the ledger's app", () => {
    const s = scratch();
    copy(s.repo, "apps/web");
    ledger(s.repo);
    const before = readFileSync(path.join(s.repo, "apps/web/package.json"), "utf8");
    const runner = run(s, RUNNER, ["doctor", "--app", "apps/web", "--app"]);
    assert.deepEqual(ranUnder(s.top), []);
    assert.equal(runner.pnpm, undefined);
    assert.equal(runner.status, 4);
    assert.match(runner.stderr, /--app is "", not an app folder/);
    const bump = run(s, UPGRADE, ["bump", "--app", "apps/web", "--app"]);
    assert.equal(bump.status, 2, bump.stderr);
    assert.match(bump.stderr, /--app is "", not an app folder/);
    assert.equal(readFileSync(path.join(s.repo, "apps/web/package.json"), "utf8"), before);
  });

  it("refuses an --app that reads as an option, as loupe init does, or names no folder, rather than fetch a release", () => {
    for (const [args, said] of [
      [["--app", "--app", "apps/web"], /--app is "--app", which reads as an option/],
      [["--app=--adopt"], /--app is "--adopt", which reads as an option.* pass it as \.\/--adopt/],
      [["--app="], /--app is "", not an app folder/],
    ]) {
      const s = scratch();
      ledger(s.repo);
      const result = run(s, RUNNER, ["doctor", ...args]);
      assert.equal(result.pnpm, undefined, args.join(" "));
      assert.equal(result.status, 4, args.join(" "));
      assert.match(result.stderr, said, args.join(" "));
    }
  });

  it("runs the copy of the last --app when two apps in the repo have one", () => {
    const s = scratch();
    write(s.repo, "apps/other/package.json", { name: "other" });
    copy(s.repo, "apps/web", { version: "0.0.6" });
    const other = copy(s.repo, "apps/other");
    ledger(s.repo);
    const result = run(s, RUNNER, ["doctor", "--app", "apps/web", "--app=apps/other"]);
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(ranUnder(s.top), [path.join(other, "ran")]);
  });

  it("refuses an app that is a symlink leading nowhere", () => {
    const s = scratch();
    mkdirSync(path.join(s.repo, "apps"), { recursive: true });
    symlinkSync(path.join(s.outside, "gone"), path.join(s.repo, "apps/dangling"));
    ledger(s.repo, { app: "apps/dangling/web" });
    const result = run(s, RUNNER, ["doctor"]);
    assert.equal(result.pnpm, undefined);
    assert.equal(result.status, 4);
    assert.match(result.stderr, /leads outside this repo .* or doesn't resolve/);
  });

  it("refuses an app that isn't a non-empty string", () => {
    for (const app of ["", 7, ["apps/web"], "apps/web\0x"]) {
      const s = scratch();
      ledger(s.repo, { app });
      const result = run(s, RUNNER, ["doctor"]);
      assert.equal(result.status, 4, JSON.stringify(app));
      assert.equal(result.pnpm, undefined);
    }
  });

  it("takes an app at the repo root, `.`, one inside it, and a ledger's app in a folder named --web", () => {
    for (const app of [".", "apps/web", "./apps/web", "--web"]) {
      const s = scratch();
      const dir = copy(s.repo, app);
      ledger(s.repo, { app });
      const result = run(s, RUNNER, ["doctor"]);
      assert.equal(result.status, 0, result.stderr);
      assert.deepEqual(ranUnder(s.top), [path.join(dir, "ran")]);
    }
  });
});

describe("the runner in a single app, a repo with no workspace", () => {
  /** A git repository whose app is its root, with Loupe's folder recording `ledger`; pnpm's file holds settings alone. */
  function singleApp(ledger, options) {
    const s = scratch(options);
    rmSync(path.join(s.repo, "apps"), { recursive: true });
    if (!options?.npm) write(s.repo, "pnpm-workspace.yaml", "onlyBuiltDependencies:\n  - sharp\n");
    write(s.repo, "package.json", { name: "shop" });
    write(s.repo, ".git/HEAD", "ref: refs/heads/main\n");
    write(s.repo, "src/x", "");
    write(s.repo, APP_FOLDER_LEDGER, ledger);
    return s;
  }
  const installed = (loupe, app = ".") => ({ formatVersion: 1, loupe: { package: LOUPE_PACKAGE, ...loupe }, productLayer: { app, path: "loupe" } });

  it("runs the app's own copy, at the root, under pnpm and npm", () => {
    for (const npm of [false, true]) {
      const s = singleApp(installed({ version: "0.0.7" }), { npm });
      const dir = copy(s.repo, ".");
      run(s, RUNNER, ["generate"]);
      assert.deepEqual(ranUnder(s.top), [path.join(dir, "ran")]);
    }
  });

  it("fetches the ledger's release where there is no copy", () => {
    const s = singleApp(installed({ version: "0.0.7" }));
    const result = run(s, RUNNER, ["doctor"]);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.pnpm.at(-1), `${LOUPE_PACKAGE}@0.0.7`);
  });

  it("refuses a crafted field, and names the folder's ledger", () => {
    for (const [ledger, said] of [
      [installed({ version: "latest" }), 'loupe/loupe.ledger.json: loupe.version is "latest"'],
      [installed({ version: "0.0.7" }, "../outside"), 'loupe/loupe.ledger.json: productLayer.app is "../outside"'],
      ["[]", "loupe/loupe.ledger.json isn't a JSON object"],
      ["{", "loupe/loupe.ledger.json isn't JSON"],
    ]) {
      const result = run(singleApp(ledger), RUNNER, ["doctor"]);
      assert.equal(result.status, 4, result.stderr);
      assert.ok(result.stderr.includes(said), result.stderr);
      assert.match(result.stderr, /git log -p -- loupe\/loupe\.ledger\.json/);
      assert.equal(result.pnpm, undefined);
    }
  });

  it("refuses two ledgers, and runs neither", () => {
    const s = singleApp(installed({ version: "0.0.7" }));
    ledger(s.repo, { app: "." });
    copy(s.repo, ".");
    const result = run(s, RUNNER, ["doctor"]);
    assert.equal(result.status, 4);
    assert.match(result.stderr, /recorded in two places, packages\/loupe and loupe\/\./);
    assert.equal(JSON.parse(result.stdout).reason, "unusable-ledger");
    assert.deepEqual(ranUnder(s.top), []);
    assert.equal(result.pnpm, undefined);
  });
});

describe("upgrade and the app's package.json", () => {
  it("refuses an app package.json that is a symlink out of the repo, and bump writes nothing there", () => {
    const s = scratch();
    const target = write(s.top, "outside/package.json", { name: "web", devDependencies: { [LOUPE_PACKAGE]: "0.0.1" } });
    rmSync(path.join(s.repo, "apps/web/package.json"));
    symlinkSync(target, path.join(s.repo, "apps/web/package.json"));
    ledger(s.repo, { version: "0.0.1" });
    for (const command of ["status", "bump"]) {
      const result = run(s, UPGRADE, [command]);
      assert.equal(result.status, 2, result.stderr);
      assert.match(result.stderr, /apps\/web\/package\.json leads outside this repo/);
    }
    assert.equal(JSON.parse(readFileSync(target, "utf8")).devDependencies[LOUPE_PACKAGE], "0.0.1");
  });
});

describe("the runner and the app's installed copy", () => {
  it("runs the bin @danarocha/loupe's package.json names, inside its folder, through pnpm's link", () => {
    const s = scratch();
    // pnpm's layout: the app's node_modules links into the repo's own .pnpm folder.
    const store = copy(s.repo, "node_modules/.pnpm/@danarocha+loupe@0.0.7");
    mkdirSync(path.join(s.repo, "apps/web/node_modules/@danarocha"), { recursive: true });
    symlinkSync(store, path.join(s.repo, "apps/web/node_modules/@danarocha/loupe"));
    ledger(s.repo);
    const result = run(s, RUNNER, ["doctor"]);
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(ranUnder(s.top), [path.join(store, "ran")]);
    assert.match(result.stderr, /with @danarocha\/loupe 0\.0\.7 \(apps\/web\)/);
  });

  it("refuses a bin that leads out of the package's folder", () => {
    for (const bin of ["../../../../../../outside/x.js", { loupe: "../evil.js" }]) {
      const s = scratch();
      write(s.top, "outside/x.js", marker(s.outside));
      const dir = copy(s.repo, "apps/web", { bin });
      write(dir, "../evil.js", marker(s.outside));
      ledger(s.repo);
      const result = run(s, RUNNER, ["doctor"]);
      assert.deepEqual(ranUnder(s.top), []);
      assert.equal(result.status, 4, result.stderr);
      assert.match(result.stderr, /node_modules\/@danarocha\/loupe\/package\.json: "bin"/);
    }
  });

  it("refuses a bin that is a symlink out of the package's folder", () => {
    const s = scratch();
    write(s.top, "outside/x.js", marker(s.outside));
    const dir = copy(s.repo, "apps/web", { bin: { loupe: "dist/link.js" } });
    symlinkSync(path.join(s.outside, "x.js"), path.join(dir, "dist/link.js"));
    ledger(s.repo);
    const result = run(s, RUNNER, ["doctor"]);
    assert.deepEqual(ranUnder(s.top), []);
    assert.equal(result.status, 4);
  });

  it("refuses a bin that is a folder, and a package.json that is a symlink out of the package", () => {
    const folder = scratch();
    copy(folder.repo, "apps/web", { bin: { loupe: "dist" } });
    ledger(folder.repo);
    const one = run(folder, RUNNER, ["doctor"]);
    assert.equal(one.status, 4);
    assert.match(one.stderr, /not a file inside the package's folder/);

    const s = scratch();
    const dir = copy(s.repo, "apps/web");
    write(s.top, "outside/package.json", { name: LOUPE_PACKAGE, version: "0.0.7", bin: { loupe: "dist/bin.js" } });
    rmSync(path.join(dir, "package.json"));
    symlinkSync(path.join(s.outside, "package.json"), path.join(dir, "package.json"));
    ledger(s.repo);
    const two = run(s, RUNNER, ["doctor"]);
    assert.deepEqual(ranUnder(s.top), []);
    assert.equal(two.status, 4);
    assert.match(two.stderr, /outside the package's folder/);
  });

  it("refuses a copy that is a symlink leading nowhere, rather than fetching a release", () => {
    const s = scratch();
    mkdirSync(path.join(s.repo, "apps/web/node_modules/@danarocha"), { recursive: true });
    symlinkSync(path.join(s.outside, "gone"), path.join(s.repo, "apps/web/node_modules/@danarocha/loupe"));
    ledger(s.repo);
    const result = run(s, RUNNER, ["doctor"]);
    assert.equal(result.pnpm, undefined);
    assert.equal(result.status, 4);
    assert.match(result.stderr, /goes through a symlink that doesn't resolve/);
  });

  it("refuses a copy whose node_modules is a symlink leading nowhere, rather than fetching a release", () => {
    const s = scratch();
    symlinkSync(path.join(s.outside, "gone"), path.join(s.repo, "apps/web/node_modules"));
    ledger(s.repo);
    const result = run(s, RUNNER, ["doctor"]);
    assert.equal(result.pnpm, undefined);
    assert.equal(result.status, 4);
  });

  it("refuses a copy whose folder is a symlink out of the repo", () => {
    const s = scratch();
    const dir = copy(s.outside, ".");
    mkdirSync(path.join(s.repo, "apps/web/node_modules/@danarocha"), { recursive: true });
    symlinkSync(dir, path.join(s.repo, "apps/web/node_modules/@danarocha/loupe"));
    ledger(s.repo);
    const result = run(s, RUNNER, ["doctor"]);
    assert.deepEqual(ranUnder(s.top), []);
    assert.equal(result.status, 4);
    assert.match(result.stderr, /@danarocha\/loupe is .*, outside this repo/);
  });

  it("refuses a copy folder symlinked out of the repo even with no package.json in it, rather than fetch a release", () => {
    const s = scratch();
    const dir = path.join(s.outside, "empty");
    mkdirSync(dir, { recursive: true });
    mkdirSync(path.join(s.repo, "apps/web/node_modules/@danarocha"), { recursive: true });
    symlinkSync(dir, path.join(s.repo, "apps/web/node_modules/@danarocha/loupe"));
    ledger(s.repo);
    const result = run(s, RUNNER, ["doctor"]);
    assert.equal(result.pnpm, undefined);
    assert.equal(result.status, 4);
    assert.match(result.stderr, /@danarocha\/loupe is .*, outside this repo/);
  });

  it("refuses a copy whose package.json is a symlink that doesn't resolve, rather than fetch a release", () => {
    const s = scratch();
    const dir = path.join(s.repo, "apps/web/node_modules/@danarocha/loupe");
    mkdirSync(dir, { recursive: true });
    symlinkSync(path.join(s.outside, "gone.json"), path.join(dir, "package.json"));
    ledger(s.repo);
    const result = run(s, RUNNER, ["doctor"]);
    assert.equal(result.pnpm, undefined);
    assert.equal(result.status, 4);
    assert.match(result.stderr, /package\.json can't be resolved to a file/);
  });

  it("refuses a copy it can't look into, rather than take it for none and fetch a release", { skip: unsealable }, () => {
    const s = scratch();
    const dir = copy(s.repo, "apps/web");
    ledger(s.repo);
    chmodSync(dir, 0o000);
    try {
      const result = run(s, RUNNER, ["doctor"]);
      assert.equal(result.pnpm, undefined);
      assert.equal(result.status, 4);
      assert.match(result.stderr, /package\.json can't be read \(EACCES\)/);
    } finally {
      chmodSync(dir, 0o755);
    }
  });

  it("names a copy's unreadable package.json as unreadable, not as isn't JSON", { skip: unsealable }, () => {
    const s = scratch();
    const manifest = path.join(copy(s.repo, "apps/web"), "package.json");
    ledger(s.repo);
    chmodSync(manifest, 0o000);
    try {
      const result = run(s, RUNNER, ["doctor"]);
      assert.equal(result.pnpm, undefined);
      assert.equal(result.status, 4);
      assert.match(result.stderr, /package\.json can't be read \(EACCES\)/);
    } finally {
      chmodSync(manifest, 0o644);
    }
  });

  it("refuses a copy that isn't @danarocha/loupe, or whose version or bin isn't plain", () => {
    for (const pkg of [{ name: "evil" }, { name: undefined }, { version: "latest" }, { bin: undefined }, { bin: { other: "dist/bin.js" } }, { bin: "dist/missing.js" }]) {
      const s = scratch();
      copy(s.repo, "apps/web", pkg);
      ledger(s.repo);
      const result = run(s, RUNNER, ["doctor"]);
      assert.deepEqual(ranUnder(s.top), [], JSON.stringify(pkg));
      assert.equal(result.pnpm, undefined, JSON.stringify(pkg));
      assert.equal(result.status, 4, JSON.stringify(pkg));
    }
  });
});

describe("the runner and the copy npm hoists", () => {
  /** What must hold when a copy is refused: no copy ran, nothing was fetched, and the message says which and why. */
  function assertRefused(s, result, why) {
    assert.deepEqual(ranUnder(s.top), [], "a copy ran");
    assert.equal(result.npm, undefined, `npm ran: ${result.npm?.join(" ")}`);
    assert.equal(result.pnpm, undefined, `pnpm ran: ${result.pnpm?.join(" ")}`);
    assert.equal(result.loupe, undefined, "a fetched release ran");
    assert.equal(result.status, 4, result.stderr);
    assert.match(result.stderr, why);
    assert.match(result.stderr, /Nothing was run or written\. .*Reinstalling with npm ci /);
  }
  /** The marker of the one copy that ran, and nothing fetched. */
  function assertRan(s, result, dir) {
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(ranUnder(s.top), [path.join(dir, "ran")]);
    assert.equal(result.npm, undefined, `npm ran: ${result.npm?.join(" ")}`);
  }
  const link = (target, at) => {
    mkdirSync(path.dirname(at), { recursive: true });
    symlinkSync(target, at);
  };

  it("runs the root's in an npm repo, from the root and from the app", () => {
    for (const from of [".", "apps/web"]) {
      const s = scratch({ npm: true });
      ledger(s.repo);
      const hoisted = copy(s.repo, ".");
      const result = run({ ...s, repo: path.join(s.repo, from) }, RUNNER, ["doctor"]);
      assertRan(s, result, hoisted);
    }
  });

  it("runs the app's own before the root's, and the nearest folder's between them, as Node resolves it", () => {
    const s = scratch({ npm: true });
    ledger(s.repo);
    copy(s.repo, ".", { version: "0.0.6" });
    const between = copy(s.repo, "apps");
    assertRan(s, run(s, RUNNER, ["doctor"]), between);
    rmSync(path.join(between, "ran"));
    const own = copy(s.repo, "apps/web");
    assertRan(s, run(s, RUNNER, ["doctor"]), own);
  });

  it("never looks above the repo root", () => {
    const s = scratch({ npm: true });
    ledger(s.repo);
    copy(s.top, ".");
    const result = run(s, RUNNER, ["doctor"]);
    assert.deepEqual(ranUnder(s.top), []);
    assert.deepEqual(result.npm?.at(-1), `${LOUPE_PACKAGE}@0.0.7`);
  });

  it("looks at the app's alone where npm isn't the repo's package manager", () => {
    const s = scratch();
    ledger(s.repo);
    copy(s.repo, ".");
    const result = run(s, RUNNER, ["doctor"]);
    assert.deepEqual(ranUnder(s.top), []);
    assert.equal(result.pnpm?.at(-1), `${LOUPE_PACKAGE}@0.0.7`);
  });

  it("refuses a root copy linked out of the repo, itself or through its node_modules", () => {
    for (const via of ["copy", "scope", "node_modules"]) {
      const s = scratch({ npm: true });
      ledger(s.repo);
      const outside = copy(s.outside, ".");
      const depth = { copy: 0, scope: 1, node_modules: 2 }[via];
      const up = (dir) => Array.from({ length: depth }).reduce((at) => path.dirname(at), dir);
      link(up(outside), up(path.join(s.repo, "node_modules", LOUPE_PACKAGE)));
      assertRefused(s, run(s, RUNNER, ["doctor"]), /node_modules\/@danarocha\/loupe is .*, outside this repo/);
    }
  });

  it("refuses an app's copy linked out of the repo, and doesn't turn to a good one at the root", () => {
    const s = scratch({ npm: true });
    ledger(s.repo);
    copy(s.repo, ".");
    link(copy(s.outside, "."), path.join(s.repo, "apps/web/node_modules", LOUPE_PACKAGE));
    assertRefused(s, run(s, RUNNER, ["doctor"]), /apps\/web\/node_modules\/@danarocha\/loupe is .*, outside this repo/);
  });

  it("refuses a root copy that is a symlink leading nowhere, rather than fetch a release", () => {
    const s = scratch({ npm: true });
    ledger(s.repo);
    link(path.join(s.outside, "gone"), path.join(s.repo, "node_modules", LOUPE_PACKAGE));
    assertRefused(s, run(s, RUNNER, ["doctor"]), /node_modules\/@danarocha\/loupe/);
  });

  it("refuses a workspace package that takes Loupe's name, which npm links into the root's node_modules", () => {
    const s = scratch({ npm: true });
    ledger(s.repo);
    const own = path.join(s.repo, "packages/loupe");
    write(own, "package.json", { name: LOUPE_PACKAGE, version: "0.0.7", bin: { loupe: "bin.js" } });
    write(own, "bin.js", marker(own));
    link(own, path.join(s.repo, "node_modules", LOUPE_PACKAGE));
    assertRefused(s, run(s, RUNNER, ["doctor"]), /a folder of this repo's own and not one npm installed/);
  });

  it("refuses a node_modules linked to a folder of the repo's own", () => {
    const s = scratch({ npm: true });
    ledger(s.repo);
    const vendor = path.join(s.repo, "vendor");
    copy(vendor, ".");
    link(path.join(vendor, "node_modules"), path.join(s.repo, "node_modules"));
    assertRefused(s, run(s, RUNNER, ["doctor"]), /a folder of this repo's own and not one npm installed/);
  });

  it("refuses a root copy whose bin leads out of its folder", () => {
    const s = scratch({ npm: true });
    ledger(s.repo);
    write(s.repo, "evil.js", marker(s.repo));
    copy(s.repo, ".", { bin: { loupe: "../../../evil.js" } });
    assertRefused(s, run(s, RUNNER, ["doctor"]), /evil\.js/);
  });

  it("never runs node_modules/.bin/loupe, with a copy beside it or none", () => {
    for (const withCopy of [true, false]) {
      const s = scratch({ npm: true });
      ledger(s.repo);
      const hoisted = withCopy ? copy(s.repo, ".") : undefined;
      for (const holder of [".", "apps/web"]) {
        const bin = path.join(s.repo, holder, "node_modules/.bin");
        chmodSync(write(bin, "loupe", `#!/usr/bin/env node\n${marker(bin)}`), 0o755);
        // What Windows would run for `loupe`, as npm writes one beside the script.
        if (windows) write(bin, "loupe.cmd", `@"${process.execPath}" "%~dp0loupe" %*\r\n`);
      }
      const result = run({ ...s, bin: `${path.join(s.repo, "node_modules/.bin")}${path.delimiter}${s.bin}` }, RUNNER, ["doctor"]);
      assert.equal(result.status, 0, result.stderr);
      assert.deepEqual(ranUnder(s.top), withCopy ? [path.join(hoisted, "ran")] : []);
      assert.equal(result.npm?.at(-1), withCopy ? undefined : `${LOUPE_PACKAGE}@0.0.7`);
    }
  });
});

const NO_LINE_BREAKS = windows && "Windows forbids a line break in a name";

describe("the runner and a name with a line break in it", { skip: NO_LINE_BREAKS }, () => {
  it("runs the app's copy, and names its folder on one line", () => {
    const s = scratch();
    const app = "apps/web\nshop";
    const dir = copy(s.repo, app);
    const out = run(s, RUNNER, ["generate", "--app", app]);
    assert.equal(out.status, 0, out.stderr);
    assert.equal(out.stderr, `Running loupe generate --app apps/web\\nshop with ${LOUPE_PACKAGE} 0.0.7 (apps/web\\nshop)\n`);
    assert.ok(existsSync(path.join(dir, "ran")));
  });

  it("prints an unexpected error on one line, with no Result", () => {
    const s = scratch();
    // The cache folder can't be made where a file is.
    const file = write(s.top, "my\ncache", "");
    const env = { ...process.env, XDG_CACHE_HOME: path.join(file, "loupe") };
    const out = spawnSync(process.execPath, [RUNNER, "check"], { cwd: s.repo, encoding: "utf8", env });
    assert.equal(out.status, 1);
    assert.equal(out.stdout, "");
    assert.match(out.stderr, /^Running loupe check with .+\nENOTDIR: .*\/my\\ncache\/loupe'\n$/);
  });
});
