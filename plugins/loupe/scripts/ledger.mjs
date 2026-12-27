// The plugin's one reader of what a repo says about itself and its Loupe install: the repo root, its package
// manager, the ledger (`packages/loupe/loupe.ledger.json`, or in a single app `loupe/loupe.ledger.json`) and the app's
// installed copy of `@danarocha/loupe`. Every script that needs one of them takes it from here.
//
// The root, where the ledger is, the package manager and its lockfile are the CLI's own rules (ADR 0015 and 0017;
// `packages/loupe/src/compat/repo.ts`, `src/layer-place.ts` and `src/package-manager`), written out again because the
// plugin has no npm dependencies and runs before any copy of Loupe is installed.
// `test/repo-rules.test.mjs` holds them equal to the CLI's.
//
// A cloned repo decides what those files hold, and the runner turns them into a command: the ledger's version into
// the `@danarocha/loupe@<version>` it fetches, the ledger's app into the bin Node runs. So this returns only fields it
// has checked, and refuses the rest by throwing a `Refusal`, whose message names the file and the field and says what to
// do. A refused field stops the command: nothing falls back to running something else.
//
// The ledger's JSON shape is the CLI's contract with this plugin (ADR 0001). This reads it and changes nothing.

import { existsSync, lstatSync, readFileSync, realpathSync, statSync } from "node:fs";
import path from "node:path";
import { APP_FOLDER, APP_FOLDER_LEDGER, LEDGER, LOUPE_PACKAGE, PRODUCT_LAYER } from "./pin.mjs";

/** A semver prerelease identifier: a number without leading zeros, or alphanumerics and hyphens with a non-digit. */
const PRERELEASE_ID = "(?:0|[1-9]\\d*|\\d*[A-Za-z-][0-9A-Za-z-]*)";

const EXACT_VERSION = new RegExp(
  `^(?:0|[1-9]\\d*)\\.(?:0|[1-9]\\d*)\\.(?:0|[1-9]\\d*)(?:-${PRERELEASE_ID}(?:\\.${PRERELEASE_ID})*)?$`,
);

/** The longest version npm's semver reads as one (its MAX_LENGTH); past it, pnpm would take it for a tag. */
const MAX_VERSION_LENGTH = 256;

/**
 * Whether `value` is an exact release, as `loupe init` records it and npm publishes it: MAJOR.MINOR.PATCH without
 * leading zeros, optionally a prerelease (`0.1.0-beta.1`). No `v`, no build metadata, no range, tag, URL, path, alias
 * or space; and within what npm's semver reads as a version (each of MAJOR, MINOR and PATCH at most
 * Number.MAX_SAFE_INTEGER, 256 characters in all), since pnpm takes anything else for a dist-tag.
 */
export function isExactVersion(value) {
  if (typeof value !== "string" || value.length > MAX_VERSION_LENGTH || !EXACT_VERSION.test(value)) return false;
  return value
    .split("-")[0]
    .split(".")
    .every((n) => Number(n) <= Number.MAX_SAFE_INTEGER);
}

/** Semver precedence, as the CLI orders versions (`compareVersions` in packages/loupe/src/version.ts). */
export function compareVersions(a, b) {
  const x = parts(a);
  const y = parts(b);
  for (let i = 0; i < 3; i += 1) {
    const d = (x.core[i] ?? 0) - (y.core[i] ?? 0);
    if (d !== 0) return Math.sign(d);
  }
  if (x.pre.length === 0 || y.pre.length === 0) return Math.sign(y.pre.length - x.pre.length);
  for (let i = 0; i < Math.min(x.pre.length, y.pre.length); i += 1) {
    const d = compareIdentifiers(x.pre[i], y.pre[i]);
    if (d !== 0) return d;
  }
  return Math.sign(x.pre.length - y.pre.length);
}

function parts(version) {
  const bare = version.split("+")[0];
  const dash = bare.indexOf("-");
  const core = dash === -1 ? bare : bare.slice(0, dash);
  return {
    core: core.split(".").map((n) => Number.parseInt(n, 10) || 0),
    pre: dash === -1 ? [] : bare.slice(dash + 1).split("."),
  };
}

function compareIdentifiers(p, q) {
  const pn = /^\d+$/.test(p);
  const qn = /^\d+$/.test(q);
  if (pn && qn) return Math.sign(Number(p) - Number(q));
  if (pn !== qn) return pn ? -1 : 1;
  return p < q ? -1 : p > q ? 1 : 0;
}

/**
 * Why the plugin won't run, in the Result's reason words (`result.schema.json` in packages/loupe, ADR 0014). A copy
 * it can't trust counts as `unusable-ledger`, the ADR's "a ledger it won't run from", unless it leads out of the repo.
 */
