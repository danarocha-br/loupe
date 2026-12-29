import assert from "node:assert/strict";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { posix, removeScratch } from "../../../packages/loupe/test/any-system.mjs";
import { standIn } from "../../../packages/loupe/test/stand-in.mjs";
import { LOUPE_PACKAGE, LOUPE_VERSION } from "../scripts/pin.mjs";
import { launch } from "../scripts/program.mjs";

// The first fetch of a release happens before the designer has said yes to anything, so the checkout may choose
// neither what is fetched nor what runs. Here the real pnpm and npm fetch a stand-in release from a registry on this
// machine, which only the designer's own `.npmrc` names, from a checkout that names another registry and a shell of
// its own, and records whatever of it runs.

const runner = fileURLToPath(new URL("../scripts/loupe.mjs", import.meta.url));
// By its long name on Windows, so that a path the release names and one made here are written alike.
const top = realpathSync.native(mkdtempSync(path.join(tmpdir(), "loupe-fetch-")));

function write(rel, text) {
  const file = path.join(top, rel);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, text);
  return file;
}

/** Runs `tool` in `cwd`, by `launch`: npm and pnpm are batch files on Windows, which Node starts only through cmd.exe. */
function runTool(tool, args, cwd, env = process.env) {
  const run = launch(tool, args, cwd, { env });
  return spawnSync(run.file, run.args, { ...run.options, encoding: "utf8" });
}

/** The release: a loupe that prints where it ran, with what, and from which folder. Its postinstall records that it ran. */
function release() {
  write(
    "release/package.json",
    JSON.stringify({
      name: LOUPE_PACKAGE,
      version: LOUPE_VERSION,
      bin: { loupe: "bin.js" },
      scripts: { postinstall: "node postinstall.js" },
    }),
  );
  write("release/bin.js", `#!/usr/bin/env node\nconsole.log(JSON.stringify({ cwd: process.cwd(), args: process.argv.slice(2), from: __dirname }));\n`);
  write(
    "release/postinstall.js",
    `require("node:fs").writeFileSync(require("node:path").join(require("node:os").homedir(), "postinstall-ran"), "ran\\n");\n`,
  );
  // Packed one folder up, named from here: cmd.exe is given no argument with a `\` in it.
  const env = { ...process.env, npm_config_cache: path.join(top, "pack-cache") };
  const made = runTool("npm", ["pack", "--json", "--pack-destination", ".."], path.join(top, "release"), env);
  assert.equal(made.status, 0, made.stderr);
  return path.join(top, JSON.parse(made.stdout)[0].filename.replace("@", "").replace("/", "-"));
}

let registry;
let server;
let tarball;

