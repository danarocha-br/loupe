#!/usr/bin/env node
// Runs the right `loupe` CLI for this repo, then exits with its code.
//
//   node loupe.mjs [--pinned] <loupe arguments…>
//
// The product's own copy (<app>/node_modules/@danarocha/loupe) runs whenever it
// is installed, so the CLI that reads the Product layer is the one that wrote it.
// Before `loupe init` there is no copy yet, so `pnpm dlx` runs the exact release
// (never "latest"): the pinned one, or the ledger's when the copy is missing.
// `--pinned` (the install skill) refuses a copy of another version.
//
// The ledger, the app and the copy are read through `ledger.mjs`, which checks each field before anything runs
// from it: a version that isn't an exact release, an app outside the repo or a bin outside its package is refused
// with EXIT_REFUSED, and nothing runs.

import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Refusal, checkAppArgument, findRoot, installedCopy, readLedger } from "./ledger.mjs";
import { LOUPE_PACKAGE, LOUPE_VERSION } from "./pin.mjs";

/** Exit code when `--pinned` finds a copy of another version. */
export const EXIT_OTHER_VERSION = 3;

/** Exit code when the ledger, `--app` or the app's copy says something the plugin won't run from. */
export const EXIT_REFUSED = 4;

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
    } else if (args[i]?.startsWith("--app=")) app = args[i].slice("--app=".length);
    else others.push(args[i]);
  }
  return { app, others };
}

/** The app the arguments name, as `splitApp` reads it. */
export const appArgument = (args) => splitApp(args).app;

/**
 * What is on disk, checked: the ledger's app (or `--app`) and version, and the app's installed copy. Throws a
 * `Refusal` for anything the plugin won't run from.
 */
export function inspectRepo(root, args) {
  const ledger = readLedger(root);
  const given = appArgument(args);
  const app = given === undefined ? ledger.app : checkAppArgument(root, given);
  const local = app === undefined ? undefined : installedCopy(root, app);
  return { app, ledgerVersion: ledger.version, local };
}

/**
 * Pure: which command runs loupe. `{ refuse }` when `--pinned` meets another version.
 */
export function chooseCommand({ args, pinned, app, ledgerVersion, local, pin = LOUPE_VERSION }) {
  if (local) {
    if (pinned && local.version !== pin) {
      return {
        refuse:
          `${app} already has ${LOUPE_PACKAGE} ${local.version}; this plugin installs ${pin}. ` +
          "Nothing was run. The doctor skill checks an existing install.",
      };
    }
    return { command: process.execPath, argv: [local.bin, ...args], label: `${LOUPE_PACKAGE} ${local.version} (${app})` };
  }
  const version = pinned ? pin : (ledgerVersion ?? pin);
  const spec = `${LOUPE_PACKAGE}@${version}`;
  return { command: "pnpm", argv: ["dlx", spec, ...args], label: `${spec} (pnpm dlx)` };
}

function main(argv) {
  const pinned = argv[0] === "--pinned";
  const args = pinned ? argv.slice(1) : argv;
  const root = findRoot(process.cwd());
  if (!root) {
    console.error("No pnpm-workspace.yaml here or above: Loupe installs only into a pnpm workspace.");
    return 1;
  }
  let seen;
  try {
    seen = inspectRepo(root, args);
  } catch (error) {
    if (!(error instanceof Refusal)) throw error;
    console.error(error.message);
    return EXIT_REFUSED;
  }
  const choice = chooseCommand({ args, pinned, ...seen });
  if ("refuse" in choice) {
    console.error(choice.refuse);
    return EXIT_OTHER_VERSION;
  }
  console.error(`Running loupe ${args.join(" ")} with ${choice.label}`);
  const result = spawnSync(choice.command, choice.argv, { cwd: root, stdio: "inherit" });
  if (result.error) {
    console.error(`Couldn't run ${choice.command}: ${result.error.message}`);
    return 1;
  }
  return result.status ?? 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}
