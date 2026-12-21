// The plugin's one reader of what a repo says about its Loupe install: the repo root, the ledger
// (`packages/loupe/loupe.ledger.json`) and the app's installed copy of `@danarocha/loupe`. Every script that needs
// one of them takes it from here.
//
// A cloned repo decides what those files hold, and the runner turns them into a command: the ledger's version into
// `pnpm dlx @danarocha/loupe@<version>`, the ledger's app into the bin Node runs. So this returns only fields it has
// checked, and refuses the rest by throwing a `Refusal`, whose message names the file and the field and says what to
// do. A refused field stops the command: nothing falls back to running something else.
//
// The ledger's JSON shape is the CLI's contract with this plugin (ADR 0001). This reads it and changes nothing.

import { existsSync, lstatSync, readFileSync, realpathSync, statSync } from "node:fs";
import path from "node:path";
import { LEDGER, LOUPE_PACKAGE } from "./pin.mjs";

/** A semver prerelease identifier: a number without leading zeros, or alphanumerics and hyphens with a non-digit. */
const PRERELEASE_ID = "(?:0|[1-9]\\d*|\\d*[A-Za-z-][0-9A-Za-z-]*)";

/**
 * An exact release, as `loupe init` records it and npm publishes it: MAJOR.MINOR.PATCH without leading zeros,
 * optionally a prerelease (`0.1.0-beta.1`). No `v`, no build metadata, no range, tag, URL, path, alias or space.
 */
export const EXACT_VERSION = new RegExp(
  `^(?:0|[1-9]\\d*)\\.(?:0|[1-9]\\d*)\\.(?:0|[1-9]\\d*)(?:-${PRERELEASE_ID}(?:\\.${PRERELEASE_ID})*)?$`,
);

/** What the plugin read and won't act on. Its message is the sentence to print. */
export class Refusal extends Error {}

const NOTHING_DONE = "Nothing was run or written.";
const RESTORE_LEDGER = `Restore the ledger to what loupe init wrote: \`git log -p -- ${LEDGER}\` shows who changed it.`;
const CHECK_COPY =
  "Check where that copy came from. Reinstalling with pnpm install puts back the one pnpm resolves, but runs this " +
  "repo's install scripts, so do it only in a repo you trust.";

/** The nearest directory, from `start` up, that holds pnpm-workspace.yaml: the repo root. */
export function findRoot(start) {
  let dir = path.resolve(start);
  for (;;) {
    if (existsSync(path.join(dir, "pnpm-workspace.yaml"))) return dir;
    const up = path.dirname(dir);
    if (up === dir) return undefined;
    dir = up;
  }
}

/** Whether `file` is there as a name, a symlink that leads nowhere included. */
function present(file) {
  try {
    lstatSync(file);
    return true;
  } catch {
    return false;
  }
}

/**
 * The real path of `file`, or of its nearest ancestor that is there joined with the rest. Throws when that ancestor
 * is a symlink that leads nowhere, since then it can't say where the path goes.
 */
export function realish(file) {
  let dir = file;
  const rest = [];
  while (!present(dir)) {
    const up = path.dirname(dir);
    if (up === dir) return file;
    rest.unshift(path.basename(dir));
    dir = up;
  }
  return path.join(realpathSync(dir), ...rest);
}

/** Whether `child` is `parent` or below it. Both absolute. */
export function isInside(parent, child) {
  const rel = path.relative(parent, child);
  return rel === "" || (rel !== ".." && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel));
}

/** `file` relative to `root`, with forward slashes, for messages. */
const relative = (root, file) => path.relative(root, file).split(path.sep).join("/");

/** A value as a message quotes it. */
const quoted = (value) => JSON.stringify(value) ?? "missing";

/** Whether `abs` stays in `root` once resolved, symlinks included. */
function staysIn(root, abs) {
  if (!isInside(root, abs)) return false;
  try {
    return isInside(realpathSync(root), realish(abs));
  } catch {
    return false;
  }
}

/**
 * The app folder `app`, checked: a relative path that stays inside the repo once resolved, symlinks included.
 * `named` says where it came from, for the message: the ledger's field, or `--app`. Returns it as given.
 */
function checkedApp(root, app, named, fix) {
  if (typeof app !== "string" || app === "" || app.includes("\0")) {
    throw new Refusal(`${named} ${quoted(app)}, not an app folder. ${NOTHING_DONE} ${fix}`);
  }
  if (path.isAbsolute(app) || path.win32.isAbsolute(app)) {
    throw new Refusal(
      `${named} ${quoted(app)}, an absolute path; Loupe records the app's folder relative to the repo root. ` +
        `${NOTHING_DONE} ${fix}`,
    );
  }
  if (!staysIn(root, path.resolve(root, app))) {
    throw new Refusal(
      `${named} ${quoted(app)}, which leads outside this repo (${root}), so the plugin won't run anything from it. ` +
        `${NOTHING_DONE} ${fix}`,
    );
  }
  return app;
}

