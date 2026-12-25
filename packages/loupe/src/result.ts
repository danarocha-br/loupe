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
import type { PackageManager } from "./package-manager/package-manager.js";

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
 * - `other-version`: the ledger, or the app's pin, names another Loupe version than this one.
 * - `bad-flag`: a flag is unknown, has no value, or names nothing here.
 * - `outside-git`: the repo isn't in a git repository, and `init` and `remove` edit only files git can restore.
 * - `outside-repo`: the app, or a file the command would edit, leads out of the repo.
 * - `not-installed`: `doctor` found no install recorded in the ledger.
 */
export const REASONS = [
  "uncommitted-files",
  "unusable-ledger",
  "other-version",
  "bad-flag",
  "outside-git",
  "outside-repo",
  "not-installed",
] as const;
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

/**
 * The kinds of next step. A step is named, and `install` also carries its command (ADR 0015, amending ADR 0014): the
 * CLI knows the repo's package manager, so a caller runs what the step says and never names one.
 */
export const STEP_KINDS = ["install", "loupe", "edit", "commit"] as const;

export type Step =
  /**
   * Install the repo's dependencies: run `argv`, the program and then its arguments, in `cwd`. The Package manager's
   * `Command`, flat on the step as every step's fields are. The format has both optional (`result.schema.json`):
   * a Loupe too old to carry the command wrote the step without them, and installs only with pnpm, so there it is
   * `pnpm install` at the root.
   */
  | ({ kind: "install" } & InstallCommand)
  /** Run `loupe` with these arguments. */
  | { kind: "loupe"; args: string[] }
  /** Make this edit by hand: `snippet` says what to change in `file`, with the code to put there. */
  | { kind: "edit"; file: string; snippet: string }
  /** Commit these files. */
  | { kind: "commit"; files: string[] };

/** A command that installs: the program and then its arguments, and the folder to run it in, from the repo root. */
export type InstallCommand = { argv: string[]; cwd: string };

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
  /**
   * What installs this repo's dependencies, whether or not a step in `next` asks for it: the same command an `install`
   * step carries, for a caller that changed a `package.json` itself. Absent when the command stopped before it read the
   * repo, when it `failed`, and where the repo has no Package manager (ADR 0015).
   */
  installCommand?: InstallCommand;
  /**
   * Never set here. The Installer plugin's runner sets it on the Result it writes for a Loupe older than the first
   * release with `--json`, whose outcome it reads from the exit code.
   */
  olderCopy?: true;
};

/** `reason` comes with `refused`, and only with it; a `failed` Result says nothing of what was written. */
export type Result<C extends ResultCommand = ResultCommand, D = unknown> = Common<C, D> &
  (
    | { outcome: Exclude<Outcome, "refused" | "failed"> }
    | { outcome: "refused"; reason: Reason }
    | { outcome: "failed"; details: null }
  );

/**
 * The install a caller runs in this repo: the one that may rewrite the lockfile. Every one follows a change to a
 * `package.json`, or packages that don't resolve, and a caller runs the command as it is; the plain install would
 * refuse that change under CI, where pnpm freezes the lockfile.
 */
function installCommand(packageManager: Pick<PackageManager, "install">): InstallCommand {
  const { argv, cwd } = packageManager.install({ rewritesLockfile: true });
  return { argv, cwd };
}

/** The step that installs, carrying the command of the Package manager that acts in this repo. */
export function installStep(packageManager: Pick<PackageManager, "install">): Step {
  return { kind: "install", ...installCommand(packageManager) };
}

/** What a command decided, short of a failure: an outcome, and its reason when it refused. */
export type Verdict = { outcome: Exclude<Outcome, "refused" | "failed"> } | { outcome: "refused"; reason: Reason };

/** The verdict of a command that refused, for `reason`. */
export const refusedFor = (reason: Reason): Verdict => ({ outcome: "refused", reason });

/** How one run of a command ended: its exit code, and its Result, built only when `--json` asks for it. */
export type CommandRun<R extends Result> = { code: number; result: () => R };

/** A Result, its fields in the order the schema lists them. */
export function assemble<C extends ResultCommand, D>(
  command: C,
  version: string,
  verdict: Verdict,
  questions: Question[],
  next: Step[],
  details: D | null,
  /** The repo's, for `installCommand`; null where it has none, and left out where the repo wasn't read. */
  packageManager: Pick<PackageManager, "install"> | null = null,
): Result<C, D> {
  const head = { formatVersion: RESULT_FORMAT_VERSION, loupeVersion: version, command } as const;
  const tail = { questions, next, details, ...(packageManager ? { installCommand: installCommand(packageManager) } : {}) };
  return verdict.outcome === "refused"
    ? { ...head, outcome: "refused", reason: verdict.reason, ...tail }
    : { ...head, outcome: verdict.outcome, ...tail };
}

