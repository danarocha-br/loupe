#!/usr/bin/env node
// Runs the right `loupe` CLI for this repo, then exits with its code.
//
//   node loupe.mjs [--pinned] <loupe arguments…>
//
// The product's own copy (<app>/node_modules/@danarocha/loupe, or in an npm repo the root's, where npm hoists it)
// runs whenever it is installed, so the CLI that reads the Product layer is the one that wrote it.
// Before `loupe init` there is no copy yet, so the exact release is run (never "latest"): the pinned one, or the
// ledger's when the copy is missing. The tool is the repo's, pnpm under pnpm and npm everywhere else (ADR 0015), but
// not its `dlx` or `npx`, which the ADR names: run from the root, they let the checkout choose what is fetched and what
// runs, before the designer has said yes to anything (its `.npmrc` names registries and shells, its `.pnpmfile.cjs`
// runs, its `node_modules/.bin` goes on `PATH`). The tool installs the release into a folder of its own in the
// designer's cache, and Node runs it from the repo root. So registry, proxy and auth settings that only the repo names
// have to be in the designer's own for this. The check, not the runner, says what Loupe can't install on.
// `--pinned` (the install skill) refuses a copy of another version.
//
// `check`, `init`, `doctor` and `remove` leave one Result on standard output (ADR 0014, `result.schema.json` in
// packages/loupe), which is what the skills read, and the lines they print on standard error:
// - the runner passes `--json`, and relays the CLI's Result only when standard output is one JSON document, that
//   command's, in a format it knows. Otherwise it says so on standard error and leaves standard output empty;
// - a copy older than the first release with `--json` runs plain, its lines sent to standard error, and the runner
//   writes a thin Result from the exit code, marked `olderCopy`;
// - its own refusals (another version under `--pinned`, something it won't run from) are a Result too, `refused`.
// Anything else it runs (`generate`, `--version`) has no Result and prints as the CLI does.
//
// The ledger, the app and the copy are read through `ledger.mjs`, which checks each field before anything runs
// from it: a version that isn't an exact release, an app outside the repo or a bin outside its package is refused
// with EXIT_REFUSED, and nothing runs.

import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { refuseEmbedded } from "./git.mjs";
import {
  Refusal,
  checkAppArgument,
  compareVersions,
  detectPackageManager,
  findRoot,
  installedCopy,
  loupeBin,
  parseJson,
  readLedger,
} from "./ledger.mjs";
import { LOUPE_PACKAGE, LOUPE_VERSION } from "./pin.mjs";
import { errLine, printError } from "./print.mjs";
import { childEnv, launch } from "./program.mjs";

/** Exit code when `--pinned` finds a copy of another version. */
export const EXIT_OTHER_VERSION = 3;

/** Exit code when the ledger, `--app` or the app's copy says something the plugin won't run from. */
export const EXIT_REFUSED = 4;

/** The commands that return a Result; `result.schema.json` names the same four. */
export const RESULT_COMMANDS = ["check", "init", "doctor", "remove"];

/** The Result format this plugin reads. A higher one is refused, whatever it says. */
export const RESULT_FORMAT_VERSION = 1;

/** The first Loupe release with `--json`. */
export const FIRST_JSON_VERSION = "0.0.8";

/** The reason word for `--pinned` meeting a copy of another version; `ledger.mjs` has the others. */
export const OTHER_VERSION = "other-version";

/** What a designer runs to get a plugin that reads a newer Result. */
const UPDATE_PLUGIN =
  "Update the plugin: claude plugin marketplace update loupe, then claude plugin update loupe@loupe, then restart " +
  "Claude Code.";

/** Whether the exact release `version` came before `--json`, by semver precedence. */
export function predatesJson(version) {
  return compareVersions(version, FIRST_JSON_VERSION) < 0;
}

/** A Result the runner writes itself: no question, no next step and no details. */
export function runnerResult(command, loupeVersion, outcome, { reason, olderCopy } = {}) {
  return {
    formatVersion: RESULT_FORMAT_VERSION,
    loupeVersion,
    command,
    outcome,
    ...(reason === undefined ? {} : { reason }),
    questions: [],
    next: [],
    details: null,
    ...(olderCopy ? { olderCopy } : {}),
  };
}

/**
 * The outcome of an older copy's plain run, from its exit code, which is all there is to go by: 0 done, `init`'s 2 a
 * manual step, 1 something to look at in its lines. Any other end says nothing of what was written.
 */
export function olderCopyOutcome(command, code) {
  if (code === 0) return "ok";
  if (code === 1) return "needs-attention";
  return code === 2 && command === "init" ? "manual-step" : "failed";
}

