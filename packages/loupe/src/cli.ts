import { type Answers, readAnswer } from "./answer-flags.js";
import { checkCompatibility } from "./compat/check.js";
import { checkResult } from "./compat/check-result.js";
import { packageManagerAt, repoRootOrHere } from "./compat/repo.js";
import type { BuildRunner } from "./doctor/build.js";
import { doctorUsage, parseDoctorArgs, runDoctor } from "./doctor/command.js";
import { generateUsage, parseGenerateArgs, runGenerate } from "./generate/command.js";
import { initUsage, parseInitArgs, runInit } from "./init/command.js";
import { locateUsage, parseLocateArgs, runLocate } from "./locate/command.js";
import { metaUsage, parseMetaArgs, runMeta, summarise } from "./meta/command.js";
import { type LayerPlace, likelyPlace } from "./layer-place.js";
import { parseRemoveArgs, removeUsage, runRemove } from "./remove/command.js";
import { assemble, type CommandRun, failedResult, type Result, type ResultCommand, refusedAtFlags, resultText } from "./result.js";
import { blockForTerminal, lineForTerminal } from "./terminal.js";
import { version } from "./version.js";

export type Io = {
  out: (line: string) => void;
  err: (line: string) => void;
  /** Asks a question and resolves to the answer; "" when nobody answers. */
  ask?: (question: string) => Promise<string>;
  cwd?: string;
  /** The Node that runs the dev server; the one running this CLI by default. */
  nodeVersion?: string;
  /** Runs the package manager's install for `loupe remove`; the real one by default. With `json`, its output goes to standard error. */
  install?: (root: string, json: boolean) => number;
  /** Runs `next build` for `loupe doctor --build`; the real one by default. */
  build?: BuildRunner;
  /** Everything piped to standard input, for `loupe locate`; absent when nothing is piped. */
  read?: (limit?: number) => Promise<string>;
};

/**
 * `Io` as the commands print through it: `out`, `err` and `ask` each print one line, whatever is in it. Text laid out
 * over several lines goes through a block instead; what one holds from the checkout is escaped where it is built.
 */
type Printer = Io & { outBlock: (text: string) => void; errBlock: (text: string) => void };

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
check, init, doctor and remove take --json: one Result (result.schema.json) on standard
output, their lines on standard error, and no question asked: one nobody answered comes
back in the Result.

Example:
  loupe check --json --app apps/web --accept-untested runtime,bundler

Options:
  -v, --version  Print the installed Loupe version`;

const checkUsage = (place: LayerPlace) => `Usage: loupe check [options]

Checks this repo against Loupe's compatibility statement. The one thing it writes
is your yes to untested items, in ${place.ledger}.

Options:
  --app <dir>                the app to check (asked when there are several)
  --design-system <dir>      the design system to cover (asked when the app depends on several)
  --accept-untested <items>  say yes to these untested items, by key, comma-separated (runtime,bundler),
                             instead of being asked; one the list leaves out stops check
  --json                     write one Result (result.schema.json) to standard output, the lines to standard
                             error, and never ask: a question nobody answered comes back in the Result

