// `loupe init --json`'s Result (ADR 0014), built from what `runInit` decided as it went: where it stopped and why,
// what it wrote, what it left as is, and what `generate` did. Never from what it printed.

import type { OpenQuestion } from "../compat/check.js";
import { question } from "../compat/check-result.js";
import { PRODUCT_LAYER } from "../names.js";
import {
  assemble,
  type InitDetails,
  type InitGenerate,
  type InitResultData,
  type InitUpgrade,
  type Reason,
  type ResultItem,
  type Step,
  type Verdict,
} from "../result.js";

/** How one `init` run ended: its exit code, and the Result it returns, built only when asked for. */
export type InitRun = { code: number; result: () => InitResultData };

/** What `init` has found and done so far in one run, for its Result. Each field is filled as the run decides it. */
export type InitFound = {
  app: string | null;
  designSystem: string | null;
  items: ResultItem[];
  ledgerVersion: string | null;
  upgrade: InitUpgrade | null;
  /** The guard's list; undefined outside a git repository, where there is no guard. */
  uncommitted: () => string[] | undefined;
  written: () => string[];
  leftAsIs: string[];
  generate: InitGenerate | null;
};

/** How a run ends: its verdict, the open question with `needs-answer`, and the next steps. */
export type InitEnd = { verdict: Verdict; question?: OpenQuestion; next?: Step[] };

export const refusedFor = (reason: Reason): Verdict => ({ outcome: "refused", reason });

export function initResult(version: string, end: InitEnd, found: InitFound): InitResultData {
  const details: InitDetails = {
    app: found.app,
    designSystem: found.designSystem,
    items: found.items,
    ledgerVersion: found.ledgerVersion,
    upgrade: found.upgrade,
    uncommitted: found.uncommitted() ?? null,
    written: found.written(),
    leftAsIs: found.leftAsIs,
    generate: found.generate,
  };
  const questions = end.question ? [question(end.question)] : [];
  return assemble("init", version, end.verdict, questions, end.next ?? [], details);
}

/** `generate`'s run, its paths from the repo root. */
export function generatePart(ok: boolean, changed: readonly { file: string }[], refused: readonly { file: string }[]): InitGenerate {
  const fromRoot = (f: { file: string }) => `${PRODUCT_LAYER.path}/${f.file}`;
  return { ok, changed: changed.map(fromRoot), refused: refused.map(fromRoot) };
}

/** `loupe init` with the answers it was given or settled, then `flags`: the step that reruns it. */
export function initStep(answers: { app?: string | null; designSystem?: string | null }, ...flags: string[]): Step {
  const args = ["init"];
  if (answers.app) args.push("--app", answers.app);
  if (answers.designSystem) args.push("--design-system", answers.designSystem);
  return { kind: "loupe", args: [...args, ...flags] };
}