/** Whether `text` is the Result of `command` this plugin can pass on: `{ problem }` says why not. */
export function readResult(text, command) {
  const bug = {
    problem: `Loupe's standard output isn't one Result of ${command} in JSON, which is a bug in Loupe or in this plugin.`,
  };
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    return bug;
  }
  if (!Number.isInteger(json?.formatVersion)) return bug;
  if (json.formatVersion > RESULT_FORMAT_VERSION) {
    return {
      problem:
        `Loupe returned a Result in format ${json.formatVersion}, and this plugin reads format ` +
        `${RESULT_FORMAT_VERSION}. ${UPDATE_PLUGIN}`,
      newer: true,
    };
  }
  return json.command === command && typeof json.outcome === "string" ? {} : bug;
}

/**
 * The arguments passed through to loupe, split into the app they name and the others. The app is the last
 * `--app <dir>` or `--app=<dir>`, as loupe's own parsers take it (`--app` taking the next argument as its value), so
 * the app checked and run is the app loupe acts on. A `--app` with nothing after it names the empty app, which the
 * check refuses, rather than leave the ledger's app to stand in for it.
 */
export function splitApp(args) {
  let app;
  const others = [];
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === "--app") {
      app = args[i + 1] ?? "";
      i += 1;
    } else if (args[i].startsWith("--app=")) app = args[i].slice("--app=".length);
    else others.push(args[i]);
  }
  return { app, others };
}

/**
 * What is on disk, checked: the ledger's app (or `--app`) and version, and the app's installed copy. Throws a
 * `Refusal` for anything the plugin won't run from.
 */
export function inspectRepo(root, args) {
  const ledger = readLedger(root);
  const given = splitApp(args).app;
  const app = given === undefined ? ledger.app : checkAppArgument(root, given);
  const local = app === undefined ? undefined : installedCopy(root, app);
  return { app, ledgerVersion: ledger.version, local };
}

/**
 * Pure: which command runs loupe, and the version it runs. `{ refuse }` when `--pinned` meets another version.
 * `packageManager` is what `detectPackageManager` found, and only says what fetches a release before there is a copy:
 * with `fetch`, the release `tool` has to get first, `argv` is loupe's own arguments.
 */
export function chooseCommand({ args, pinned, app, ledgerVersion, local, packageManager, pin = LOUPE_VERSION }) {
  if (local) {
    if (pinned && local.version !== pin) {
      return {
        refuse:
          `${app} already has ${LOUPE_PACKAGE} ${local.version}; this plugin installs ${pin}. ` +
          "Nothing was run. The doctor skill checks an existing install.",
        version: local.version,
      };
    }
    const label = `${LOUPE_PACKAGE} ${local.version} (${app})`;
    return { command: process.execPath, argv: [local.bin, ...args], label, version: local.version };
  }
  const version = pinned ? pin : (ledgerVersion ?? pin);
  const spec = `${LOUPE_PACKAGE}@${version}`;
  const tool = packageManager === "pnpm" ? "pnpm" : "npm";
  return { fetch: spec, tool, argv: args, label: `${spec} (${tool})`, version };
}

const print = (result) => process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);

/**
 * How to start `choice` from `cwd`: Node by the path it runs from, and npm or pnpm by theirs, never one in the
 * repository the runner was started in. An older Loupe starts git by its bare name: `childEnv` takes the repository's
 * folders off its `PATH`, and has Node on Windows (22.12 and later) leave the folder it runs in out of that search.
 */
function start(cwd, command, argv) {
  if (command === process.execPath) return { file: command, args: argv, options: { cwd, env: childEnv(process.env, process.platform, [cwd, process.cwd()]) } };
  return launch(command, argv, cwd, { apart: [process.cwd()] });
}

/** Spawns `choice` from `cwd`. Undefined when it couldn't run, said on standard error. */
function spawn(cwd, choice, argv, options) {
  let error;
  try {
    const { file, args, options: found } = start(cwd, choice.command, argv);
    const run = spawnSync(file, args, { ...found, ...options });
    if (!run.error) return run;
    error = run.error;
  } catch (thrown) {
    if (thrown.code !== "ENOENT") throw thrown;
    error = thrown;
  }
  errLine(`Couldn't run ${choice.command}: ${error.message}`);
  return undefined;
}

/**
 * How each tool installs one release into the folder it runs in. Both pass `--ignore-scripts`: the fetch runs
 * before the designer has approved install scripts, including a read-only `check`. pnpm also gets
 * `--ignore-workspace`, or a `pnpm-workspace.yaml` anywhere above that folder would configure it, and
 * `--ignore-scripts` is needed there too, without which `add` complains of each build script it skips.
 */
const INSTALL = {
  pnpm: ["add", "--ignore-scripts", "--ignore-workspace"],
  npm: ["install", "--ignore-scripts", "--no-audit", "--no-fund"],
};

/**
 * The `loupe` bin of the release installed into `dir`. Not through `installedCopy`, which refuses a package that
 * resolves outside its root, as pnpm's global virtual store does.
 */
function fetchedBin(dir) {
  const copy = path.join(dir, "node_modules", ...LOUPE_PACKAGE.split("/"));
  return path.join(copy, loupeBin(parseJson(readFileSync(path.join(copy, "package.json"), "utf8"))));
}

