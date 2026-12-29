"use server";

// The Proposal's project context: the repository, its commit, whether
// the working tree had uncommitted changes, Loupe's version, and where the app and
// the Product layer sit in the repo, so the Proposal can name `loupe locate`
// (ADR 0002), with the repo's package manager, which that command is run by (ADR
// 0015). The browser can't read any of it, so this Server Action reads git, the repo
// and what `withLoupe` handed over on the dev server, when the Proposal is copied.
//
// Only the Toolbar imports this module, and the Toolbar reaches the page through
// `<LoupeMount />`'s development-only import, so a production build holds neither.

import { execFile } from "node:child_process";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { detectPackageManager, type PackageManagerName } from "../compat/repo.js";
import { commandPaths } from "../layer-status.js";
import { type Launch, launch } from "../program.js";
import { type ProposalProject, UNKNOWN_PROJECT } from "../proposal/types.js";
import { refusal } from "./server-guard.js";

/** A string only this module holds: `loupe doctor --build` looks for it to prove the action stayed out. */
const MARKER = "loupe-proposal-context";

function git(args: string[]): Promise<string | null> {
  let run: Launch;
  try {
    run = launch("git", args, process.cwd());
  } catch {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    execFile(
      run.file,
      run.args,
      { ...run.options, timeout: 5000, maxBuffer: 16 * 1024 * 1024, env: { ...run.options.env, GIT_TERMINAL_PROMPT: "0", LOUPE_CALLER: MARKER } },
      (error, stdout) => resolve(error ? null : stdout.trim()),
    );
  });
}

/** `orbix-ai` from `git@github.com:me/orbix-ai.git` or `https://…/orbix-ai`. */
function repoName(remote: string | null, top: string | null): string | null {
  const fromRemote = remote?.replace(/\.git$/, "").split(/[/:]/).at(-1);
  if (fromRemote) return fromRemote;
  return top ? path.basename(top) : null;
}

function loupeVersion(): string | null {
  try {
    // Resolved from the app, which depends on Loupe: no bundler path guessing.
    const require = createRequire(path.join(process.cwd(), "package.json"));
    const file = require.resolve("@danarocha/loupe/package.json");
    return (JSON.parse(readFileSync(file, "utf8")) as { version?: string }).version ?? null;
  } catch {
    return null;
  }
}

/** Where Loupe is installed, from the paths `withLoupe` exports under `next dev`; null without them. */
function install(): ProposalProject["install"] {
  const root = process.env.LOUPE_ROOT;
  const adaptList = process.env.LOUPE_ADAPT_LIST;
  const app = process.env.LOUPE_APP;
  if (!root || !adaptList || !app) return null;
  const paths = commandPaths({ root, adaptList, app });
  return { app: paths.app, layer: paths.layer || "." };
}

/**
 * The Proposal's project, and beside it the repo's package manager, which the Proposal's JSON doesn't hold. Absent
 * for a refused call, and null without `LOUPE_ROOT` or where nothing at the root decides it.
 */
export type ProjectContext = ProposalProject & { packageManager?: PackageManagerName | null };

/** The package manager of the repo `withLoupe` exports under `next dev`. */
function packageManager(): PackageManagerName | null {
  const root = process.env.LOUPE_ROOT;
  return root ? detectPackageManager(root).name : null;
}

export async function readProjectContext(): Promise<ProjectContext> {
  // Nothing read for a call `server-guard.ts` refuses: the Proposal then says "unknown commit".
  if (await refusal()) return UNKNOWN_PROJECT;
  const [commit, status, remote, top] = await Promise.all([
    git(["rev-parse", "HEAD"]),
    // No optional locks: a click must never collide with the user's own `git commit`.
    git(["--no-optional-locks", "status", "--porcelain"]),
    git(["config", "--get", "remote.origin.url"]),
    git(["rev-parse", "--show-toplevel"]),
  ]);
  return {
    repo: repoName(remote, top),
    commit,
    dirty: status === null ? null : status !== "",
    playgroundVersion: loupeVersion(),
    install: install(),
    packageManager: packageManager(),
  };
}
