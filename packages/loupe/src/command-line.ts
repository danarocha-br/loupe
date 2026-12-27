// The `loupe` command a person or an agent runs from the repo root, as text. The
// panel's notices, `loupe doctor` and the Proposal (ADR 0002) all print one, so
// they share this. It runs in the browser too, so it imports nothing from Node.

import { APP_FOLDER, PRODUCT_LAYER } from "./names.js";
import type { Command, PackageManager } from "./package-manager/package-manager.js";

/** Repo-relative POSIX paths: the app Loupe is installed in, and the Product layer. */
export type CommandPaths = { app: string; layer: string };

/**
 * The repo's package manager running `loupe <sub>` in the app, such as `pnpm -C apps/app exec loupe <sub>`, with
 * `--out` only when the layer isn't where the command looks by itself. No `--root`: run from the app, the command finds
 * the workspace root itself.
 */
export function loupeCommand(sub: string, paths: CommandPaths, packageManager: PackageManager): string {
  return commandText(packageManager.runBin(clean(paths.app) || ".", "loupe", [sub, ...outFlag(paths)]));
}

/** The same with no package manager to name: from the repo root, into the app, and the bin at `bin` from there. */
export function installedBinCommand(sub: string, paths: CommandPaths, bin: string): string {
  const run = [bin.startsWith(".") ? bin : `./${bin}`, sub, ...outFlag(paths)].map(quoteForShell).join(" ");
  const app = clean(paths.app);
  return app === "" ? run : `cd ${quoteForShell(app)} && ${run}`;
}

/** The command looks in `packages/loupe`, and in the folder of an app at the root (`layer-place.ts`). */
function outFlag({ app, layer }: CommandPaths): string[] {
  const at = clean(layer);
  const found = at === PRODUCT_LAYER.path || (at === APP_FOLDER.path && clean(app) === "");
  return found ? [] : ["--out", relativePosix(app, layer) || "."];
}

/**
 * A `Command` of the Package manager as a person types it in the command's own folder: each argument quoted for the
 * shell where it needs it. The folder isn't part of the text; a sentence that prints one says where to run it.
 */
export function commandText(command: Command): string {
  return command.argv.map(quoteForShell).join(" ");
}

/** The install as a sentence names it, also where there is no Package manager to name: that sentence can't be a command. */
export function installText(packageManager: PackageManager | null): string {
  return packageManager === null ? "your package manager's install" : commandText(packageManager.install());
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
