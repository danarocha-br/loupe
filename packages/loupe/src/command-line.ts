// The `loupe` command a person or an agent runs from the repo root, as text. The
// panel's notices, `loupe doctor` and the Proposal (ADR 0002) all print one, so
// they share this. It runs in the browser too, so it imports nothing from Node.

import { PRODUCT_LAYER } from "./names.js";
import type { Command, PackageManager } from "./package-manager/package-manager.js";

/** Repo-relative POSIX paths: the app Loupe is installed in, and the Product layer. */
export type CommandPaths = { app: string; layer: string };

/**
 * The repo's package manager running `loupe <sub>` in the app, such as `pnpm -C apps/app exec loupe <sub>`, with
 * `--out` only when the layer isn't the default `packages/loupe`. No `--root`: run from the app, the command finds
 * the workspace root itself.
 */
export function loupeCommand(sub: string, { app, layer }: CommandPaths, packageManager: PackageManager): string {
  const out = clean(layer) === PRODUCT_LAYER.path ? [] : ["--out", relativePosix(app, layer) || "."];
  return commandText(packageManager.runBin(clean(app) || ".", "loupe", [sub, ...out]));
}

/**
 * A `Command` of the Package manager as a person types it in the command's own folder: each argument quoted for the
 * shell where it needs it. The folder isn't part of the text; a sentence that prints one says where to run it.
 */
export function commandText(command: Command): string {
  return command.argv.map(quoteForShell).join(" ");
}

/** As it is when the shell reads it back unchanged, else in single quotes, a `'` inside written `'\''`. */
export function quoteForShell(file: string): string {
  return /^[A-Za-z0-9._/@-]+$/.test(file) ? file : `'${file.replaceAll("'", `'\\''`)}'`;
}

function segments(file: string): string[] {
  return file.split("/").filter((part) => part !== "" && part !== ".");
}

function clean(file: string): string {
  return segments(file).join("/");
}

/** `path.posix.relative` for two repo-relative paths. */
export function relativePosix(from: string, to: string): string {
  const a = segments(from);
  const b = segments(to);
  let shared = 0;
  while (shared < a.length && shared < b.length && a[shared] === b[shared]) shared++;
  return [...a.slice(shared).map(() => ".."), ...b.slice(shared)].join("/");
}
