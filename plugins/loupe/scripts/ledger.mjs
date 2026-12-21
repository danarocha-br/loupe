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

import { existsSync, readFileSync, realpathSync } from "node:fs";
import path from "node:path";
import { LEDGER, LOUPE_PACKAGE } from "./pin.mjs";

/**
 * An exact release, as `loupe init` records it and npm publishes it: MAJOR.MINOR.PATCH without leading zeros,
 * optionally a prerelease (`0.1.0-beta.1`). No `v`, no build metadata, no range, tag, URL, path, alias or space.
 */
export const EXACT_VERSION = /^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)(?:-[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/;

/** What the plugin read and won't act on. Its message is the sentence to print. */
export class Refusal extends Error {}

const AFTER = "Nothing was run.";
const RESTORE = `Restore the ledger to what loupe init wrote: \`git log -p -- ${LEDGER}\` shows who changed it.`;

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

/** The real path of `file`, or of its nearest existing ancestor joined with the rest. */
export function realish(file) {
  let dir = file;
  const rest = [];
  while (!existsSync(dir)) {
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
const shown = (root, file) => path.relative(root, file).split(path.sep).join("/");

/**
 * The app folder `app`, from the ledger or from `--app` (`source` says which, for the message), checked: a relative
 * path that stays inside the repo once resolved, symlinks included. Returns it as given.
 */
export function checkApp(root, app, source) {
  const said =
    source === "--app"
      ? `--app ${JSON.stringify(app)}`
      : `${LEDGER}: productLayer.app is ${JSON.stringify(app)}`;
  const fix =
    source === "--app" ? "Pass the app's folder relative to the repo root, such as apps/web." : RESTORE;
  if (typeof app !== "string" || app === "" || app.includes("\0")) {
    throw new Refusal(`${said}, not an app folder. ${AFTER} ${fix}`);
  }
  if (path.isAbsolute(app) || path.win32.isAbsolute(app)) {
    throw new Refusal(`${said}, an absolute path; Loupe records the app's folder relative to the repo root. ${AFTER} ${fix}`);
  }
  const abs = path.resolve(root, app);
  if (!isInside(root, abs) || !isInside(realpathSync(root), realish(abs))) {
    throw new Refusal(`${said}, which leads outside this repo (${root}), so the plugin won't run anything from it. ${AFTER} ${fix}`);
  }
  return app;
}

/**
 * The ledger's checked fields: `version` (an exact release) and `app` (a folder inside the repo). Each is undefined
 * when the ledger doesn't have it, as before `loupe init` finishes; `found` says whether there is a ledger at all.
 * Throws a `Refusal` when the ledger can't be read, or when a field it has isn't what Loupe writes.
 */
export function readLedger(root) {
  const file = path.join(root, LEDGER);
  let text;
  try {
    text = readFileSync(file, "utf8");
  } catch (error) {
    if (error?.code === "ENOENT") return { found: false };
    throw new Refusal(`${LEDGER} can't be read (${error?.code ?? error}). ${AFTER}`);
  }
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Refusal(`${LEDGER} isn't JSON, so the plugin can't tell which Loupe wrote it. ${AFTER} ${RESTORE}`);
  }
  if (json === null || typeof json !== "object" || Array.isArray(json)) {
    throw new Refusal(`${LEDGER} isn't a JSON object, so the plugin can't tell which Loupe wrote it. ${AFTER} ${RESTORE}`);
  }
  let version;
  if (json.loupe !== undefined) {
    version = json.loupe?.version;
    if (typeof version !== "string" || !EXACT_VERSION.test(version)) {
      throw new Refusal(
        `${LEDGER}: loupe.version is ${JSON.stringify(version) ?? "missing"}, not an exact Loupe release such as 0.0.7, ` +
          `so the plugin won't hand it to pnpm dlx. ${AFTER} ${RESTORE}`,
      );
    }
  }
  let app;
  if (json.productLayer !== undefined) app = checkApp(root, json.productLayer?.app, "ledger");
  return { found: true, version, app };
}

/**
 * The app's installed copy of Loupe, checked: `<root>/<app>/node_modules/@danarocha/loupe` whose real folder is inside
 * the repo, whose package.json names `@danarocha/loupe` at an exact version, and whose `loupe` bin is a file inside
 * that folder, real path included. `{ version, bin }`, bin absolute; undefined when there is no copy. `app` must have
 * passed `checkApp`.
 */
export function installedCopy(root, app) {
  const dir = path.join(root, app, "node_modules", ...LOUPE_PACKAGE.split("/"));
  const manifest = path.join(dir, "package.json");
  if (!existsSync(manifest)) return undefined;
  const at = shown(root, manifest);
  const reinstall = "Run pnpm install to put back the copy pnpm resolves, then run this again.";
  const realDir = realpathSync(dir);
  if (!isInside(realpathSync(root), realDir)) {
    throw new Refusal(`${shown(root, dir)} is ${realDir}, outside this repo, so the plugin won't run it. ${AFTER} ${reinstall}`);
  }
  let pkg;
  try {
    pkg = JSON.parse(readFileSync(manifest, "utf8"));
  } catch {
    throw new Refusal(`${at} isn't JSON. ${AFTER} ${reinstall}`);
  }
  if (pkg?.name !== LOUPE_PACKAGE) {
    throw new Refusal(`${at}: "name" is ${JSON.stringify(pkg?.name) ?? "missing"}, not ${LOUPE_PACKAGE}, so the plugin won't run it. ${AFTER} ${reinstall}`);
  }
  if (typeof pkg.version !== "string" || !EXACT_VERSION.test(pkg.version)) {
    throw new Refusal(`${at}: "version" is ${JSON.stringify(pkg.version) ?? "missing"}, not an exact release. ${AFTER} ${reinstall}`);
  }
  const bin = typeof pkg.bin === "string" ? pkg.bin : pkg.bin?.loupe;
  if (typeof bin !== "string" || bin === "") {
    throw new Refusal(`${at}: "bin" names no loupe command. ${AFTER} ${reinstall}`);
  }
  let realBin;
  try {
    realBin = realpathSync(path.resolve(realDir, bin));
  } catch {
    throw new Refusal(`${at}: "bin" names ${JSON.stringify(bin)}, which isn't there. ${AFTER} ${reinstall}`);
  }
  if (realBin === realDir || !isInside(realDir, realBin)) {
    throw new Refusal(`${at}: "bin" is ${JSON.stringify(bin)}, which leads outside the package's folder, so the plugin won't run it. ${AFTER} ${reinstall}`);
  }
  return { version: pkg.version, bin: realBin };
}