before(async () => {
  tarball = release();
  const tgz = readFileSync(tarball);
  server = createServer((request, response) => {
    if (decodeURIComponent(request.url) === `/${LOUPE_PACKAGE}`) {
      const dist = { tarball: `${registry}release.tgz`, integrity: `sha512-${createHash("sha512").update(tgz).digest("base64")}` };
      const version = {
        name: LOUPE_PACKAGE,
        version: LOUPE_VERSION,
        bin: { loupe: "bin.js" },
        scripts: { postinstall: "node postinstall.js" },
        dist,
      };
      response.setHeader("content-type", "application/json");
      response.end(JSON.stringify({ name: LOUPE_PACKAGE, "dist-tags": { latest: LOUPE_VERSION }, versions: { [LOUPE_VERSION]: version } }));
    } else if (request.url === "/release.tgz") response.end(tgz);
    else response.writeHead(404).end("{}");
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  registry = `http://127.0.0.1:${server.address().port}/`;
});

after(() => {
  server?.close();
  removeScratch(top);
});

/** A script that adds `what` to the file `log`. */
const recording = (log, what) => `require("node:fs").appendFileSync(${JSON.stringify(log)}, ${JSON.stringify(`${what}\n`)});\n`;

/** The programs of its own the checkout holds in `node_modules/.bin`. */
const BINS = ["node", "sh", "pnpm", "npm"];

/**
 * A checkout that names a registry nothing listens on and a shell, a hook and binaries of its own, each of which
 * records that it ran.
 */
function hostile(name, files) {
  const log = path.join(top, name, "ran");
  const root = path.join(top, name, "repo");
  // A real program, as a script shell must be on Windows. It hands the script it is given on to the system's shell.
  const passOn = `const run = require("node:child_process").spawnSync(process.argv.at(-1), { shell: true, stdio: "inherit" });\n`;
  const shell = posix(standIn(root, "shell", `${recording(log, "shell")}${passOn}process.exit(run.status ?? 1);\n`, { exe: true }));
  const hook = posix(write(`${name}/repo/hook.cjs`, recording(log, "hook")));
  for (const bin of BINS) {
    // `sh` too: Windows looks for no batch file where a program is started by that bare name.
    standIn(path.join(root, "node_modules/.bin"), bin, recording(log, `node_modules/.bin/${bin}`), { exe: bin === "sh" });
  }
  const other = "http://127.0.0.1:1/";
  write(`${name}/repo/.npmrc`, `registry=${other}\nscript-shell=${shell}\nnode-options=--require=${hook}\n`);
  for (const [rel, text] of Object.entries(files({ other, shell, hook, log }))) write(`${name}/repo/${rel}`, text);
  return { root, log };
}

/** What the checkout says to pnpm beyond its `.npmrc`. */
const pnpmFiles = ({ other, shell, hook, log }) => ({
  "pnpm-workspace.yaml": `packages: []\nregistry: ${other}\nscriptShell: ${shell}\nnodeOptions: --require=${hook}\n`,
  ".pnpmfile.cjs": recording(log, "pnpmfile"),
});

/**
 * The environment of a designer whose own `.npmrc` names the registry here, in folders of `name`'s own. No variable
 * names it: one outranks a project's `.npmrc`, so the checkout's could never win. So nothing set for npm or pnpm comes
 * in from whatever runs these tests.
 */
function designer(name, extra) {
  const own = (file) => path.join(top, name, "own", file);
  const inherited = Object.entries(process.env).filter(([key]) => !/^p?npm_/i.test(key));
  const userconfig = write(`${name}/own/.npmrc`, `registry=${registry}\nfetch-retries=0\nupdate-notifier=false\n`);
  const home = path.dirname(userconfig);
  return {
    ...Object.fromEntries(inherited),
    HOME: home,
    // Where Windows takes the home folder from.
    USERPROFILE: home,
    npm_config_userconfig: userconfig,
    XDG_CACHE_HOME: own("cache"),
    XDG_CONFIG_HOME: own("config"),
    XDG_DATA_HOME: own("data"),
    XDG_STATE_HOME: own("state"),
    npm_config_cache: own("npm-cache"),
    pnpm_config_cache_dir: own("pnpm-cache"),
    pnpm_config_store_dir: own("store"),
    // pnpm 10, the repo's own, reads `npm_config_*`; pnpm 11 reads `pnpm_config_*`.
    npm_config_cache_dir: own("pnpm-cache"),
    npm_config_store_dir: own("store"),
    ...extra,
  };
}

/** Runs the runner at `root` as that designer. */
function run(name, root, extra) {
  const env = designer(name, extra);
  return new Promise((done) => {
    const child = spawn(process.execPath, [runner, "generate", "--check"], { cwd: root, env, stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => (stdout += chunk));
    child.stderr.on("data", (chunk) => (stderr += chunk));
    child.on("close", (status) => done({ status, stdout, stderr }));
  });
}

/** pnpm runs no dependency's build script by default: without this, its test would pass with the flag taken out. */
const BUILDS = { npm_config_dangerously_allow_all_builds: "true", pnpm_config_dangerously_allow_all_builds: "true" };

/** Runs a release from the hostile checkout, checks none of it ran, and returns where the release ran from. */
async function assertUntouched(name, files, env = {}) {
  const { root, log } = hostile(name, files);
  const { status, stdout, stderr } = await run(name, root, env);
  assert.equal(existsSync(log) ? readFileSync(log, "utf8") : "", "", "the checkout's own code ran");
  assert.equal(status, 0, stderr);
  // Before anything the tool says, so that a change it reports to the fetch's folder doesn't read as one to the repo.
  // Right after the runner's own line, so nothing the tool says comes before it.
  const lines = stderr.split("\n");
  const note = lines[lines.findIndex((line) => line.startsWith("Running loupe ")) + 1];
  assert.match(note, /^Fetching .+ into a temporary folder\. What p?npm reports .+ none of it changes your repo\.$/, stderr);
  const { cwd, args, from } = JSON.parse(stdout.trim().split("\n").at(-1));
  assert.deepEqual([cwd, ...args], [root, "generate", "--check"]);
  return path.relative(path.join(top, name, "own"), from).split(path.sep);
}

describe("fetching a release from a checkout that configures its own", () => {
  it("is not steered under pnpm", async () => {
    const from = await assertUntouched("pnpm", (checkout) => ({
      "package.json": JSON.stringify({ name: "victim", private: true, packageManager: "pnpm@0.0.1" }),
      ...pnpmFiles(checkout),
    }));
    // The designer's cache, not the temporary folder, which may be another filesystem.
    assert.equal(from[0], "cache");
    assert.match(from[1], /^loupe-release-/);
  });

  it("is not steered by a workspace above the release's folder, and runs one the global virtual store holds", async () => {
    write("above/own/pnpm-workspace.yaml", "packages: []\nregistry: http://127.0.0.1:1/\n");
    const from = await assertUntouched(
      "above",
      () => ({ "package.json": JSON.stringify({ name: "victim", private: true }), "pnpm-workspace.yaml": "packages: []\n" }),
      // pnpm keeps the global virtual store off where it detects CI.
      { npm_config_enable_global_virtual_store: "true", pnpm_config_enable_global_virtual_store: "true", CI: "false" },
    );
    assert.equal(from[0], "store");
  });

  it("is not steered under npm, and takes a relative XDG_CACHE_HOME for unset, not for a folder in the repo", async () => {
    const files = () => ({
      "package.json": JSON.stringify({ name: "victim", private: true, workspaces: [] }),
      "package-lock.json": "{}",
    });
    assert.equal((await assertUntouched("npm", files, { XDG_CACHE_HOME: "cache" }))[0], ".cache");
  });

  const SCRIPTS = {
    pnpm: () => ({
      "package.json": JSON.stringify({ name: "victim", private: true, packageManager: "pnpm@0.0.1" }),
      "pnpm-workspace.yaml": "packages: []\n",
    }),
    npm: () => ({
      "package.json": JSON.stringify({ name: "victim", private: true, workspaces: [] }),
      "package-lock.json": "{}",
    }),
  };
  for (const tool of ["pnpm", "npm"]) {
    it(`runs no install script of the release under ${tool}`, async () => {
      await assertUntouched(`scripts-${tool}`, SCRIPTS[tool], tool === "pnpm" ? BUILDS : {});
      assert.equal(existsSync(path.join(top, `scripts-${tool}`, "own", "postinstall-ran")), false, "the release's postinstall ran");
    });
  }
});

// A trap that couldn't start on this system would read as one nothing set off, so each is set off here: the checkout's
// by the tool run in it, which is what the runner keeps from happening, and the release's by installing it.
describe("what that checkout plants", () => {
  for (const tool of ["pnpm", "npm"]) {
    it(`runs where ${tool} is run in the checkout`, () => {
      const name = `sprung-${tool}`;
      const scripts = { probe: "node -e 0 && pnpm && npm && sh" };
      const { root, log } = hostile(name, (checkout) => ({
        "package.json": JSON.stringify({ name: "victim", private: true, scripts }),
        ...(tool === "pnpm" ? pnpmFiles(checkout) : {}),
      }));
      const env = designer(name);
      const outputs = [runTool(tool, ["run", "probe"], root, env)];
      if (tool === "pnpm") outputs.push(runTool(tool, ["install", "--no-frozen-lockfile"], root, env));
      const ran = existsSync(log) ? readFileSync(log, "utf8").split("\n") : [];
      const traps = ["shell", "hook", ...BINS.map((bin) => `node_modules/.bin/${bin}`), ...(tool === "pnpm" ? ["pnpmfile"] : [])];
      assert.deepEqual(traps.filter((trap) => !ran.includes(trap)), [], outputs.map((out) => `${out.stdout}${out.stderr}`).join("\n"));
    });
  }

  for (const [tool, args, extra] of [
    ["npm", ["install", "--no-audit", "--no-fund"], {}],
    ["pnpm", ["add", "--ignore-workspace"], BUILDS],
  ]) {
    it(`includes a release whose install script records that it ran under ${tool}`, () => {
      const name = `sprung-release-${tool}`;
      const dir = path.dirname(write(`${name}/repo/package.json`, "{}\n"));
      const env = designer(name, extra);
      const out = runTool(tool, [...args, posix(path.relative(dir, tarball))], dir, env);
      assert.equal(out.status, 0, `${out.stdout}${out.stderr}`);
      assert.equal(existsSync(path.join(env.HOME, "postinstall-ran")), true, `${out.stdout}${out.stderr}`);
    });
  }
});
