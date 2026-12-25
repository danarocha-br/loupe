// The Package manager (ADR 0015): the one place that knows how a repo's package manager is spoken to. The Setup
// says which one a repo uses (`setup.packageManager`; a command with no Setup asks `packageManagerAt(root)`),
// a fact read from disk. This module turns that fact into what acts on it: the install, how to run a bin in the app,
// the lockfile's name, and the range one workspace package depends on another by. A repo Loupe can't install in has
// no Package manager, and `refusal.ts` says why.
//
// A caller asks for a `Command` and runs it, returns it in a Result, or prints it (`commandText`, in
// `command-line.ts`); it never asks which package manager it is, and never spells one's program, flags or
// lockfile itself. A sentence that names the package manager, its install or its lockfile reads them from here.
// The Toolbar has no disk to read: the dev server tells it which package manager the repo uses.
//
// One adapter per package manager, each a file beside this one that exports a `PackageManager`. Adding one is that
// file and its line in `ADAPTERS`, then what the check says of it: its grade and where it lists a workspace's packages
// (`compat/grade.ts`), and the names in `refusal.ts`.
//
// None of them runs a release that isn't installed. `pnpm dlx` and `npx` run in a checkout take the checkout's own
// settings, which can choose what is fetched and what runs, so the Installer plugin fetches one outside the repo.
//
// Like `command-line.ts`, this runs in the browser too (the Toolbar prints commands), so it and its adapters
// import nothing from Node, and from the Setup's side only types.

import type { DetectedPackageManager, PackageManagerName } from "../compat/repo.js";
import { npmFor } from "./npm.js";
import { pnpm } from "./pnpm.js";

/**
 * One command, ready to spawn: the program, then its arguments, and the folder to run it in. Never one string to be
 * split: an argument with a space in it stays one argument.
 */
export type Command = {
  /** The program first (`pnpm`), then each argument. Never empty. */
  argv: string[];
  /** Relative to the repo root, with forward slashes; "." is the root. */
  cwd: string;
};

/** What Loupe asks of a package manager. Every folder taken or returned is relative to the repo root, POSIX. */
export type PackageManager = {
  /** What a sentence calls it, as in "Fix pnpm". */
  readonly name: PackageManagerName;
  /** Its lockfile, at the repo root: what an install rewrites, so what `init` and `remove` guard and a person commits. */
  readonly lockfile: string;
  /** Whether its install puts what the app depends on in the root's `node_modules`, rather than in the app's. */
  readonly hoists: boolean;
  /**
   * Installs the repo's dependencies: what a person is told to run after `init`. With `rewritesLockfile`, the
   * install a program runs after a `package.json` changed, one that may rewrite the lockfile wherever it runs, where
   * the plain one may refuse to (pnpm freezes the lockfile under CI): what a Result's `install` step carries, and
   * what `remove` runs itself.
   */
  install(options?: { rewritesLockfile?: boolean }): Command;
  /**
   * Runs `bin`, which the package in `app` depends on, with `args`: the installed `loupe` is one, since it lives in
   * the app and not at the root. `app` is the app's folder, already clean: no `./`, no trailing slash, "." for an
   * app at the root (`loupeCommand` cleans what it is given).
   */
  runBin(app: string, bin: string, args: readonly string[]): Command;
  /**
   * The range one workspace package depends on another by: the app on the Product layer, and the Product layer on
   * the design system. `used` is the Setup's `app.workspaceProtocol`, what the app writes for the workspace packages
   * it depends on already (`null` when it has none); a repo's own habit comes before the package manager's default.
   */
  workspaceRange(used: string | null): string;
};

/** What was detected, as far as it is known: the browser is told the name alone. */
type Detected = Pick<DetectedPackageManager, "name"> & Partial<Pick<DetectedPackageManager, "signs">>;

/** Every adapter there is, by name, each given the signs at the root. One without an adapter here can be detected, and not installed with. */
const ADAPTERS: Partial<Record<PackageManagerName, (signs: DetectedPackageManager["signs"]) => PackageManager>> = {
  pnpm: () => pnpm,
  npm: npmFor,
};

/**
 * The Package manager for what was detected: its adapter. `null` when nothing decided which one the repo uses, or it
 * uses one Loupe has no adapter for (ADR 0015): the check refuses such a repo, and `packageManagerRefusal` says why.
 */
export function packageManagerFor({ name, signs = [] }: Detected): PackageManager | null {
  return (name === null ? undefined : ADAPTERS[name])?.(signs) ?? null;
}
