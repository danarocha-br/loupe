// The Result (ADR 0014): what `check`, `init`, `doctor` and `remove` return as data when run with `--json`.
// Standard output then carries this one JSON document and nothing else; the lines the command prints go to
// standard error, unchanged. A command builds its Result from what it decided, never from what it printed.
//
// One shape for the four commands: the format version, the Loupe version, the command, an outcome (one of eight
// words), the questions still open, the next steps, and the command's own details. `result.schema.json`, shipped
// beside `proposal.schema.json`, is the contract a caller reads; `result.test.ts` holds this type and the schema
// together. An additive change (a new detail field, a new reason word) keeps the format version.
//
// Every string is a JSON value, so nothing read from the repo can write a line of the document. Paths are relative
// to the repo root, with forward slashes.

import type { Grade, Item } from "./compat/statement.js";

export const RESULT_FORMAT_VERSION = 1;

/** The commands that return a Result. `generate`'s is inside `init`'s; `locate` waits for `/loupe:apply`. */
export const COMMANDS = ["check", "init", "doctor", "remove"] as const;
export type ResultCommand = (typeof COMMANDS)[number];

/**
 * - `ok`: done, healthy, works here, removed, or nothing to do. Warnings are details.
 * - `needs-answer`: a question is open; nothing was written.
 * - `unsupported`: the check found something Loupe can't install on.
 * - `refused`: nothing was written; `reason` says why.
 * - `manual-step`: `init` needs a hand edit, then `init --adopt`.
 * - `needs-attention`: something was left as is (drift in `init`, problems in `doctor`, files `remove` kept).
 * - `generate-failed`: `init` wrote its part and stopped at `generate`; a rerun picks up.
 * - `failed`: the command stopped on an error it didn't expect, whose message is on standard error. It doesn't say
 *   what was written, so `details` is null: look at the repo before you rerun.
 */
export const OUTCOMES = [
  "ok",
  "needs-answer",
  "unsupported",
  "refused",
  "manual-step",
  "needs-attention",
  "generate-failed",
  "failed",
] as const;
export type Outcome = (typeof OUTCOMES)[number];

/**
 * Why a command refused, with outcome `refused` only:
 * - `uncommitted-files`: a file the command would write has uncommitted changes.
 * - `unusable-ledger`: the ledger can't be read, or isn't one Loupe wrote.
 * - `other-version`: the ledger was written by another Loupe version than this one.
 * - `bad-flag`: a flag is unknown, has no value, or names nothing here.
 */
export const REASONS = ["uncommitted-files", "unusable-ledger", "other-version", "bad-flag"] as const;
export type Reason = (typeof REASONS)[number];

/** Each open question, and the flag that answers it. */
export const QUESTION_FLAGS = {
  /** The app to install into: one option's value. */
  app: "--app",
  /** The design system to cover: one option's value. */
  "design-system": "--design-system",
  /** Untested items: every option's value, comma-separated. The yes names what was seen, so each needs naming. */
  untested: "--accept-untested",
} as const;
export type QuestionId = keyof typeof QUESTION_FLAGS;

export type QuestionOption = {
  /** What the flag takes: a folder for the app or the design system, an item's key for an untested item. */
  value: string;
  /** How the command names it to a person. */
  label: string;
  /** The app that uses the design system most, as the printed list marks it; never set on another option. */
  likeliest?: true;
};

export type Question = {
  [Id in QuestionId]: { id: Id; flag: (typeof QUESTION_FLAGS)[Id]; options: QuestionOption[] };
}[QuestionId];

/** The kinds of next step. A step is named, not spelled: the caller turns `install` into its package manager's command. */
export const STEP_KINDS = ["install", "loupe", "edit", "commit"] as const;

export type Step =
  /** Install the workspace's dependencies, with its own package manager. */
  | { kind: "install" }
  /** Run `loupe` with these arguments. */
  | { kind: "loupe"; args: string[] }
  /** Make this edit by hand: `snippet` is what goes into `file`. */
  | { kind: "edit"; file: string; snippet: string }
  /** Commit these files. */
  | { kind: "commit"; files: string[] };

type Common<C extends ResultCommand, D> = {
  formatVersion: typeof RESULT_FORMAT_VERSION;
  /** The Loupe that ran the command. */
  loupeVersion: string;
  command: C;
  /** Open questions; empty unless the outcome is `needs-answer`. */
  questions: Question[];
  /** What to do next, in order. */
  next: Step[];
  /** The command's own details; null when it stopped before it read the repo, and when it `failed`. */
  details: D | null;
};

/** `reason` comes with `refused`, and only with it; a `failed` Result says nothing of what was written. */
export type Result<C extends ResultCommand = ResultCommand, D = unknown> = Common<C, D> &
  (
    | { outcome: Exclude<Outcome, "refused" | "failed"> }
    | { outcome: "refused"; reason: Reason }
    | { outcome: "failed"; details: null }
  );

// ── check ────────────────────────────────────────────────────────────────────

/** One graded item, as the check found it. */
export type ResultItem = {
  key: Item["key"];
  grade: Grade;
  /** What was found, as the printed line names it. */
  label: string;
  /** The value the ledger records with a yes; a changed value asks again. */
  seen: string;
  /** Untested: one sentence of risk. Unsupported: what Loupe needs. */
  detail?: string;
  /** Unsupported only, when a fix exists. */
  fix?: string;
  /** Untested only: whether the ledger held a yes for exactly what was seen before this run. */
  acceptedBefore?: boolean;
};

export type CheckDetails = {
  /** The app checked; null while it is an open question. */
  app: string | null;
  /** The design system's folder; null while it is an open question, or when the app depends on none. */
  designSystem: string | null;
  /** Every item graded, in the order the check prints them; empty when it stopped before grading. */
  items: ResultItem[];
  /** The React that Next bundles; null when it wasn't found or nothing was graded. */
  react: string | null;
  /**
   * The files whose uncommitted changes would stop `loupe init` (without `--allow-dirty`), as far as the check got:
   * the root's alone until the app is known. Null outside a git repository, where `init` refuses whatever the files,
   * and when git couldn't list the changes: not known either way.
   */
  uncommitted: string[] | null;
  /** The files this run wrote: the ledger, when `--accept-untested` recorded a yes; otherwise none. */
  written: string[];
};

export type CheckResultData = Result<"check", CheckDetails>;

/** One Result, as standard output carries it. */
export function resultText(result: Result): string {
  return JSON.stringify(result, null, 2);
}