/**
 * The designer's cache folder, where a release is fetched. Not the system's temporary folder: where that is another
 * filesystem (a tmpfs `/tmp`), pnpm starts a store at its root, which outlives the fetch and which another user of the
 * machine could have made first. A relative `XDG_CACHE_HOME` is ignored, as its spec says: it would lie in the repo.
 */
function cacheHome() {
  const set = process.env.XDG_CACHE_HOME;
  return set && path.isAbsolute(set) ? set : path.join(homedir(), ".cache");
}

/**
 * Gets the release `choice.fetch` with `choice.tool` into a new folder in the designer's cache, where no repo's config
 * or binaries reach, and calls `then` with the command that runs its bin. The folder is removed after.
 */
function withRelease(choice, then) {
  mkdirSync(cacheHome(), { recursive: true });
  const dir = mkdtempSync(path.join(cacheHome(), "loupe-release-"));
  try {
    // A package.json of its own, so the tool looks no higher for one.
    writeFileSync(path.join(dir, "package.json"), "{}\n");
    const install = [...INSTALL[choice.tool], choice.fetch];
    // Said first: pnpm can report a change to a `pnpm-workspace.yaml`, which is this folder's and reads as the repo's.
    errLine(
      `Fetching ${choice.fetch} into a temporary folder. What ${choice.tool} reports before loupe starts is about ` +
        "that folder; none of it changes your repo.",
    );
    // The tool's output goes to standard error: standard output is the Result's.
    const got = spawn(dir, { command: choice.tool }, install, { stdio: ["ignore", 2, 2] });
    if (got?.status !== 0) {
      errLine(
        `${choice.tool} couldn't get ${choice.fetch}, so loupe wasn't run. The repo's own registry settings aren't ` +
          "read for this: if only they name the registry it needs, put it in your own .npmrc.",
      );
      return 1;
    }
    return then({ ...choice, command: process.execPath, argv: [fetchedBin(dir), ...choice.argv] });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** A Result command: exactly one Result on standard output, or none and the reason on standard error. */
function runForResult(root, command, choice) {
  // Nothing is answered on standard input: a question comes back in the Result, and a flag answers it.
  if (predatesJson(choice.version)) {
    // An older copy would refuse a --json the caller gave.
    const plain = choice.argv.filter((arg) => arg !== "--json");
    const run = spawn(root, choice, plain, { stdio: ["ignore", 2, 2] });
    if (!run) return 1;
    print(runnerResult(command, choice.version, olderCopyOutcome(command, run.status), { olderCopy: true }));
    return run.status ?? 1;
  }
  // Added only when the caller didn't: taking theirs out and adding it back would move what `--app` takes.
  const argv = choice.argv.includes("--json") ? choice.argv : [...choice.argv, "--json"];
  const run = spawn(root, choice, argv, {
    stdio: ["ignore", "pipe", 2],
    encoding: "utf8",
    maxBuffer: 1 << 28,
  });
  if (!run) return 1;
  const read = readResult(run.stdout, command);
  if (read.problem) {
    // Passed on as it came, for a person to read; nothing in it is acted on.
    if (run.stdout) process.stderr.write(run.stdout.endsWith("\n") ? run.stdout : `${run.stdout}\n`);
    errLine(read.problem);
    return read.newer ? EXIT_REFUSED : run.status || 1;
  }
  process.stdout.write(run.stdout);
  return run.status ?? 1;
}

function main(argv) {
  const pinned = argv[0] === "--pinned";
  const given = pinned ? argv.slice(1) : argv;
  const command = RESULT_COMMANDS.includes(given[0]) ? given[0] : undefined;
  // With no workspace file and no repository, the folder itself, as the CLI takes it: its check says what is wrong.
  const root = findRoot(process.cwd()) ?? process.cwd();
  /** Says why nothing runs, and returns it as the command's Result. */
  const refuse = (message, loupeVersion, reason, code) => {
    errLine(message);
    if (command) print(runnerResult(command, loupeVersion, "refused", { reason }));
    return code;
  };
  let seen;
  try {
    refuseEmbedded(process.cwd());
    seen = inspectRepo(root, given);
  } catch (error) {
    if (!(error instanceof Refusal)) throw error;
    // No Loupe ran; the pin names the one this plugin would have.
    return refuse(error.message, LOUPE_VERSION, error.reason, EXIT_REFUSED);
  }
  const choice = chooseCommand({ args: given, pinned, ...seen, packageManager: detectPackageManager(root) });
  if ("refuse" in choice) return refuse(choice.refuse, choice.version, OTHER_VERSION, EXIT_OTHER_VERSION);
  errLine(`Running loupe ${given.join(" ")} with ${choice.label}`);
  const go = (ready) =>
    command ? runForResult(root, command, ready) : (spawn(root, ready, ready.argv, { stdio: "inherit" })?.status ?? 1);
  return choice.fetch ? withRelease(choice, go) : go(choice);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    process.exitCode = main(process.argv.slice(2));
  } catch (error) {
    printError(error);
    process.exitCode = 1;
  }
}
