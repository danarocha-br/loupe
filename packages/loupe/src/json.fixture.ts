// `--json` through the CLI's own `run` (ADR 0014), for `check`, `init`, `doctor` and `remove`. Each run with `--json`
// puts one Result on standard output, which must parse and pass `result.schema.json`, and on standard error exactly
// the lines the same run prints without it, answering nothing. With `--json` nothing is asked.

import { expect } from "vitest";
import { errorText, run } from "./cli.js";
import type { BuildRunner } from "./doctor/build.js";
import type { CheckResultData, DoctorResultData, InitResultData, RemoveResultData, ResultCommand } from "./result.js";
import { resultSchema } from "./result.fixture.js";
import { version } from "./version.js";

const validate = resultSchema();

/** `printed` is every line in the order it came, whichever stream it went to. */
export type Run = { code: number; out: string[]; err: string[]; printed: string[]; questions: string[] };

export type RunOptions = {
  /** Answers to the questions it asks, in order; "" once they run out. */
  answers?: string[];
  /** Stands in for `pnpm install` during `loupe remove`. */
  install?: (root: string, json: boolean) => number;
  /** Stands in for `next build` during `loupe doctor --build`. */
  build?: BuildRunner;
  /** Runs on each line printed, on either stream, before the run goes on: a change to the repo mid-run. */
  onLine?: (line: string) => void;
};

/** `loupe <argv>` at `root`, with what went to each stream and every question it asked. */
export async function loupe(root: string, argv: readonly string[], options: RunOptions = {}): Promise<Run> {
  const out: string[] = [];
  const err: string[] = [];
  const printed: string[] = [];
  const questions: string[] = [];
  const answers = [...(options.answers ?? [])];
  const code = await run(argv, {
    out: (line) => {
      out.push(line);
      printed.push(line);
      options.onLine?.(line);
    },
    err: (line) => {
      err.push(line);
      printed.push(line);
      options.onLine?.(line);
    },
    ask: async (question) => {
      questions.push(question);
      return answers.shift() ?? "";
    },
    cwd: root,
    nodeVersion: "22.22.2",
    install: options.install,
    build: options.build,
  });
  return { code, out, err, printed, questions };
}

type ResultOf = { check: CheckResultData; init: InitResultData; doctor: DoctorResultData; remove: RemoveResultData };

/** The lines a run printed at `twin`, as they read at `root`: a line that names the repo's folder names it. */
const at = (lines: readonly string[], twin: string, root: string) => lines.map((line) => line.replaceAll(twin, root));

/** The one Result on standard output, which passed the schema, for `command`, run by this Loupe. */
function parsed<C extends ResultCommand>(command: C, json: Run): ResultOf[C] {
  expect(json.questions).toEqual([]);
  expect(json.out).toHaveLength(1);
  const result = JSON.parse(json.out[0] ?? "") as ResultOf[C];
  expect(validate(result), JSON.stringify(validate.errors)).toBe(true);
  expect(result).toMatchObject({ formatVersion: 1, loupeVersion: version, command });
  return result;
}

/**
 * `loupe <command> --json <argv>` at `root`: its Result, which passed the schema, and what it printed. Before it, at
 * `twin` (a copy of the repo, since a run may write) the same run without `--json`, answering nothing: standard error
 * must hold exactly its lines, in their order, and the exit code must be its own.
 */
export async function resultJson<C extends ResultCommand>(
  command: C,
  root: string,
  argv: readonly string[],
  twin: string,
  options: RunOptions = {},
): Promise<Run & { result: ResultOf[C]; text: string }> {
  const plain = await loupe(twin, [command, ...argv], options);
  // Whatever it would be asked, nobody answers.
  const json = await loupe(root, [command, "--json", ...argv], { ...options, answers: ["1", "yes"] });
  const result = parsed(command, json);
  expect(json.err).toEqual(at(plain.printed, twin, root));
  expect(json.code).toBe(plain.code);
  return { ...json, result, text: json.err.join("\n") };
}

/**
 * `loupe <command> <argv>` stopping on an error it didn't expect: without `--json` at `twin` it throws, as before, and
 * the bin prints its message; with `--json` at `root`, one `failed` Result, the same lines, then the message once.
 */
export async function failedJson(command: ResultCommand, root: string, argv: readonly string[], twin: string, options: RunOptions = {}): Promise<Run> {
  const printed: string[] = [];
  const thrown = await run([command, ...argv], {
    out: (line) => printed.push(line),
    err: (line) => printed.push(line),
    cwd: twin,
    nodeVersion: "22.22.2",
    install: options.install,
    build: options.build,
  }).then(
    () => undefined,
    (error: unknown) => error,
  );
  expect(thrown).toBeInstanceOf(Error);

  const json = await loupe(root, [command, "--json", ...argv], options);
  expect(json.code).toBe(1);
  expect(parsed(command, json)).toEqual({
    formatVersion: 1,
    loupeVersion: version,
    command,
    outcome: "failed",
    questions: [],
    next: [],
    details: null,
  });
  // The same error, named in the repo --json ran in.
  expect(json.err).toEqual(at([...printed, errorText(thrown)], twin, root));
  return json;
}
