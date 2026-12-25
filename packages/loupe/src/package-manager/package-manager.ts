// The Package manager (ADR 0015): the one place that knows how a repo's package manager is spoken to. The Setup
// says which one a repo uses (`setup.packageManager`; a command with no Setup asks `packageManagerAt(root)`),
// a fact read from disk. This module turns that fact into what acts on it: the install, how to run a bin in the app,
// how to run a pinned release, the lockfile's name, and the range one workspace package depends on another by.
//
// A caller asks for a `Command` and runs it, returns it in a Result, or prints it (`commandText`, in
// `command-line.ts`); it never asks which package manager it is, and never spells one's program, flags or
// lockfile itself. A sentence that names the package manager, its install or its lockfile reads them from here.
// The Toolbar has no disk to read: the dev server tells it which package manager the repo uses.
//
// One adapter per package manager, each a file beside this one that exports a `PackageManager`. Adding one is that
// file and its line in `ADAPTERS`. pnpm's is the only one so far; the ADR has npm's come next.
//
// Like `command-line.ts`, this runs in the browser too (the Toolbar prints commands), so it and its adapters
// import nothing from Node, and from the Setup's side only types.

import type { DetectedPackageManager, PackageManagerName } from "../compat/repo.js";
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
   * Runs the release `version` of the npm package `name` with `args`, without adding it to the repo: how Loupe
   * runs before `init` has put a copy in the app. The bin run is the package's own. Run in the repo, this command
   * takes the repo's settings, which can choose what is fetched and what runs, so it is only for a repo the person
   * trusts. Before there is a copy, the Installer plugin fetches the release outside the repo instead, since nobody
   * has said yes yet.
   */
  runRelease(name: string, version: string, args: readonly string[]): Command;
  /**
   * The range one workspace package depends on another by: the app on the Product layer, and the Product layer on
   * the design system. `used` is the Setup's `app.workspaceProtocol`, what the app writes for the workspace packages
   * it depends on already (`null` when it has none); a repo's own habit comes before the package manager's default.
   */
  workspaceRange(used: string | null): string;
};

/** Every adapter there is. A package manager without one here can be detected, and not yet installed with. */
const ADAPTERS: Partial<Record<PackageManagerName, PackageManager>> = { pnpm };

/**
 * The Package manager for what was detected: its adapter.
 *
 * For now it is pnpm's for every repo, as it was before this module, because Loupe installs only where there is a
 * `pnpm-workspace.yaml`. So a repo whose signs disagree (that file beside a stray `package-lock.json`), or whose
 * `packageManager` field names another, still gets pnpm's commands. The fallback goes when a second adapter comes
 * (ADR 0015), here alone: the check then refuses such a repo, and this returns no Package manager for it.
 *
 * It reads the detected name alone, which is all the browser is told.
 */
export function packageManagerFor(detected: Pick<DetectedPackageManager, "name">): PackageManager {
  return (detected.name === null ? undefined : ADAPTERS[detected.name]) ?? pnpm;
}