/** An error `command` didn't expect: its message is on standard error, and nothing is said of what was written. */
export function failedResult<C extends ResultCommand>(command: C, version: string): Result<C, never> {
  return { formatVersion: RESULT_FORMAT_VERSION, loupeVersion: version, command, outcome: "failed", questions: [], next: [], details: null };
}

/** A flag the command couldn't read: refused before it looked at the repo. */
export function refusedAtFlags<C extends ResultCommand>(command: C, version: string): Result<C, never> {
  return assemble(command, version, { outcome: "refused", reason: "bad-flag" }, [], [], null);
}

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

// ── init ─────────────────────────────────────────────────────────────────────

/** An install moving from the Loupe version the ledger records to the one that ran. */
export type InitUpgrade = {
  from: string;
  to: string;
  /** Whether the ledger now records `to`: false while an item is left as is, or a manual step waits. */
  finished: boolean;
};

/** What `generate` did at the end of `init`, its paths from the repo root. */
export type InitGenerate = {
  /** Whether it finished: false when it refused a file, or stopped on an error. */
  ok: boolean;
  /** The files it wrote or deleted. */
  changed: string[];
  /** The files it refused to overwrite: edited by hand, or without its header. */
  refused: string[];
};

export type InitDetails = {
  /** The app installed into ("." for the root); null while it is an open question. */
  app: string | null;
  /** The design system's folder; null while it is an open question, or before the check settled it. */
  designSystem: string | null;
  /** Every item the check graded, as `check` names them; empty when init stopped before grading. */
  items: ResultItem[];
  /** The Loupe version the ledger recorded before this run; null for a first install, or when the ledger wasn't read. */
  ledgerVersion: string | null;
  /** The upgrade this run made or began; null when it isn't one. */
  upgrade: InitUpgrade | null;
  /**
   * The files init guards that had uncommitted changes in this run: what stopped it (`uncommitted-files`), or what
   * `--allow-dirty` let through. Null outside a git repository.
   */
  uncommitted: string[] | null;
  /** The files init itself wrote in this run, sorted; `generate`'s are in `generate`. */
  written: string[];
  /** The files init left as they are: changed by hand since it wrote them, or not its own. */
  leftAsIs: string[];
  /** `generate`'s part; null when init stopped before it. */
  generate: InitGenerate | null;
};

export type InitResultData = Result<"init", InitDetails>;

// ── doctor ───────────────────────────────────────────────────────────────────

/** Where `doctor` found something, in the order it checks. */
export const DOCTOR_AREAS = ["check", "versions", "touch-points", "product-layer", "resolution", "build"] as const;
export type DoctorArea = (typeof DOCTOR_AREAS)[number];

/** One thing `doctor` found wrong, or warns about. */
export type DoctorFinding = {
  area: DoctorArea;
  /** What it found, in one line: the printed line without its mark, or for the check, a line of its own. */
  text: string;
};

export type DoctorDetails = {
  /** The app the ledger records ("." for the root); null when it records no install. */
  app: string | null;
  /** Every item the check graded, as `check` names them; empty when it stopped before grading. */
  items: ResultItem[];
  /** What needs attention, in the order it was found; empty when the install is healthy. */
  problems: DoctorFinding[];
  /** What doesn't stop the install from working, such as generated files out of date. */
  warnings: DoctorFinding[];
  /** Whether `--build` ran `next build` and scanned it. */
  build: boolean;
};

export type DoctorResultData = Result<"doctor", DoctorDetails>;

// ── remove ───────────────────────────────────────────────────────────────────

/** A file `remove` left as it is, and why. */
export type RemoveKept = { file: string; why: string };

export type RemoveDetails = {
  /** The app the ledger records ("." for the root); null when there is no ledger. */
  app: string | null;
  /** The touch points' files whose Loupe edit was taken out. */
  reverted: string[];
  /** The files deleted: the Product layer's, and the ledger once nothing is left. */
  deleted: string[];
  /** What was left as is: a hand edit, or a file Loupe can't tell it wrote. */
  kept: RemoveKept[];
  /** The install's exit status; null when it didn't run. */
  install: number | null;
  /**
   * The files remove would change that had uncommitted changes: what stopped it (`uncommitted-files`), or what
   * `--allow-dirty` let through. Null outside a git repository.
   */
  uncommitted: string[] | null;
};

export type RemoveResultData = Result<"remove", RemoveDetails>;

/** One Result, as standard output carries it. */
export function resultText(result: Result): string {
  return JSON.stringify(result, null, 2);
}