/** The `--app` argument, checked as the ledger's app is. */
export function checkAppArgument(root, app) {
  return checkedApp(root, app, "--app is", "Pass the app's folder relative to the repo root, such as apps/web.");
}

/**
 * The ledger's checked fields: `version` (an exact release) and `app` (a folder inside the repo). Each is undefined
 * when the ledger has no `loupe` or no `productLayer` (none yet, as before `loupe init` finishes, or no ledger).
 * Throws a `Refusal` when the ledger can't be read, or when one of those it has isn't what Loupe writes: a `loupe`
 * without an exact `version`, a `productLayer` without an `app` inside the repo.
 */
export function readLedger(root) {
  let text;
  try {
    text = readFileSync(path.join(root, LEDGER), "utf8");
  } catch (error) {
    if (error?.code === "ENOENT") return {};
    throw new Refusal(`${LEDGER} can't be read (${error?.code ?? error}). ${NOTHING_DONE} Check that it is a file you can read.`);
  }
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Refusal(`${LEDGER} isn't JSON, so the plugin can't tell which Loupe wrote it. ${NOTHING_DONE} ${RESTORE_LEDGER}`);
  }
  if (json === null || typeof json !== "object" || Array.isArray(json)) {
    throw new Refusal(
      `${LEDGER} isn't a JSON object, so the plugin can't tell which Loupe wrote it. ${NOTHING_DONE} ${RESTORE_LEDGER}`,
    );
  }
  let version;
  if (json.loupe !== undefined) {
    version = json.loupe?.version;
    if (typeof version !== "string" || !EXACT_VERSION.test(version)) {
      throw new Refusal(
        `${LEDGER}: loupe.version is ${quoted(version)}, not an exact Loupe release such as 0.0.7, so the plugin ` +
          `won't install or run it. ${NOTHING_DONE} ${RESTORE_LEDGER}`,
      );
    }
  }
  let app;
  if (json.productLayer !== undefined) {
    app = checkedApp(root, json.productLayer?.app, `${LEDGER}: productLayer.app is`, RESTORE_LEDGER);
  }
  return { version, app };
}

/**
 * The app's installed copy of Loupe, checked: `<root>/<app>/node_modules/@danarocha/loupe` whose real folder is inside
 * the repo, whose package.json (inside that folder) names `@danarocha/loupe` at an exact version, and whose `loupe`
 * bin is a file inside that folder, real paths included. `{ version, bin }`, bin absolute and real; undefined when
 * there is no copy. `app` must have been checked.
 */
export function installedCopy(root, app) {
  const dir = path.join(root, app, "node_modules", ...LOUPE_PACKAGE.split("/"));
  if (!present(path.join(dir, "package.json"))) return undefined;
  const at = relative(root, path.join(dir, "package.json"));
  const refuse = (what) => new Refusal(`${what} ${NOTHING_DONE} ${CHECK_COPY}`);
  let realDir;
  let realManifest;
  try {
    realDir = realpathSync(dir);
    realManifest = realpathSync(path.join(dir, "package.json"));
  } catch {
    throw refuse(`${at} leads nowhere.`);
  }
  if (!isInside(realpathSync(root), realDir)) {
    throw refuse(`${relative(root, dir)} is ${realDir}, outside this repo, so the plugin won't run it.`);
  }
  if (!isInside(realDir, realManifest)) throw refuse(`${at} is ${realManifest}, outside the package's folder.`);
  let pkg;
  try {
    pkg = JSON.parse(readFileSync(realManifest, "utf8"));
  } catch {
    throw refuse(`${at} isn't JSON.`);
  }
  if (pkg?.name !== LOUPE_PACKAGE) {
    throw refuse(`${at}: "name" is ${quoted(pkg?.name)}, not ${LOUPE_PACKAGE}, so the plugin won't run it.`);
  }
  if (typeof pkg.version !== "string" || !EXACT_VERSION.test(pkg.version)) {
    throw refuse(`${at}: "version" is ${quoted(pkg.version)}, not an exact release.`);
  }
  const bin = typeof pkg.bin === "string" ? pkg.bin : pkg.bin?.loupe;
  if (typeof bin !== "string" || bin === "") throw refuse(`${at}: "bin" names no loupe command.`);
  let realBin;
  try {
    realBin = realpathSync(path.resolve(realDir, bin));
  } catch {
    throw refuse(`${at}: "bin" names ${quoted(bin)}, which isn't there.`);
  }
  if (!isInside(realDir, realBin) || !statSync(realBin).isFile()) {
    throw refuse(`${at}: "bin" is ${quoted(bin)}, not a file inside the package's folder, so the plugin won't run it.`);
  }
  return { version: pkg.version, bin: realBin };
}