export const REASONS = { ledger: "unusable-ledger", flag: "bad-flag", outside: "outside-repo", git: "outside-git" };

/** What the plugin read and won't act on. Its message is the sentence to print, its `reason` the Result's word. */
export class Refusal extends Error {
  constructor(message, reason = REASONS.ledger) {
    super(message);
    this.reason = reason;
  }
}

const NOTHING_DONE = "Nothing was run or written.";
const restoreLedger = (ledger) =>
  `Restore the ledger to what loupe init wrote: \`git log -p -- ${ledger}\` shows who changed it.`;
const checkCopy = (reinstall, tool) =>
  `Check where that copy came from. Reinstalling with ${reinstall} puts back the one ${tool} resolves, but runs this ` +
  "repo's install scripts, so do it only in a repo you trust.";
const CHECK_COPY = checkCopy("pnpm install", "pnpm");
/** `npm ci`, not `npm install`, which leaves a folder it takes for installed as it is. */
const CHECK_NPM_COPY = checkCopy("npm ci", "npm");

/**
 * `JSON.parse` for the text of a file a person may have saved, which can start with a byte order mark: npm, pnpm and
 * the CLI skip it, and `JSON.parse` throws on it.
 */
export function parseJson(text) {
  return JSON.parse(text.startsWith("\uFEFF") ? text.slice(1) : text);
}

/** `<dir>/package.json`, parsed; undefined when there is none, or it isn't JSON. */
function packageJson(dir) {
  try {
    return parseJson(readFileSync(path.join(dir, "package.json"), "utf8"));
  } catch {
    return undefined;
  }
}

/** The nearest directory, from `start` up, that `holds` accepts. */
function nearest(start, holds) {
  for (let dir = start; ; dir = path.dirname(dir)) {
    if (holds(dir)) return dir;
    if (path.dirname(dir) === dir) return undefined;
  }
}

const PNPM_WORKSPACE = "pnpm-workspace.yaml";

/**
 * Whether `dir` has a `pnpm-workspace.yaml` that lists packages. pnpm keeps its settings in that file too, so one with
 * no `packages`, or an empty list, is a single app's and says nothing of where the root is.
 */
