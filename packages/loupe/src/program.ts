// How Loupe starts another program. It runs git, npm and pnpm in the product's repository, and a bare name can be
// answered from there: Windows looks in the folder a program starts in before `PATH`, and any system does for a
// relative `PATH` entry. So each is run by its full path, found in `PATH`'s absolute folders, never one in the
// repository. The Installer plugin holds the same rule in `plugins/loupe/scripts/program.mjs`.

import { accessSync, constants, existsSync, realpathSync, statSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";

/** What to hand `spawn` or `execFile`: the two arguments and the options that go with them. */
export interface Launch {
  file: string;
  args: string[];
  options: { cwd: string; env: NodeJS.ProcessEnv; windowsVerbatimArguments?: true };
}

export interface LaunchOptions {
  env?: NodeJS.ProcessEnv;
  platform?: NodeJS.Platform;
  /** Folders beside `cwd` whose repositories no program is taken from, where the program runs somewhere else. */
  apart?: readonly string[];
}

/** Windows runs these through `cmd.exe`: Node starts no batch file by itself, and npm and pnpm are batch files. */
const BATCH = /\.(?:cmd|bat)$/i;

/** An argument `cmd.exe` reads as the text it is. */
const PLAIN = /^[A-Za-z0-9@._/=:+-]+$/;

/** Any reason a program isn't run, with the code Node gives one it can't find, so a caller that looks for ENOENT still does. */
const notRun = (message: string) => Object.assign(new Error(message), { code: "ENOENT" });

const real = (file: string): string => {
  try {
    return realpathSync.native(file);
  } catch {
    return path.resolve(file);
  }
};

function inside(file: string, folder: string): boolean {
  const relative = path.relative(folder, file);
  return relative !== ".." && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
}

/**
 * What marks a folder as part of the repository. Not `.git` alone: a copy without it, such as a ZIP, is still the
 * repository's own files, and npm and pnpm put each such folder's `node_modules/.bin` on `PATH`.
 */
const MARKS = [".git", "package.json", "pnpm-workspace.yaml"];

/**
 * `cwd` and every marked folder around it: a workspace's root, or the repository around a nested clone or a submodule,
 * can hold programs as well. A folder that is the home folder, or holds it, is left out: a home folder under git would
 * otherwise take every tool installed in it.
 */
function repositoryFolders(cwd: string): string[] {
  const from = real(cwd);
  const folders = [from];
  for (let dir = from; ; dir = path.dirname(dir)) {
    if (MARKS.some((mark) => existsSync(path.join(dir, mark)))) folders.push(dir);
    if (path.dirname(dir) === dir) break;
  }
  const home = real(homedir());
  return folders.filter((folder) => !inside(home, folder));
}

/** Whether `file`, any link resolved, is in one of the folders kept out. */
const out = (file: string, keptOut: readonly string[]) => keptOut.some((folder) => inside(real(file), folder));

/** The names `PATH` goes by in `env`. Windows reads them in any case, and Node takes the first in order. */
const pathNames = (env: NodeJS.ProcessEnv, windows: boolean) =>
  windows ? Object.keys(env).filter((name) => name.toUpperCase() === "PATH").sort() : "PATH" in env ? ["PATH"] : [];

/** Where Windows is installed, by `env`, in whatever case it writes the name. */
const systemRoot = (env: NodeJS.ProcessEnv) => env[Object.keys(env).find((name) => name.toUpperCase() === "SYSTEMROOT") ?? "SystemRoot"];

/** Absolute, and on a Windows disk with its drive or share: `\tools` is read from the current folder's drive. */
const rooted = (folder: string) => path.isAbsolute(folder) && (path.sep === "/" || /^(?:[A-Za-z]:|[\\/]{2})/.test(folder));

/** The folders of `PATH` a program may be taken from: the absolute ones, less those in the repository. */
function pathFolders(env: NodeJS.ProcessEnv, windows: boolean, keptOut: readonly string[]): string[] {
  const [name] = pathNames(env, windows);
  // With no PATH at all, where Node itself would look.
  const value = (name === undefined ? undefined : env[name]) ?? (windows ? "" : "/usr/bin:/bin");
  return value
    .split(windows ? ";" : ":")
    .map((folder) => (windows ? folder.replace(/^"|"$/g, "") : folder))
    .filter((folder) => rooted(folder) && !out(folder, keptOut));
}

/**
 * The environment a program gets: `env`, its `PATH` down to the absolute folders outside the repositories of the
 * folders named, so what it starts by a bare name in turn, as a shim does `node`, isn't theirs either; and on Windows
 * no search of the folder it runs in.
 */
export function childEnv(
  env: NodeJS.ProcessEnv = process.env,
  platform: NodeJS.Platform = process.platform,
  repositories: readonly string[] = [],
): NodeJS.ProcessEnv {
  const windows = platform === "win32";
  const child = { ...env };
  const names = pathNames(env, windows);
  // Never empty, and never unset: an empty `PATH` names the current folder, a shell given none goes by a list of its
  // own that can end in it, and on Windows Node hands a child with none its parent's.
  const system = windows ? path.join(systemRoot(env) ?? "C:\\Windows", "System32") : "/usr/bin:/bin";
  const folders = pathFolders(env, windows, repositories.flatMap(repositoryFolders)).join(windows ? ";" : ":") || system;
  for (const name of names.length > 0 ? names : [windows ? "Path" : "PATH"]) child[name] = folders;
  // For the programs it starts in turn: `cmd.exe` looks for a bare `node` in the current folder without it.
  if (windows) child.NoDefaultCurrentDirectoryInExePath = "1";
  return child;
}

function runs(file: string, windows: boolean): boolean {
  try {
    if (!statSync(file).isFile()) return false;
    if (!windows) accessSync(file, constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

function find(name: string, folders: readonly string[], keptOut: readonly string[], windows: boolean): string | undefined {
  // Only npm and pnpm are batch files. git's arguments, and a path to a script, are not all plain enough for `cmd.exe`.
  const scripts = name === "npm" || name === "pnpm" ? [".bat", ".cmd"] : [];
  const endings = windows ? [".com", ".exe", ...scripts] : [""];
  for (const folder of folders) {
    for (const ending of endings) {
      const file = path.join(folder, `${name}${ending}`);
      // A link out of another folder into the repository is the repository's program too.
      if (runs(file, windows) && !out(file, keptOut)) return file;
    }
  }
  return undefined;
}

/**
 * How to run `name` with `args` in `cwd`. Throws, with the code `ENOENT`, when no folder of `PATH` outside the
 * repository holds it, and never falls back to the bare name.
 */
export function launch(name: string, args: readonly string[], cwd: string, options: LaunchOptions = {}): Launch {
  const { env = process.env, platform = process.platform, apart = [] } = options;
  const windows = platform === "win32";
  const beside = [cwd, ...apart];
  const keptOut = beside.flatMap(repositoryFolders);
  const file = find(name, pathFolders(env, windows, keptOut), keptOut, windows);
  if (file === undefined) throw notRun(`spawn ${name} ENOENT: no folder on PATH outside this repository holds ${name}`);
  const child = childEnv(env, platform, beside);
  if (!windows || !BATCH.test(file)) return { file, args: [...args], options: { cwd, env: child } };

  // Inside quotes `cmd.exe` still reads `%NAME%`, and it starts in the Windows folder in place of a share.
  if (/["%]/.test(file) || !args.every((arg) => PLAIN.test(arg))) throw notRun(`${name} at ${file} can't be run through cmd.exe with these arguments`);
  if (/^[\\/]{2}/.test(cwd)) throw notRun(`${name} can't be run in a network folder: ${cwd}`);
  const root = systemRoot(child);
  if (root === undefined || !path.isAbsolute(root)) throw notRun(`${name} can't be run: SystemRoot doesn't say where cmd.exe is`);
  return {
    file: path.join(root, "System32", "cmd.exe"),
    // `/s` takes off the outer quotes and leaves the program's own, so a space in its path stays in the path.
    args: ["/d", "/v:off", "/s", "/c", `""${file}" ${args.join(" ")}"`],
    options: { cwd, env: child, windowsVerbatimArguments: true },
  };
}
