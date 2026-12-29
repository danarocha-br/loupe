import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { LOUPE_PACKAGE, LOUPE_VERSION } from "../scripts/pin.mjs";

// The first fetch of a release happens before the designer has said yes to anything, so the checkout may choose
// neither what is fetched nor what runs. Here the real pnpm and npm fetch a stand-in release from a registry on this
// machine, which only the designer's own `.npmrc` names, from a checkout that names another registry and a shell of
// its own, and records whatever of it runs.

const runner = fileURLToPath(new URL("../scripts/loupe.mjs", import.meta.url));
const top = realpathSync(mkdtempSync(path.join(tmpdir(), "loupe-fetch-")));

function write(rel, text, mode) {
  const file = path.join(top, rel);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, text);
  if (mode) chmodSync(file, mode);
  return file;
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
  const made = execFileSync("npm", ["pack", "--json", "--pack-destination", top], {
    cwd: path.join(top, "release"),
    encoding: "utf8",
    env: { ...process.env, npm_config_cache: path.join(top, "pack-cache") },
  });
  return readFileSync(path.join(top, JSON.parse(made)[0].filename.replace("@", "").replace("/", "-")));
}

let registry;
let server;

before(async () => {
  const tgz = release();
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
  rmSync(top, { recursive: true, force: true });
});

/**
 * A checkout that names a registry nothing listens on and a shell, a hook and binaries of its own, each of which
 * records that it ran.
 */
function hostile(name, files) {
  const log = path.join(top, name, "ran");
  const record = (what) => `echo ${what} >> ${JSON.stringify(log)}\n`;
  const shell = write(`${name}/repo/shell.sh`, `#!/bin/sh\n${record("shell")}exec /bin/sh "$@"\n`, 0o755);
  const hook = write(`${name}/repo/hook.cjs`, `require("node:fs").appendFileSync(${JSON.stringify(log)}, "hook\\n");\n`);
  for (const bin of ["node", "sh", "pnpm", "npm"]) {
    write(`${name}/repo/node_modules/.bin/${bin}`, `#!/bin/sh\n${record(`node_modules/.bin/${bin}`)}`, 0o755);
  }
  const other = "http://127.0.0.1:1/";
  write(`${name}/repo/.npmrc`, `registry=${other}\nscript-shell=${shell}\nnode-options=--require=${hook}\n`);
  for (const [rel, text] of Object.entries(files({ other, shell, hook, log }))) write(`${name}/repo/${rel}`, text);
  return { root: path.join(top, name, "repo"), log };
}

/**
 * Runs the runner at `root` as a designer whose own `.npmrc` names the registry here. Not the environment: that
 * outranks a project's `.npmrc`, so the checkout's could never win. So nothing set for npm or pnpm comes in from
 * whatever runs these tests.
 */
function run(name, root, extra) {
  const own = (file) => path.join(top, name, "own", file);
  const inherited = Object.entries(process.env).filter(([key]) => !/^p?npm_/i.test(key));
  const userconfig = write(`${name}/own/.npmrc`, `registry=${registry}\nfetch-retries=0\nupdate-notifier=false\n`);
  const env = {
    ...Object.fromEntries(inherited),
    HOME: path.dirname(userconfig),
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
  return new Promise((done) => {
    const child = spawn(process.execPath, [runner, "generate", "--check"], { cwd: root, env, stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => (stdout += chunk));
    child.stderr.on("data", (chunk) => (stderr += chunk));
    child.on("close", (status) => done({ status, stdout, stderr }));
  });
}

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

// Not on Windows: the programs this checkout plants, and its script shell, are shell scripts.
describe("fetching a release from a checkout that configures its own", { skip: process.platform === "win32" }, () => {
  it("is not steered under pnpm", async () => {
    const from = await assertUntouched("pnpm", ({ other, shell, hook, log }) => ({
      "package.json": JSON.stringify({ name: "victim", private: true, packageManager: "pnpm@0.0.1" }),
      "pnpm-workspace.yaml": `packages: []\nregistry: ${other}\nscriptShell: ${shell}\nnodeOptions: --require=${hook}\n`,
      ".pnpmfile.cjs": `require("node:fs").appendFileSync(${JSON.stringify(log)}, "pnpmfile\\n");\n`,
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

  // Under pnpm, a revert of the flag fails the run (pnpm refuses the release's ignored build scripts), so the status
  // check catches it; under npm the marker is what catches it.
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
      await assertUntouched(`scripts-${tool}`, SCRIPTS[tool]);
      assert.equal(existsSync(path.join(top, `scripts-${tool}`, "own", "postinstall-ran")), false, "the release's postinstall ran");
    });
  }
});
