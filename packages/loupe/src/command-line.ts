// The `loupe` command a person or an agent runs, as text, and the folder to run it from. The panel's notices,
// `loupe doctor`, `withLoupe` and the Proposal (ADR 0002) all print one, so they share this. It runs in the browser
// too, so it imports nothing from Node.
//
// A printed command is pasted into whatever shell is at hand, on this machine or, from a Proposal, on another, and the
// folder names in it come from the repository. No quoting is read alike by a POSIX shell, cmd.exe and PowerShell, so a
// command holds only arguments that all three read as they are. A folder whose name isn't one stays out of the
// command, and `from` says it in words.

import { APP_FOLDER, PRODUCT_LAYER } from "./names.js";
import type { Command, PackageManager } from "./package-manager/package-manager.js";
import { quotedLine } from "./proposal/strings.js";

/** Repo-relative POSIX paths: the app Loupe is installed in, and the Product layer. */
export type CommandPaths = { app: string; layer: string };

/** A `loupe` command as Loupe prints it. */
export type PrintedCommand = {
  /** The command, whose arguments every shell reads alike. */
  text: string;
  /**
   * Where to run it, as a sentence says it after "from": `REPO_ROOT`, or the app's folder by its name. When the command
   * can't print the Product layer's path, it also says what `<layer>` stands for there.
   */
  from: string;
};

export const REPO_ROOT = "the repo root";

/**
 * The repo's package manager running `loupe <sub>` in the app, such as `pnpm -C apps/app exec loupe <sub>`, with
 * `--out` only when the layer isn't where the command looks by itself. No `--root`: run from the app, the command finds
 * the workspace root itself. An app whose folder can't be printed is where the command is run from instead.
 */
export function loupeCommand(sub: string, paths: CommandPaths, packageManager: PackageManager): PrintedCommand {
  return printedCommand(sub, paths, (app, args) => commandText(packageManager.runBin(app || ".", "loupe", args)));
}

/**
 * The same with no package manager to name: `node` and the installed bin's own file, `bin` from the app, run from the
 * app's folder. `cd <app> && <bin>` isn't a command in all three: Windows PowerShell has no `&&`, and cmd.exe can't
 * start a program by a path written with `/`.
 */
export function installedBinCommand(sub: string, paths: CommandPaths, bin: string): PrintedCommand {
  return printedCommand(sub, paths, (_app, args) => argumentsText(["node", bin, ...args]), { namesApp: false });
}

/**
 * `run` writes the command that runs `loupe` with `args` in `app`, "" for the folder the command is run from. With no
 * `namesApp`, or an app that can't be printed, the command names no folder and `from` does.
 */
function printedCommand(sub: string, paths: CommandPaths, run: (app: string, args: string[]) => string, { namesApp = true } = {}): PrintedCommand {
  const app = clean(paths.app);
  const out = outPath(paths);
  const fromRoot = app === "" || (namesApp && isPrintable(app));
  const command = run(fromRoot ? app : "", [sub, ...(out !== null && isPrintable(out) ? ["--out", out] : [])]);
  const from = fromRoot ? REPO_ROOT : `the app's folder ${quotedLine(app)}`;
  if (out === null || isPrintable(out)) return { text: command, from };
  return { text: `${command} --out <layer>`, from: `${from} (<layer> is the path from the app's folder to ${quotedLine(clean(paths.layer))})` };
}

/** What `--out` is given, from the app; null where the command looks by itself: `packages/loupe`, and the folder of an app at the root (`layer-place.ts`). */
function outPath({ app, layer }: CommandPaths): string | null {
  const at = clean(layer);
  const found = at === PRODUCT_LAYER.path || (at === APP_FOLDER.path && clean(app) === "");
  return found ? null : relativePosix(app, layer) || ".";
}

/**
 * A `Command` of the Package manager as a person types it in the command's own folder. The folder isn't part of the
 * text; a sentence that prints one says where to run it. Throws for an argument that can't be printed: a caller with a
 * name from the repository goes through `loupeCommand`.
 */
export function commandText(command: Command): string {
  return argumentsText(command.argv);
}

/** The install as a sentence names it, also where there is no Package manager to name: that sentence can't be a command. */
export function installText(packageManager: PackageManager | null): string {
  return packageManager === null ? "your package manager's install" : commandText(packageManager.install());
}

// What a POSIX shell, cmd.exe and PowerShell all read as it is, bare or, for a space, in double quotes. Nothing else
// goes in the quotes: cmd.exe still reads `%` there, POSIX and PowerShell `$` and a backtick, and PowerShell drops the
// quotes of an argument with no space before a batch file, as npm and pnpm are on Windows, reads it again. Letters
// outside ASCII are out too: Windows can turn one into a quote or a `|` on its way to a program.
const PRINTABLE = /^[A-Za-z0-9._/@ -]*$/;
/** A first `@` is PowerShell's own. */
const BARE = /^(?!@)[A-Za-z0-9._/@-]+$/;

/** Whether a path can go in a printed command: a first `-` would be read as an option, quoted or not. */
function isPrintable(path: string): boolean {
  return PRINTABLE.test(path) && !path.startsWith("-");
}

function argumentsText(argv: readonly string[]): string {
  return argv
    .map((argument) => {
      if (!PRINTABLE.test(argument)) throw new Error(`An argument that shells read apart can't be printed in a command: ${quotedLine(argument)}`);
      return BARE.test(argument) ? argument : `"${argument}"`;
    })
    .join(" ");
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
