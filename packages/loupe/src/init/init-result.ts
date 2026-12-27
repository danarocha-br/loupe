// `loupe init --json`'s Result (ADR 0014), built from what `runInit` decided as it went: where it stopped and why,
// what it wrote, what it left as is, and what `generate` did. Never from what it printed.

import type { OpenQuestion } from "../compat/check.js";
import { question } from "../compat/check-result.js";
import type { LayerPlace } from "../layer-place.js";
import type { PackageManager } from "../package-manager/package-manager.js";
import {
  assemble,
  type CommandRun,
  type InitDetails,
  type InitGenerate,
  type InitResultData,
  type InitUpgrade,
  type ResultItem,
  type Step,
  type Verdict,
} from "../result.js";

/** How one `init` run ended. */
export type InitRun = CommandRun<InitResultData>;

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

/** `init`'s Result: how the run ended, with what it found and did along the way as its details. */
export function initResult(version: string, end: InitEnd, found: InitFound, packageManager: PackageManager | null): InitResultData {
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
  return assemble("init", version, end.verdict, questions, end.next ?? [], details, packageManager);
}

/** What `generate` did at the end of `init`, for its details: its paths from the repo root. */
export function generatePart(
  place: LayerPlace,
  ok: boolean,
  changed: readonly { file: string }[],
  refused: readonly { file: string }[],
): InitGenerate {
  const fromRoot = (f: { file: string }) => `${place.path}/${f.file}`;
  return { ok, changed: changed.map(fromRoot), refused: refused.map(fromRoot) };
}

/** `loupe init` with the answers it was given or settled, then `flags`: the step that reruns it. */
export function initStep(answers: { app?: string | null; designSystem?: string | null }, ...flags: string[]): Step {
  const args = ["init"];
  if (answers.app) args.push("--app", answers.app);
  if (answers.designSystem) args.push("--design-system", answers.designSystem);
  return { kind: "loupe", args: [...args, ...flags] };
}
