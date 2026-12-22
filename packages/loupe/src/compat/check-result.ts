// `loupe check --json`'s Result (ADR 0014), built from what `checkCompatibility` decided: its verdict, the open
// question, the grades and whether it recorded a yes. Never from what it printed.

import { uncommittedGuarded } from "../dirty-tree.js";
import { protectedPaths } from "../init/guarded.js";
import { LEDGER_PATH } from "../init/ledger.js";
import {
  type CheckDetails,
  type CheckResultData,
  type Outcome,
  type Question,
  QUESTION_FLAGS,
  type Reason,
  RESULT_FORMAT_VERSION,
  type ResultItem,
  type Step,
} from "../result.js";
import { type CheckResult, likeliestApp, type OpenQuestion } from "./check.js";
import { setupFiles } from "./setup.js";

/** A Result of `check`, its fields in the order the schema lists them. */
function assemble(
  version: string,
  verdict: { outcome: Exclude<Outcome, "refused" | "failed"> } | { outcome: "refused"; reason: Reason },
  questions: Question[],
  next: Step[],
  details: CheckDetails | null,
): CheckResultData {
  const head = { formatVersion: RESULT_FORMAT_VERSION, loupeVersion: version, command: "check" } as const;
  const tail = { questions, next, details };
  return verdict.outcome === "refused"
    ? { ...head, outcome: "refused", reason: verdict.reason, ...tail }
    : { ...head, outcome: verdict.outcome, ...tail };
}

/** An error `check` didn't expect: its message is on standard error, and nothing is said of what was written. */
export function checkFailed(version: string): CheckResultData {
  return { formatVersion: RESULT_FORMAT_VERSION, loupeVersion: version, command: "check", outcome: "failed", questions: [], next: [], details: null };
}

/** A flag `check` couldn't read: refused before it looked at the repo. */
export function checkRefusedAtFlags(version: string): CheckResultData {
  return assemble(version, { outcome: "refused", reason: "bad-flag" }, [], [], null);
}

function question(open: OpenQuestion): Question {
  if (open.of === "app") {
    const marked = likeliestApp(open.candidates);
    return {
      id: "app",
      flag: QUESTION_FLAGS.app,
      options: open.candidates.map((a, i) => ({ value: a.dir, label: a.dir, ...(i === marked ? { likeliest: true as const } : {}) })),
    };
  }
  if (open.of === "designSystem") {
    return {
      id: "design-system",
      flag: QUESTION_FLAGS["design-system"],
      options: open.candidates.map((d) => ({ value: d.dir, label: d.name })),
    };
  }
  return { id: "untested", flag: QUESTION_FLAGS.untested, options: open.items.map((i) => ({ value: i.key, label: i.label })) };
}

function details(check: CheckResult, version: string): CheckDetails {
  const { graded } = check;
  const items = (graded?.items ?? []).map(({ key, grade, label, seen, detail, fix }): ResultItem => ({
    key,
    grade,
    label,
    seen,
    ...(detail === undefined ? {} : { detail }),
    ...(fix === undefined ? {} : { fix }),
    ...(grade === "untested" ? { acceptedBefore: graded?.acceptedBefore.has(key) ?? false } : {}),
  }));
  // What `init` would guard now: once the app is known, its own files too.
  const files = check.setup ?? setupFiles(check.root, check.app);
  return {
    app: check.app ?? null,
    designSystem: check.setup?.designSystem?.dir ?? null,
    items,
    react: graded?.react ?? null,
    uncommitted: uncommittedGuarded(check.root, protectedPaths(files, version)) ?? null,
    written: check.recorded ? [LEDGER_PATH] : [],
  };
}

/** What comes after a check that passed: commit what would stop `init`, then `init` with the same answers. */
function nextSteps(check: CheckResult, found: CheckDetails): Step[] {
  // Outside a git repository `init` refuses whatever is done first.
  if (found.uncommitted === null || check.app === undefined) return [];
  const commit: Step[] = found.uncommitted.length > 0 ? [{ kind: "commit", files: found.uncommitted }] : [];
  const args = ["init", "--app", check.app, ...(found.designSystem === null ? [] : ["--design-system", found.designSystem])];
  return [...commit, { kind: "loupe", args }];
}

/** The Result of one `check`. A check run with `--json` never asks, so it never ends on a no. */
export function checkResult(check: CheckResult, version: string): CheckResultData {
  const found = details(check, version);
  const { stopped } = check;
  if (check.ok) return assemble(version, { outcome: "ok" }, [], nextSteps(check, found), found);
  switch (stopped?.by) {
    case "question":
      return assemble(version, { outcome: "needs-answer" }, [question(stopped.question)], [], found);
    case "unsupported":
      return assemble(version, { outcome: "unsupported" }, [], [], found);
    case "bad-flag":
    case "unusable-ledger":
      return assemble(version, { outcome: "refused", reason: stopped.by }, [], [], found);
    default:
      // `declined` and nothing else: a check run with `--json` never asks, and has no caller's say to go on.
      throw new Error("loupe check --json stopped without a reason it can return.");
  }
}
