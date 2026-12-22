import { type Answers, readAnswer } from "./answer-flags.js";
import { checkCompatibility } from "./compat/check.js";
import { checkFailed, checkRefusedAtFlags, checkResult } from "./compat/check-result.js";
import type { BuildRunner } from "./doctor/build.js";
import { doctorUsage, parseDoctorArgs, runDoctor } from "./doctor/command.js";
import { generateUsage, parseGenerateArgs, runGenerate } from "./generate/command.js";
import { initUsage, parseInitArgs, runInit } from "./init/command.js";
import { locateUsage, parseLocateArgs, runLocate } from "./locate/command.js";
import { metaUsage, parseMetaArgs, runMeta, summarise } from "./meta/command.js";
import { parseRemoveArgs, removeUsage, runRemove } from "./remove/command.js";
import { resultText } from "./result.js";
import { version } from "./version.js";

export type Io = {
  out: (line: string) => void;
  err: (line: string) => void;
  /** Asks a question and resolves to the answer; "" when nobody answers. */
  ask?: (question: string) => Promise<string>;
  cwd?: string;
  /** The Node that runs the dev server; the one running this CLI by default. */
  nodeVersion?: string;
  /** Runs `pnpm install` for `loupe remove`; the real one by default. */
  install?: (root: string) => number;
  /** Runs `next build` for `loupe doctor --build`; the real one by default. */
  build?: BuildRunner;
  /** Everything piped to standard input, for `loupe locate`; absent when nothing is piped. */
  read?: (limit?: number) => Promise<string>;
};

const usage = `Usage: loupe <command>

Commands:
  check [--json]       Check this repo against Loupe's compatibility statement
  doctor [--build]     Check an install and write nothing; --build also scans a production build
  generate [--check]   Write Adapters, meta/ and adapt-list.json into the Product layer
  init [--adopt]       Install Loupe into an app: the Product layer and four edits, recorded in a ledger
  locate [--check]     Find each call site a copied Proposal names, and whether its changes are in the code
  remove               Undo loupe init, never overwriting a hand edit
  meta                 Read prop metadata from the TypeScript checker and cva (headless)

check and init take an answer as a flag instead of asking:
  --app <dir>                the app to install into
  --design-system <dir>      the design system to cover
  --accept-untested <items>  the untested items you say yes to, by key, comma-separated
check --json writes one Result (result.schema.json) to standard output and its lines to
standard error, and never asks: a question nobody answered comes back in the Result.

Example:
  loupe check --json --app apps/web --accept-untested runtime,bundler

Options:
  -v, --version  Print the installed Loupe version`;

/** `loupe check`'s options: the answer flags, and `--json`. */
function parseCheckArgs(args: readonly string[]): (Answers & { json: boolean }) | { refused: string[] } {
  const options: Answers & { json: boolean } = { json: false };
  for (let i = 0; i < args.length; ) {
    const arg = args[i] ?? "";
    if (arg === "--json") {
      options.json = true;
      i += 1;
      continue;
    }
    const taken = readAnswer(args, i, options);
    if (typeof taken === "string") return { refused: [taken] };
    if (taken === 0) return { refused: [`Unknown option: ${arg}`, usage] };
    i += taken;
  }
  return options;
}

async function check(args: readonly string[], io: Io): Promise<number> {
  const options = parseCheckArgs(args);
  if ("refused" in options) {
    for (const line of options.refused) io.err(line);
    // Refused before `--json` was reached, it is still asked for wherever it stands.
    if (args.includes("--json")) io.out(resultText(checkRefusedAtFlags(version)));
    return 1;
  }
  // With `--json`, standard output carries the Result alone: every line the check prints goes to standard error.
  const { json } = options;
  const checked = () =>
    checkCompatibility({
      cwd: io.cwd ?? process.cwd(),
      app: options.app,
      designSystem: options.designSystem,
      acceptUntested: options.acceptUntested,
      asks: !json,
      mode: "full",
      nodeVersion: io.nodeVersion ?? process.versions.node,
      io: { out: json ? io.err : io.out, err: io.err, ask: io.ask ?? (async () => "") },
    });
  if (!json) return (await checked()).ok ? 0 : 1;
  // An error nobody expected still leaves one Result. Its message goes where the bin would print it, once: caught
  // here, it never reaches the bin.
  try {
    const result = await checked();
    io.out(resultText(checkResult(result, version)));
    return result.ok ? 0 : 1;
  } catch (error) {
    io.err(errorText(error));
    io.out(resultText(checkFailed(version)));
    return 1;
  }
}

/** How the CLI prints an error it didn't expect: its message alone. */
export function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export async function run(argv: readonly string[], io: Io): Promise<number> {
  const [first, ...rest] = argv;

  if (first === undefined || first === "-h" || first === "--help") {
    io.out(usage);
    return 0;
  }

  if (first === "-v" || first === "--version") {
    io.out(version);
    return 0;
  }

  if (first === "check") return check(rest, io);

  if (first === "generate") {
    const options = parseGenerateArgs(rest);
    if (typeof options === "string") {
      io.err(options);
      io.err(generateUsage);
      return 1;
    }
    if (options.help) {
      io.out(generateUsage);
      return 0;
    }
    try {
      const result = runGenerate(options, io.cwd ?? process.cwd());
      for (const line of result.lines) (result.ok ? io.out : io.err)(line);
      return result.ok ? 0 : 1;
    } catch (error) {
      io.err(error instanceof Error ? error.message : String(error));
      return 1;
    }
  }

  if (first === "init") {
    const options = parseInitArgs(rest);
    if (typeof options === "string") {
      io.err(options);
      io.err(initUsage);
      return 1;
    }
    if (options.help) {
      io.out(initUsage);
      return 0;
    }
    return runInit(options, {
      out: io.out,
      err: io.err,
      ask: io.ask ?? (async () => ""),
      cwd: io.cwd ?? process.cwd(),
      nodeVersion: io.nodeVersion ?? process.versions.node,
    });
  }

  if (first === "remove") {
    const options = parseRemoveArgs(rest);
    if (typeof options === "string") {
      io.err(options);
      io.err(removeUsage);
      return 1;
    }
    if (options.help) {
      io.out(removeUsage);
      return 0;
    }
    return runRemove(options, { out: io.out, err: io.err, cwd: io.cwd ?? process.cwd(), install: io.install });
  }

  if (first === "doctor") {
    const options = parseDoctorArgs(rest);
    if (typeof options === "string") {
      io.err(options);
      io.err(doctorUsage);
      return 1;
    }
    if (options.help) {
      io.out(doctorUsage);
      return 0;
    }
    return runDoctor(options, {
      out: io.out,
      err: io.err,
      cwd: io.cwd ?? process.cwd(),
      nodeVersion: io.nodeVersion ?? process.versions.node,
      build: io.build,
    });
  }

  if (first === "locate") {
    const options = parseLocateArgs(rest);
    if (typeof options === "string") {
      io.err(options);
      io.err(locateUsage);
      return 1;
    }
    if (options.help) {
      io.out(locateUsage);
      return 0;
    }
    return runLocate(options, { out: io.out, err: io.err, cwd: io.cwd ?? process.cwd(), read: io.read });
  }

  if (first === "meta") {
    const options = parseMetaArgs(rest);
    if (typeof options === "string") {
      io.err(options);
      io.err(metaUsage);
      return 1;
    }
    try {
      for (const line of summarise(runMeta(options))) io.out(line);
      return 0;
    } catch (error) {
      io.err(error instanceof Error ? error.message : String(error));
      return 1;
    }
  }

  io.err(`Unknown command: ${first}`);
  io.err(usage);
  return 1;
}
