// `loupe check --json`'s Result (ADR 0014), built from what `checkCompatibility` decided: its verdict, the open
// question, the grades and whether it recorded a yes. Never from what it printed.

import { uncommittedGuarded } from "../dirty-tree.js";
import { protectedPaths } from "../init/guarded.js";
import { likelyPlace } from "../layer-place.js";
import type { PackageManager } from "../package-manager/package-manager.js";
import {
  assemble,
  type CheckDetails,
  type CheckResultData,
  type Question,
  QUESTION_FLAGS,
  type ResultItem,
  type Step,
  type Verdict,
} from "../result.js";
import { type CheckResult, likeliestApp, type OpenQuestion } from "./check.js";
import { packageManagerAt } from "./repo.js";
import { setupFiles } from "./setup.js";

/** A question the check left open, as a Result names it: the flag that answers it, and its options. */
export function question(open: OpenQuestion): Question {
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

/** Every item the check graded, as a Result names them; empty when it stopped before grading. */
export function resultItems(check: Pick<CheckResult, "graded">): ResultItem[] {
  const { graded } = check;
  return (graded?.items ?? []).map(({ key, grade, label, seen, detail, fix }): ResultItem => ({
    key,
    grade,
    label,
    seen,
    ...(detail === undefined ? {} : { detail }),
    ...(fix === undefined ? {} : { fix }),
    ...(grade === "untested" ? { acceptedBefore: graded?.acceptedBefore.has(key) ?? false } : {}),
  }));
}

function details(check: CheckResult, version: string, packageManager: PackageManager | null): CheckDetails {
  // What `init` would guard now: once the app is known, its own files too.
  const files = check.setup ?? setupFiles(check.root, check.app);
  const place = likelyPlace(check.root);
  return {
    app: check.app ?? null,
    designSystem: check.setup?.designSystem?.dir ?? null,
    items: resultItems(check),
    react: check.graded?.react ?? null,
    uncommitted: uncommittedGuarded(check.root, protectedPaths(packageManager, files, version, place)) ?? null,
    written: check.recorded ? [place.ledger] : [],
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
  const packageManager = packageManagerAt(check.root);
  const found = details(check, version, packageManager);
  const end = (verdict: Verdict, questions: Question[] = [], next: Step[] = []) =>
    assemble("check", version, verdict, questions, next, found, packageManager);
  const { stopped } = check;
  if (check.ok) return end({ outcome: "ok" }, [], nextSteps(check, found));
  switch (stopped?.by) {
    case "question":
      return end({ outcome: "needs-answer" }, [question(stopped.question)]);
    case "unsupported":
      return end({ outcome: "unsupported" });
    case "bad-flag":
    case "unusable-ledger":
    case "outside-repo":
      return end({ outcome: "refused", reason: stopped.by });
    default:
      // `declined` and nothing else: a check run with `--json` never asks, and has no caller's say to go on.
      throw new Error("loupe check --json stopped without a reason it can return.");
  }
}