function listsPackages(dir) {
  let text;
  try {
    text = readFileSync(path.join(dir, PNPM_WORKSPACE), "utf8").replace(/^\uFEFF/, "");
  } catch {
    return false;
  }
  const lines = text.split(/\r?\n/).map((line) => line.replace(/(^|\s)#.*/, "").trimEnd());
  const key = lines.findIndex((line) => /^(["']?)packages\1\s*:/.test(line));
  if (key === -1) return false;
  const beside = lines[key].replace(/^[^:]*:\s*/, "");
  if (beside !== "") return !/^(\[\s*\]|\{\s*\}|null|~)$/.test(beside);
  const below = lines.slice(key + 1).find((line) => line !== "") ?? "";
  return /^(\s|-)/.test(below);
}

/**
 * The repo's root, from `start` up: the nearest workspace, a `pnpm-workspace.yaml` that lists packages before a
 * `package.json` with `workspaces`, else the top of the git repository. With no git, a single app's ledger marks it,
 * then a `pnpm-workspace.yaml` of settings alone. Undefined when `start` is under none of them.
 */
export function findRoot(start) {
  const from = path.resolve(start);
  const has = (name) => (dir) => existsSync(path.join(dir, name));
  return (
    nearest(from, listsPackages) ??
    nearest(from, (dir) => Boolean(packageJson(dir)?.workspaces)) ??
    nearest(from, has(".git")) ??
    nearest(from, has(APP_FOLDER_LEDGER)) ??
    nearest(from, has(PNPM_WORKSPACE))
  );
}

/** A file at the root that only one package manager writes or reads, and which one. */
const PACKAGE_MANAGER_SIGNS = [
  ["pnpm-lock.yaml", "pnpm"],
  ["pnpm-workspace.yaml", "pnpm"],
  ["package-lock.json", "npm"],
  ["npm-shrinkwrap.json", "npm"],
  ["yarn.lock", "yarn"],
  ["bun.lock", "bun"],
  ["bun.lockb", "bun"],
];

/**
 * Which package manager the repo at `root` uses: the one its `packageManager` field names, else the one every sign at
 * the root names. `null` is not decided: a field that names none of the four, signs that disagree, or no sign at all.
 */
export function detectPackageManager(root) {
  const field = packageJson(root)?.packageManager;
  if (typeof field === "string" && field !== "") {
    const name = field.split("@", 1)[0];
    return PACKAGE_MANAGER_SIGNS.find(([, manager]) => manager === name)?.[1] ?? null;
  }
  const [only, ...others] = new Set(
    PACKAGE_MANAGER_SIGNS.filter(([file]) => existsSync(path.join(root, file))).map(([, name]) => name),
  );
  return only !== undefined && others.length === 0 ? only : null;
}

/**
 * The lockfile of the repo at `root`, there or not, as the CLI names it for the two it installs with: npm's, which is
 * `npm-shrinkwrap.json` where there is one (npm then writes only that), and pnpm's. Any other repo gets pnpm's name,
 * which is what the scripts say is missing there.
 */
export function lockfileName(root) {
  if (detectPackageManager(root) !== "npm") return "pnpm-lock.yaml";
  return existsSync(path.join(root, "npm-shrinkwrap.json")) ? "npm-shrinkwrap.json" : "package-lock.json";
}

/**
 * Whether `file` is there as a name, a symlink that leads nowhere included. Throws when it can't tell (EACCES, for
 * one), so a path it can't look at is never taken for one that isn't there.
 */
function present(file) {
  try {
    lstatSync(file);
    return true;
  } catch (error) {
    if (error?.code === "ENOENT" || error?.code === "ENOTDIR") return false;
    throw error;
  }
}

/** A path that `error` kept the plugin from reading, as a message says it. */
const cantRead = (error) => `can't be read (${error?.code ?? error})`;

/**
 * Why a path didn't resolve, as a message says it: `ifMissing` when a symlink on the way leads nowhere (ENOENT) or
 * loops (ELOOP, which lstat throws for a looping ancestor), and that it can't be read otherwise. ENOTDIR never gets
 * here: `present` takes it for a path that isn't there.
 */
const whyUnresolved = (error, ifMissing) =>
  error?.code === "ENOENT" || error?.code === "ELOOP" ? ifMissing : cantRead(error);

/**
 * The real path of `file`, or of its nearest ancestor that resolves joined with the rest: a symlink that leads
 * nowhere counts as a plain name. Never throws.
 */
export function realish(file) {
  return resolveFrom(file, existsSync);
}

/**
 * The real path of `file`, or of its nearest ancestor that is there joined with the rest. Throws when that ancestor
 * doesn't resolve (a symlink that leads nowhere or loops), since then it can't say where the path goes. The checks
 * that keep a path in the repo use it. Throws too where `present` can't tell.
 */
function strictReal(file) {
  return resolveFrom(file, present);
}

/**
 * The real path of the nearest ancestor of `file` (itself included) that `isThere` accepts, joined with the rest.
 * `existsSync` makes it lenient (a link that leads nowhere is a name), `present` strict (realpathSync throws there).
 */
function resolveFrom(file, isThere) {
  let dir = file;
  const rest = [];
  while (!isThere(dir)) {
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

/** `file` relative to `root`, with forward slashes, as a message names it. */
const forMessage = (root, file) => path.relative(root, file).split(path.sep).join("/");

/** A value as a message quotes it. */
const quoted = (value) => JSON.stringify(value) ?? "missing";

/** Whether `abs` stays in `root` once resolved, symlinks included. False when a symlink on the way doesn't resolve. */
function staysIn(root, abs) {
  if (!isInside(root, abs)) return false;
  try {
    return isInside(realpathSync(root), strictReal(abs));
  } catch {
    return false;
  }
}

/**
 * The app folder `app`, checked: a relative path that stays inside the repo once resolved, symlinks included.
 * Returns it as given. A refusal starts with `said` (where it came from: "<ledger>: productLayer.app is" or
 * "--app is"), then the value, and ends with `fix`. `notAFolder` is its reason when the value names no folder here.
 */
function checkedApp(root, app, said, fix, notAFolder) {
  if (typeof app !== "string" || app === "" || app.includes("\0")) {
    throw new Refusal(`${said} ${quoted(app)}, not an app folder. ${NOTHING_DONE} ${fix}`, notAFolder);
  }
  if (path.isAbsolute(app) || path.win32.isAbsolute(app)) {
    throw new Refusal(
      `${said} ${quoted(app)}, an absolute path; Loupe records the app's folder relative to the repo root. ` +
        `${NOTHING_DONE} ${fix}`,
      notAFolder,
    );
  }
  if (!staysIn(root, path.resolve(root, app))) {
    throw new Refusal(
      `${said} ${quoted(app)}, which leads outside this repo (${root}) or doesn't resolve, so the plugin won't run ` +
        "anything from it. " +
        `${NOTHING_DONE} ${fix}`,
      REASONS.outside,
    );
  }
  return app;
}

/** The `--app` argument, checked as the ledger's app is, and refused besides when it starts with `--`. */
export function checkAppArgument(root, app) {
  const fix = "Pass the app's folder relative to the repo root, such as apps/web.";
  // An `--app` value that starts with `--` reads as an option, as in `--app --app apps/web`: `loupe init` refuses it
  // after a space, so the plugin refuses it in either spelling rather than run anything with it.
  if (typeof app === "string" && app.startsWith("--")) {
    throw new Refusal(
      `--app is ${quoted(app)}, which reads as an option, not an app folder. ${NOTHING_DONE} ${fix} ` +
        `For a folder whose name starts with --, pass it as ./${app}.`,
      REASONS.flag,
    );
  }
  return checkedApp(root, app, "--app is", fix, REASONS.flag);
}

/**
 * `<root>/<app>/package.json`, absolute, checked to stay inside the repo once resolved: `upgrade.mjs` reads it and its
 * `bump` writes it. `app` must have been checked.
 */
export function appManifest(root, app) {
  const file = path.join(root, app, "package.json");
  if (!staysIn(root, file)) {
    throw new Refusal(
      `${forMessage(root, file)} leads outside this repo (${root}) or doesn't resolve, so the plugin won't read or ` +
        `write it. ${NOTHING_DONE} Check where that symlink came from.`,
      REASONS.outside,
    );
  }
  return file;
}

/** What the CLI says of an install recorded in both places, word for word (`packages/loupe/src/layer-place.ts`). */
const TWO_LEDGERS = `Loupe is recorded in two places, ${PRODUCT_LAYER} and ${APP_FOLDER}/. Remove one of them before running this again.`;

/**
 * Whether a ledger that reads `text` is an install's: any but one that holds the check's yes and nothing of `init`'s.
 * One that isn't JSON counts, since nobody can say it isn't one, and `readLedger` then refuses it.
 */
export function recordsInstall(text) {
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    return true;
  }
  if (typeof json !== "object" || json === null || !("untestedAccepted" in json)) return true;
  return ["loupe", "productLayer", "touchPoints", "files"].some((field) => field in json);
}

/** The one of `ledgers` that is an install's, or undefined. Throws a `Refusal` for two. */
export function oneInstall(ledgers) {
  if (ledgers.length > 1) throw new Refusal(TWO_LEDGERS);
  return ledgers[0];
}

/**
 * The ledger of the install at `root`, in a workspace's `packages/loupe` or in a single app's `loupe/`, from the root;
 * undefined when there is no install. Loupe makes a folder in the app, never a link, so a link there isn't its ledger.
 */
function installedLedger(root) {
  const isFolder = lstatSync(path.join(root, APP_FOLDER), { throwIfNoEntry: false })?.isDirectory() === true;
  const ledgers = [LEDGER, ...(isFolder ? [APP_FOLDER_LEDGER] : [])];
  return oneInstall(
    ledgers.filter((ledger) => {
      try {
        return recordsInstall(readFileSync(path.join(root, ledger), "utf8"));
      } catch (error) {
        // There, but unreadable: `readLedger` says so. ENOTDIR is a file where the folder would be.
        return error?.code !== "ENOENT" && error?.code !== "ENOTDIR";
      }
    }),
  );
}

/**
 * The ledger's checked fields: `version` (an exact release) and `app` (a folder inside the repo). Each is undefined
 * when the ledger has no `loupe` or no `productLayer` (none yet, as before `loupe init` finishes, or no install).
 * Throws a `Refusal` when there are two installs' ledgers, when the one can't be read, or when one of those fields it
 * has isn't what Loupe writes: a `loupe` without an exact `version`, a `productLayer` without an `app` inside the repo.
 */
export function readLedger(root) {
  const ledger = installedLedger(root);
  if (ledger === undefined) return {};
  const restore = restoreLedger(ledger);
  let text;
  try {
    text = readFileSync(path.join(root, ledger), "utf8");
  } catch (error) {
    throw new Refusal(`${ledger} ${cantRead(error)}. ${NOTHING_DONE} Check that it is a file you can read.`);
  }
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Refusal(`${ledger} isn't JSON, so the plugin can't tell which Loupe wrote it. ${NOTHING_DONE} ${restore}`);
  }
  if (json === null || typeof json !== "object" || Array.isArray(json)) {
    throw new Refusal(
      `${ledger} isn't a JSON object, so the plugin can't tell which Loupe wrote it. ${NOTHING_DONE} ${restore}`,
    );
  }
  let version;
  if (json.loupe !== undefined) {
    version = json.loupe?.version;
    if (!isExactVersion(version)) {
      throw new Refusal(
        `${ledger}: loupe.version is ${quoted(version)}, not an exact Loupe release such as 0.0.7, so the plugin ` +
          `won't install or run it. ${NOTHING_DONE} ${restore}`,
      );
    }
  }
  let app;
  if (json.productLayer !== undefined) {
    app = checkedApp(root, json.productLayer?.app, `${ledger}: productLayer.app is`, restore, REASONS.ledger);
  }
  return { version, app };
}

/** The `loupe` bin a package.json of `@danarocha/loupe` names, as it is written. */
export const loupeBin = (pkg) => (typeof pkg.bin === "string" ? pkg.bin : pkg.bin?.loupe);

/**
 * The app's installed copy of Loupe, checked (`copyIn`): `{ version, bin }`, bin absolute and real. Undefined when
 * there is none. `app` must have been checked.
 *
 * It is the app's own, `<app>/node_modules/@danarocha/loupe`. npm puts it in the root's `node_modules` instead, and
 * in the app's only while the two need different versions, in the middle of an upgrade. So in an npm repo, and in no
 * other, the folders above the app are looked in next, the nearest first, as Node does and the CLI's doctor with it,
 * but never above the repo root. The first copy found is the one: when it is refused, no other stands in for it.
 */
export function installedCopy(root, app) {
  const own = path.join(root, app);
  if (detectPackageManager(root) !== "npm") return copyIn(root, own);
  for (let dir = own; ; dir = path.dirname(dir)) {
    const copy = copyIn(root, dir, { npm: true });
    if (copy || path.relative(root, dir) === "") return copy;
  }
}

/**
 * The copy of Loupe in `<holder>/node_modules`, checked: its real folder is inside the repo, its package.json (inside
 * that folder) names `@danarocha/loupe` at an exact version, and its `loupe` bin is a file inside that folder, real
 * paths included. Undefined when there is none, its folder resolving inside the repo.
 *
 * With `npm`, the real folder must also be in that `node_modules` or the root's: npm links a workspace package of
 * that name there, and a folder the repo's authors wrote isn't an installed release.
 */
function copyIn(root, holder, { npm = false } = {}) {
  const dir = path.join(holder, "node_modules", ...LOUPE_PACKAGE.split("/"));
  const at = forMessage(root, path.join(dir, "package.json"));
  const refuse = (what, reason) => new Refusal(`${what} ${NOTHING_DONE} ${npm ? CHECK_NPM_COPY : CHECK_COPY}`, reason);
  // A path to the copy through a symlink that doesn't resolve (the copy's folder, node_modules or @danarocha) is
  // refused, not taken for no copy and replaced by a fetched release; so is a folder that resolves outside the repo,
  // with or without a package.json in it.
  let realDir;
  try {
    realDir = strictReal(dir);
  } catch (error) {
    throw refuse(`${forMessage(root, dir)} ${whyUnresolved(error, "goes through a symlink that doesn't resolve")}.`);
  }
  if (!isInside(realpathSync(root), realDir)) {
    throw refuse(`${forMessage(root, dir)} is ${realDir}, outside this repo, so the plugin won't run it.`, REASONS.outside);
  }
  if (npm && ![root, holder].some((from) => isInside(path.join(strictReal(from), "node_modules"), realDir))) {
    throw refuse(
      `${forMessage(root, dir)} is ${realDir}, a folder of this repo's own and not one npm installed, so the plugin ` +
        "won't run it.",
    );
  }
  let realManifest;
  try {
    if (!present(path.join(dir, "package.json"))) return undefined;
    realManifest = realpathSync(path.join(dir, "package.json"));
  } catch (error) {
    throw refuse(`${at} ${whyUnresolved(error, "can't be resolved to a file")}.`);
  }
  if (!isInside(realDir, realManifest)) throw refuse(`${at} is ${realManifest}, outside the package's folder.`);
  let text;
  try {
    text = readFileSync(realManifest, "utf8");
  } catch (error) {
    throw refuse(`${at} ${cantRead(error)}.`);
  }
  let pkg;
  try {
    pkg = parseJson(text);
  } catch {
    throw refuse(`${at} isn't JSON.`);
  }
  if (pkg?.name !== LOUPE_PACKAGE) {
    throw refuse(`${at}: "name" is ${quoted(pkg?.name)}, not ${LOUPE_PACKAGE}, so the plugin won't run it.`);
  }
  if (!isExactVersion(pkg.version)) {
    throw refuse(`${at}: "version" is ${quoted(pkg.version)}, not an exact release.`);
  }
  const bin = loupeBin(pkg);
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
