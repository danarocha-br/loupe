// What a test needs so that it means the same on Windows as on Unix: the CLI's tests' and the plugin's.

import { execFileSync } from "node:child_process";
import { readFileSync, rmSync } from "node:fs";
import path from "node:path";

export const windows = process.platform === "win32";

/** Whether `chmod` can take nothing away here: Windows has no permission bits, and the superuser passes them. */
export const unsealable = windows || process.getuid?.() === 0;

/**
 * Removes a test's scratch folder. Windows holds a program's file for a moment after it ran, so removing a folder
 * that holds one can fail with EBUSY: it is tried again, waiting longer each time.
 */
export const removeScratch = (dir) => rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });

/** `env` with no PATH, under any name it goes by: Windows writes it `Path`, and takes only one of two. */
export const withoutPath = (env) => Object.fromEntries(Object.entries(env).filter(([key]) => key.toUpperCase() !== "PATH"));

/** `file` written with `/`, as Loupe prints a path and records it. */
export const posix = (file) => file.split(path.sep).join("/");

/**
 * The text of one of Loupe's own files, with LF line breaks: git's default on Windows checks them out with CRLF, and a
 * test that reads one for what it says is not about its line breaks.
 */
export const readLf = (file) => readFileSync(file, "utf8").replace(/\r\n/g, "\n");

/** A POSIX shell, to split a command as a shell would: `/bin/sh`, or on Windows the one Git comes with. */
export function posixShell() {
  if (!windows) return "/bin/sh";
  const core = execFileSync("git", ["--exec-path"], { encoding: "utf8" }).trim();
  return path.resolve(core, "../../../bin/sh.exe");
}
