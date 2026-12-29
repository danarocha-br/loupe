// The one way the CLI runs git. A checkout can hold a bare repository as ordinary committed files (HEAD, refs,
// objects, config), and git run inside that folder takes it for the repository and obeys its `config`, which names
// programs: `core.fsmonitor`, a filter, a hook. `check --json` and `init` run git before anyone has agreed to
// anything, so git must never read such a config. The Installer plugin holds the same rule in `plugins/loupe/scripts/git.mjs`.
//
// The Toolbar's `project-server.ts` runs git by itself: only a running `next dev` reaches it, and that already runs
// the app's own code.

import { execFileSync } from "node:child_process";
import { existsSync, lstatSync, realpathSync } from "node:fs";
import path from "node:path";
import { launch } from "./program.js";

/** git's own refusal of a bare repository it finds by itself. git 2.38 brought it; an older one ignores it. */
const NO_EMBEDDED = ["-c", "safe.bareRepository=explicit"];

/**
 * The bare repository git would find from `dir` up, before any `.git`: undefined when a `.git` (a repository's folder,
 * or a worktree's or a submodule's file) comes first, or there is neither. No commit can hold a `.git`, since git
 * never tracks one, nor is one looked for where `GIT_DIR` names the repository. It is what `NO_EMBEDDED` refuses, for a
 * git too old to know it: a HEAD that is a file or any link (git takes one that leads nowhere), with refs and objects
 * beside it or a `commondir` that says where they are.
 */
export function embeddedRepo(dir: string): string | undefined {
  if (process.env.GIT_DIR) return undefined;
  for (let at = realpathSync(dir); ; at = path.dirname(at)) {
    if (existsSync(path.join(at, ".git"))) return undefined;
    const has = (name: string) => existsSync(path.join(at, name));
    const head = lstatSync(path.join(at, "HEAD"), { throwIfNoEntry: false });
    if (head && !head.isDirectory() && (has("commondir") || (has("refs") && has("objects")))) return at;
    if (path.dirname(at) === at) return undefined;
  }
}

/** Why git isn't run in an embedded repository, as a command says it. */
export const embeddedText = (embedded: string) =>
  `${embedded} is itself a bare git repository, not a checkout of one. Its config could name programs for git to run, so git wasn't run there.`;

/** What `git <args>` prints, run in `cwd`. Throws when git fails, and before it runs in an embedded repository. */
export function git(cwd: string, args: readonly string[]): string {
  const embedded = embeddedRepo(cwd);
  if (embedded !== undefined) throw new Error(embeddedText(embedded));
  const run = launch("git", [...NO_EMBEDDED, ...args], cwd);
  return execFileSync(run.file, run.args, {
    ...run.options,
    encoding: "utf8",
    // The status of a big tree lists every untracked file, and passes the default 1 MiB long before git is slow.
    maxBuffer: 256 * 1024 * 1024,
    // Piped, not inherited: a failure's words travel in the error, and stay off the command's own output.
    stdio: ["ignore", "pipe", "pipe"],
  });
}