Exit codes: 0 works here · 1 refused, declined or a question left open`;

type CheckArgs = Answers & { json: boolean; help?: boolean };

/** `loupe check`'s options: the answer flags, `--json` and `--help`. */
function parseCheckArgs(args: readonly string[]): CheckArgs | { refused: string; usage?: true } {
  const options: CheckArgs = { json: false };
  for (let i = 0; i < args.length; ) {
    const arg = args[i] ?? "";
    if (arg === "--json") {
      options.json = true;
      i += 1;
      continue;
    }
    if (arg === "-h" || arg === "--help") {
      options.help = true;
      i += 1;
      continue;
    }
    const taken = readAnswer(args, i, options);
    if (typeof taken === "string") return { refused: taken };
    if (taken === 0) return { refused: `Unknown option: ${arg}`, usage: true };
    i += taken;
  }
  return options;
}

/**
 * Runs `command`, given `out`, where its lines go: standard output, or with `--json` standard error, so that standard
 * output carries the Result alone. Under `--json`, an error nobody expected still leaves one Result, `failed`. Its
 * message goes where the bin would print it, once: caught here, it never reaches the bin.
 */
async function withResult(command: ResultCommand, json: boolean, io: Printer, go: (out: Io["out"]) => Promise<CommandRun<Result>>): Promise<number> {
  if (!json) return (await go(io.out)).code;
  try {
    const ran = await go(io.err);
    io.outBlock(resultText(ran.result()));
    return ran.code;
  } catch (error) {
    io.err(errorText(error));
    io.outBlock(resultText(failedResult(command, version)));
    return 1;
  }
}

/** Flags a command couldn't read: said, with its usage if given, and with `--json` wherever it stands, a `refused` Result. */
function refusedFlags(command: ResultCommand, args: readonly string[], why: string, text: string | undefined, io: Printer): number {
  io.err(why);
  if (text !== undefined) io.errBlock(text);
  // Refused before `--json` was reached, it is still asked for wherever it stands.
  if (args.includes("--json")) io.outBlock(resultText(refusedAtFlags(command, version)));
  return 1;
}

/** `--help`: the usage, and with `--json` on standard error, beside an `ok` Result that read nothing. */
function help(command: ResultCommand, json: boolean, text: string, io: Printer): number {
  if (!json) {
    io.outBlock(text);
    return 0;
  }
  io.errBlock(text);
  io.outBlock(resultText(assemble(command, version, { outcome: "ok" }, [], [], null)));
  return 0;
}

/** Where Loupe is, or would be, in the repo this runs in: a usage names it, so it is read when one is asked for. */
function placeHere(io: Io): LayerPlace {
  return likelyPlace(repoRootOrHere(io.cwd ?? process.cwd()));
}

async function check(args: readonly string[], io: Printer): Promise<number> {
  const options = parseCheckArgs(args);
  if ("refused" in options) return refusedFlags("check", args, options.refused, options.usage && checkUsage(placeHere(io)), io);
  const { json } = options;
  if (options.help) return help("check", json, checkUsage(placeHere(io)), io);
  return withResult("check", json, io, async (out) => {
    const checked = await checkCompatibility({
      cwd: io.cwd ?? process.cwd(),
      app: options.app,
      designSystem: options.designSystem,
      acceptUntested: options.acceptUntested,
      asks: !json,
      mode: "full",
      nodeVersion: io.nodeVersion ?? process.versions.node,
      io: { out, err: io.err, ask: io.ask ?? (async () => "") },
    });
    return { code: checked.ok ? 0 : 1, result: () => checkResult(checked, version) };
  });
}

/** With `--json` nothing reads standard input: a question would come back in the Result, never reach a prompt. */
const noAnswer = async () => "";

/** How the CLI prints an error it didn't expect: its message alone, which goes on one line, since any of it may be the checkout's. */
export function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** `io`, with every line, question and block as a terminal can show it. */
function escaped(io: Io): Printer {
  const { out, err, ask } = io;
  return {
    ...io,
    out: (line) => out(lineForTerminal(line)),
    err: (line) => err(lineForTerminal(line)),
    ask: ask && ((question) => ask(lineForTerminal(question))),
    outBlock: (text) => out(blockForTerminal(text)),
    errBlock: (text) => err(blockForTerminal(text)),
  };
}

/** `run` as the bin runs it: an error nobody expected is printed, as every line is, and ends the run. */
export async function main(argv: readonly string[], io: Io): Promise<number> {
  try {
    return await run(argv, io);
  } catch (error) {
    escaped(io).err(errorText(error));
    return 1;
  }
}

/** One command. Whatever it prints is escaped, as a line or as a block (`terminal.ts`); an error it didn't expect is thrown. */
export async function run(argv: readonly string[], given: Io): Promise<number> {
  const io = escaped(given);
  const [first, ...rest] = argv;

  if (first === undefined || first === "-h" || first === "--help") {
    io.outBlock(usage);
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
      io.errBlock(generateUsage(placeHere(io)));
      return 1;
    }
    if (options.help) {
      io.outBlock(generateUsage(placeHere(io)));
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
    if (typeof options === "string") return refusedFlags("init", rest, options, initUsage(placeHere(io)), io);
    if (options.help) return help("init", options.json, initUsage(placeHere(io)), io);
    return withResult("init", options.json, io, (out) =>
      runInit(options, {
        out,
        err: io.err,
        ask: options.json ? noAnswer : (io.ask ?? noAnswer),
        cwd: io.cwd ?? process.cwd(),
        nodeVersion: io.nodeVersion ?? process.versions.node,
      }),
    );
  }

  if (first === "remove") {
    const options = parseRemoveArgs(rest);
    // The usage names the install `remove` runs here, so it is read from the repo when asked for.
    const text = () => removeUsage(packageManagerAt(repoRootOrHere(io.cwd ?? process.cwd())), placeHere(io));
    if (typeof options === "string") return refusedFlags("remove", rest, options, text(), io);
    if (options.help) return help("remove", options.json, text(), io);
    return withResult("remove", options.json, io, (out) =>
      runRemove(options, { out, err: io.err, cwd: io.cwd ?? process.cwd(), install: io.install }),
    );
  }

  if (first === "doctor") {
    const options = parseDoctorArgs(rest);
    if (typeof options === "string") return refusedFlags("doctor", rest, options, doctorUsage(placeHere(io)), io);
    if (options.help) return help("doctor", options.json, doctorUsage(placeHere(io)), io);
    return withResult("doctor", options.json, io, (out) =>
      runDoctor(options, {
        out,
        err: io.err,
        cwd: io.cwd ?? process.cwd(),
        nodeVersion: io.nodeVersion ?? process.versions.node,
        build: io.build,
      }),
    );
  }

  if (first === "locate") {
    const options = parseLocateArgs(rest);
    if (typeof options === "string") {
      io.err(options);
      io.errBlock(locateUsage(placeHere(io)));
      return 1;
    }
    if (options.help) {
      io.outBlock(locateUsage(placeHere(io)));
      return 0;
    }
    return runLocate(options, { out: io.out, err: io.err, cwd: io.cwd ?? process.cwd(), read: io.read });
  }

  if (first === "meta") {
    const options = parseMetaArgs(rest);
    if (typeof options === "string") {
      io.err(options);
      io.errBlock(metaUsage);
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
  io.errBlock(usage);
  return 1;
}
