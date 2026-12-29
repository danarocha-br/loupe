// The one way the plugin's scripts run git. A checkout can hold a bare repository as ordinary committed files (HEAD,
// refs, objects, config), and git run inside that folder takes it for the repository and obeys its `config`, which
// names programs: `core.fsmonitor`, `gpg.program`, a filter, a hook, a remote's `uploadpack`. `lockfile.mjs
// report` asks nothing and says it writes nothing, so git must never read such a config. The CLI holds the same rule in
// `packages/loupe/src/git.ts`, written out again as `ledger.mjs`'s are; `test/git.test.mjs` holds the two equal.

import { execFileSync } from "node:child_process";
import { existsSync, lstatSync, realpathSync } from "node:fs";
import path from "node:path";
import { REASONS, Refusal } from "./ledger.mjs";
import { launch } from "./program.mjs";

/** git's own refusal of a bare repository it finds by itself. git 2.38 brought it; an older one ignores it. */
const NO_EMBEDDED = ["-c", "safe.bareRepository=explicit"];

/**
 * The bare repository git would find from `dir` up, before any `.git`: undefined when a `.git` (a repository's folder,
 * or a worktree's or a submodule's file) comes first, or there is neither. No commit can hold a `.git`, since git
 * never tracks one, nor is one looked for where `GIT_DIR` names the repository. It is what `NO_EMBEDDED` refuses, for a
 * git too old to know it: a HEAD that is a file or any link (git takes one that leads nowhere), with refs and objects
 * beside it or a `commondir` that says where they are.
 */
export function embeddedRepo(dir) {
  if (process.env.GIT_DIR) return undefined;
  for (let at = realpathSync(dir); ; at = path.dirname(at)) {
    if (existsSync(path.join(at, ".git"))) return undefined;
    const has = (name) => existsSync(path.join(at, name));
    const head = lstatSync(path.join(at, "HEAD"), { throwIfNoEntry: false });
    if (head && !head.isDirectory() && (has("commondir") || (has("refs") && has("objects")))) return at;
    if (path.dirname(at) === at) return undefined;
  }
}

/**
 * Throws a `Refusal` when git run in `dir` would find a bare repository. `loupe.mjs` and `upgrade.mjs` ask before they
 * do anything: the Loupe a repo has can be from before the CLI took this care (0.0.9 and older), and the skills run git
 * themselves after them.
 */
export function refuseEmbedded(dir) {
  const embedded = embeddedRepo(dir);
  if (embedded === undefined) return;
  throw new Refusal(
    `${embedded} is itself a bare git repository, not a checkout of one. Its config can name programs that any git ` +
      "command there would run, so don't run git in it. Nothing was run or written. Check where that folder came from.",
    REASONS.git,
  );
}

/** What `git <args>` prints, run in `cwd`. Throws when git fails, its words in the error, and as `refuseEmbedded` does. */
export function git(cwd, args) {
  refuseEmbedded(cwd);
  const run = launch("git", [...NO_EMBEDDED, ...args], cwd);
  return execFileSync(run.file, run.args, {
    ...run.options,
    encoding: "utf8",
    // A lockfile, or the status of a big tree, passes the default 1 MiB.
    maxBuffer: 1 << 28,
    stdio: ["ignore", "pipe", "pipe"],
  });
}
