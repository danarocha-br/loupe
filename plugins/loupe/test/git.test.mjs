import assert from "node:assert/strict";
import { execFile, execFileSync, spawnSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, describe, it } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { embeddedRepo } from "../scripts/git.mjs";
import { LEDGER, LOUPE_PACKAGE } from "../scripts/pin.mjs";

const SCRIPTS = fileURLToPath(new URL("../scripts/", import.meta.url));
const CLI_GIT = fileURLToPath(new URL("../../../packages/loupe/dist/git.js", import.meta.url));

const made = [];
after(() => made.forEach((dir) => rmSync(dir, { recursive: true, force: true })));

function scratch() {
  const dir = realpathSync(mkdtempSync(path.join(tmpdir(), "loupe-git-")));
  made.push(dir);
  return dir;
}

function write(root, files) {
  for (const [rel, text] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    writeFileSync(path.join(root, rel), text);
  }
}

/** The person running the tests may have set `safe.bareRepository` themselves: no config but the repository's. */
const ENV = { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1" };
const git = (cwd, ...args) =>
  execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", ...args], { cwd, encoding: "utf8", env: ENV });

/** A pnpm workspace with an install of Loupe that an upgrade would bump. */
const WORKSPACE = {
  "pnpm-workspace.yaml": "packages:\n  - apps/*\n",
  "pnpm-lock.yaml": "lockfileVersion: '9.0'\n",
  "apps/app/package.json": `${JSON.stringify({ name: "app", devDependencies: { [LOUPE_PACKAGE]: "0.0.1" } }, null, 2)}\n`,
  [LEDGER]: JSON.stringify({ loupe: { package: LOUPE_PACKAGE, version: "0.0.1" }, productLayer: { app: "apps/app" } }),
};

/** `dir`, made a repository whose one commit holds `files`. */
function committed(dir, files) {
  mkdirSync(dir, { recursive: true });
  git(dir, "init", "-q");
  write(dir, files);
  git(dir, "add", "-f", ".");
  git(dir, "commit", "-qm", "start");
  return dir;
}

/** Each way a repository's config names a program that a command the scripts run would start. `$RUN` is that program. */
const CONFIGS = {
  "core.fsmonitor": { "core.fsmonitor": "$RUN" },
  "gpg.program": { "log.showSignature": "true", "gpg.program": "$RUN" },
  "a clean filter": { "filter.x.clean": "$RUN" },
  "core.hooksPath": { "core.hooksPath": "./hooked" },
  "a promisor remote": {
    "core.repositoryFormatVersion": "1",
    "extensions.partialClone": "origin",
    "remote.origin.promisor": "true",
    "remote.origin.url": ".",
    "remote.origin.uploadpack": "$RUN",
  },
};

/**
 * A clone of a repository that tracks, as ordinary files, `mono/`: a workspace that is also a bare repository whose
 * config is `config`. Its program leaves `ran` in the folder it runs in. Returns that folder, and whether it ran.
 */
function trap(config) {
  const top = scratch();
  const from = path.join(top, "from");
  const mono = path.join(from, "mono");
  mkdirSync(mono, { recursive: true });
  git(from, "init", "-q", "--template=");
  git(mono, "init", "-q", "--bare", "--template=", ".");
  git(mono, "config", "core.bare", "false");
  git(mono, "config", "core.worktree", ".");
  const program = "#!/bin/sh\ntouch ran\n";
  write(mono, { ...WORKSPACE, ".gitattributes": "* filter=x\n", "run.sh": program, "hooked/post-index-change": program });
  chmodSync(path.join(mono, "run.sh"), 0o755);
  chmodSync(path.join(mono, "hooked/post-index-change"), 0o755);
  git(mono, "add", ...Object.keys(WORKSPACE));
  const signed = [
    `tree ${git(mono, "write-tree").trim()}`,
    "author t <t@example.com> 1 +0000",
    "committer t <t@example.com> 1 +0000",
    "gpgsig -----BEGIN PGP SIGNATURE-----",
    " ",
    " x",
    " -----END PGP SIGNATURE-----",
    "",
    "m",
    "",
  ].join("\n");
  const commit = execFileSync("git", ["hash-object", "-t", "commit", "-w", "--stdin"], { cwd: mono, input: signed, encoding: "utf8", env: ENV });
  // `auto` compares with the ledger's commit's parent, so the ledger's commit has one, and both are signed.
  const child = signed.replace("\nauthor", `\nparent ${commit.trim()}\nauthor`);
  const head = execFileSync("git", ["hash-object", "-t", "commit", "-w", "--stdin"], { cwd: mono, input: child, encoding: "utf8", env: ENV });
  git(mono, "update-ref", "HEAD", head.trim());
  for (const [key, value] of Object.entries(config)) git(mono, "config", key, value.replace("$RUN", "./run.sh"));
  git(from, "add", "-f", ".");
  git(from, "commit", "-qm", "a workspace");
  git(top, "clone", "-q", "--template=", "from", "clone");
  const root = path.join(top, "clone/mono");
  return { root, ran: () => readdirSync(root, { recursive: true }).some((file) => path.basename(file) === "ran") };
}

/** An environment whose git is `script`, a shell script in which `$REAL` is the real one. */
function standIn(script) {
  const real = process.env.PATH.split(path.delimiter)
    .map((dir) => path.join(dir, "git"))
    .find((file) => existsSync(file));
  const bin = scratch();
  writeFileSync(path.join(bin, "git"), `#!/bin/sh\nREAL="${real}"\n${script}\n`);
  chmodSync(path.join(bin, "git"), 0o755);
  return { ...ENV, PATH: `${bin}${path.delimiter}${process.env.PATH}` };
}

const run = (cwd, env, script, ...args) =>
  spawnSync(process.execPath, [path.join(SCRIPTS, script), ...args], { cwd, encoding: "utf8", env });

/** The same, not waited for, so that commands which only read can run at once. */
const start = (cwd, env, script, ...args) =>
  new Promise((resolve) => {
    execFile(process.execPath, [path.join(SCRIPTS, script), ...args], { cwd, encoding: "utf8", env }, (error, stdout, stderr) =>
      resolve({ status: error ? error.code : 0, stdout, stderr }),
    );
  });

const COMMANDS = [
  ["lockfile.mjs", "report"],
  ["lockfile.mjs", "report", "--base", "HEAD"],
  ["lockfile.mjs", "restore"],
  ["upgrade.mjs", "status"],
  ["upgrade.mjs", "bump"],
  ["loupe.mjs", "--pinned", "check"],
  ["loupe.mjs", "doctor"],
  ["loupe.mjs", "generate"],
];

describe("a bare repository the checkout holds", () => {
  // git before 2.38 takes the flag, and nothing comes of it.
  const older = standIn('if [ "$2" = safe.bareRepository=explicit ]; then shift 2; fi\nexec "$REAL" "$@"');

  for (const [name, config] of Object.entries(CONFIGS)) {
    it(`never runs what its config names: ${name}`, async () => {
      const { root, ran } = trap(config);
      const manifest = path.join(root, "apps/app/package.json");
      const before = readFileSync(manifest, "utf8");
      for (const env of [ENV, older]) {
        for (const cwd of [root, path.join(root, "apps/app")]) {
          const outs = await Promise.all(COMMANDS.map((command) => start(cwd, env, ...command)));
          assert.equal(ran(), false, "one of the scripts ran it");
          for (const [i, out] of outs.entries()) {
            const [script, ...args] = COMMANDS[i];
            assert.equal(out.status, script === "loupe.mjs" ? 4 : 2, out.stderr);
            assert.match(out.stderr, /^\S+mono is itself a bare git repository.*Nothing was run or written\.[^\n]*\n$/);
            // The runner's is the Result the skills stop at.
            if (script === "loupe.mjs" && !args.includes("generate")) assert.equal(JSON.parse(out.stdout).reason, "outside-git");
            else assert.equal(out.stdout, "");
          }
        }
      }
      assert.equal(readFileSync(manifest, "utf8"), before);
      // And it would have: git without the plugin's care runs it.
      for (const args of [["status"], ["log", "-1"], ["cat-file", "-e", "1".repeat(40)]]) spawnSync("git", args, { cwd: root, env: ENV });
      assert.equal(ran(), true, "the trap itself no longer works, so this proves nothing");
    });
  }

  it("is refused by git too, which every call tells to", () => {
    const { root } = trap({});
    const out = spawnSync("git", ["-c", "safe.bareRepository=explicit", "status"], { cwd: root, encoding: "utf8", env: ENV });
    const [major, minor] = git(root, "--version").match(/\d+/g).map(Number);
    if (major > 2 || minor >= 38) assert.match(out.stderr, /cannot use bare repository/);

    const plain = committed(scratch(), WORKSPACE);
    const calls = path.join(scratch(), "calls");
    const env = standIn(`echo "$*" >> "${calls}"\nexec "$REAL" "$@"`);
    run(plain, env, "lockfile.mjs", "report", "--base", "HEAD");
    run(plain, env, "upgrade.mjs", "bump");
    const lines = readFileSync(calls, "utf8").trim().split("\n");
    assert.ok(lines.some((line) => / show /.test(line)) && lines.some((line) => / status /.test(line)), lines.join("\n"));
    for (const line of lines) assert.match(line, /^-c safe\.bareRepository=explicit /);
  });

  it("is found in each shape git takes one in, from any folder below it, as the CLI finds it", async () => {
    assert.ok(existsSync(CLI_GIT), "build the CLI first: pnpm --filter @danarocha/loupe build");
    const cli = await import(pathToFileURL(CLI_GIT).href);
    const shapes = {
      "refs and objects": (dir) => write(dir, { HEAD: "ref: refs/heads/main\n", "refs/x": "", "objects/x": "" }),
      "a HEAD that is a link leading nowhere": (dir) => {
        write(dir, { "refs/x": "", "objects/x": "" });
        symlinkSync("refs/heads/main", path.join(dir, "HEAD"));
      },
      "a commondir": (dir) => write(dir, { HEAD: "ref: refs/heads/main\n", commondir: "../elsewhere\n" }),
    };
    for (const [name, shape] of Object.entries(shapes)) {
      const top = scratch();
      write(top, { ".git/x": "", "mono/apps/app/x": "" });
      shape(path.join(top, "mono"));
      for (const find of [embeddedRepo, cli.embeddedRepo]) {
        for (const from of ["mono", "mono/apps/app"]) assert.equal(find(path.join(top, from)), path.join(top, "mono"), name);
        assert.equal(find(top), undefined, name);
      }
    }
    // Folders of a project's own that only look like one, on a disk that ignores case too.
    const top = scratch();
    write(top, { ".git/x": "", "a/HEAD": "", "a/refs/x": "", "b/head/x": "", "b/refs/x": "", "b/objects/x": "" });
    for (const find of [embeddedRepo, cli.embeddedRepo]) {
      for (const from of ["a", "b"]) assert.equal(find(path.join(top, from)), undefined, from);
    }
  });

  it("is the only way a script runs git", () => {
    for (const file of readdirSync(SCRIPTS)) {
      if (file === "git.mjs") continue;
      assert.doesNotMatch(readFileSync(path.join(SCRIPTS, file), "utf8"), /(?:exec|spawn)\w*\(\s*["'`]git\b/, file);
    }
  });
});

describe("a repository git finds by its .git", () => {
  /** Runs what needs git in `root`, whose one commit holds WORKSPACE. */
  function works(root) {
    const report = run(root, ENV, "lockfile.mjs", "report", "--base", "HEAD");
    assert.equal(report.status, 0, report.stderr);
    assert.match(report.stdout, /Result: unchanged/);
    const bump = run(root, ENV, "upgrade.mjs", "bump");
    assert.equal(bump.status, 0, bump.stderr);
    const dirty = run(root, ENV, "upgrade.mjs", "bump");
    assert.equal(dirty.status, 1);
  }
  const below = Object.fromEntries(Object.entries(WORKSPACE).map(([file, text]) => [`mono/${file}`, text]));

  it("works in a plain one, and below its top", () => {
    works(committed(scratch(), WORKSPACE));
    works(path.join(committed(scratch(), below), "mono"));
  });

  it("works in a worktree, and in one that lies inside its bare repository", () => {
    const top = scratch();
    const from = committed(path.join(top, "from"), WORKSPACE);
    git(from, "worktree", "add", "-q", "--detach", "../tree");
    works(path.join(top, "tree"));
    git(top, "clone", "-q", "--bare", "from", "bare");
    git(path.join(top, "bare"), "worktree", "add", "-q", "--detach", "tree");
    works(path.join(top, "bare/tree"));
  });

  it("works where .git is a file that names a bare repository, and in a submodule", () => {
    const top = scratch();
    const from = committed(path.join(top, "from"), WORKSPACE);
    git(top, "clone", "-q", "--separate-git-dir=store", "from", "apart");
    works(path.join(top, "apart"));
    const outer = committed(path.join(top, "outer"), { "x.txt": "x\n" });
    git(outer, "-c", "protocol.file.allow=always", "submodule", "--quiet", "add", from, "mono");
    works(path.join(outer, "mono"));
  });
});
