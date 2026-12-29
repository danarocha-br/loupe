// Stand-ins for the programs Loupe starts (git, npm, pnpm), and traps a test plants in a repository: the CLI's tests'
// and the plugin's. Each is a Node script, put where Loupe would look for the real program, so it runs on any system.

import { execFileSync } from "node:child_process";
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { windows } from "./any-system.mjs";

/** The first `name` in a folder of `PATH`, by its full path, to stand in front of. */
export function realProgram(name) {
  const file = (process.env.PATH ?? "")
    .split(path.delimiter)
    .map((folder) => path.join(folder, windows ? `${name}.exe` : name))
    .find((candidate) => existsSync(candidate));
  if (file === undefined) throw new Error(`no ${name} on PATH`);
  return file;
}

/** A `git` that does `before`, a script that may change its `args`, and then hands them to the real one. */
export function gitStandIn(dir, before) {
  return standIn(
    dir,
    "git",
    `let args = process.argv.slice(2);\n${before}\n` +
      `const out = require("node:child_process").spawnSync(${JSON.stringify(realProgram("git"))}, args, { stdio: "inherit" });\n` +
      `process.exit(out.status ?? 1);\n`,
  );
}

/**
 * Makes `dir/name` run `source`, a CommonJS script whose arguments are `process.argv.slice(2)`, and returns the file.
 * On Windows `git` is a `.exe`, since Loupe takes git only as a program of its own, never a batch file, and so is
 * `node`, since Node starts no batch file by a bare name; anything else is a `.cmd`, as npm and pnpm are, unless
 * `program` asks for a `.exe`: for a name that is only ever started as one, such as a script shell.
 */
export function standIn(dir, name, source, { program = false } = {}) {
  mkdirSync(dir, { recursive: true });
  const script = path.join(dir, `${name}.stand-in.cjs`);
  writeFileSync(script, source);
  if (!windows) {
    const file = path.join(dir, name);
    writeFileSync(file, `#!/bin/sh\nexec "${process.execPath}" "${script}" "$@"\n`);
    chmodSync(file, 0o755);
    return file;
  }
  if (program || name === "git" || name === "node") {
    const file = path.join(dir, `${name}.exe`);
    copyFileSync(launcher(), file);
    writeFileSync(path.join(dir, `${name}.stand-in.txt`), `${process.execPath}\n${script}\n`);
    return file;
  }
  const file = path.join(dir, `${name}.cmd`);
  writeFileSync(file, `@"${process.execPath}" "%~dp0${name}.stand-in.cjs" %*\r\n`);
  return file;
}

// Starts the Node and the script named beside it, with the arguments as it got them, still quoted as they were.
const LAUNCHER = `
using System;
using System.Diagnostics;
using System.IO;

static class StandIn {
  static int Main() {
    var self = Process.GetCurrentProcess().MainModule.FileName;
    var named = File.ReadAllLines(Path.ChangeExtension(self, ".stand-in.txt"));
    var line = Environment.CommandLine;
    var end = line.StartsWith("\\"") ? line.IndexOf('"', 1) + 1 : line.IndexOf(' ');
    var rest = end < 0 ? "" : line.Substring(end);
    var start = new ProcessStartInfo(named[0], "\\"" + named[1] + "\\"" + rest) { UseShellExecute = false };
    using (var child = Process.Start(start)) {
      child.WaitForExit();
      return child.ExitCode;
    }
  }
}
`;

let compiled;

/** The launcher, compiled once by the C# compiler that comes with Windows. */
function launcher() {
  if (compiled !== undefined) return compiled;
  const dir = mkdtempSync(path.join(tmpdir(), "loupe-launcher-"));
  process.on("exit", () => rmSync(dir, { recursive: true, force: true }));
  const source = path.join(dir, "stand-in.cs");
  writeFileSync(source, LAUNCHER);
  const csc = path.join(process.env.SystemRoot, "Microsoft.NET", "Framework64", "v4.0.30319", "csc.exe");
  execFileSync(csc, ["/nologo", `/out:${path.join(dir, "stand-in.exe")}`, source]);
  compiled = path.join(dir, "stand-in.exe");
  return compiled;
}
