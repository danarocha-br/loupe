// `loupe remove`: undoes what `init` and `generate` wrote, in a fixed
// order: the mount and `withLoupe`, then the Product layer, the Biome exclusion
// and the dependencies. Anything changed since Loupe wrote it is left alone and
// listed. The ledger is only read, and deleted with the layer's node_modules
// once nothing is left, so a second run picks up where the first stopped.

import { type StdioOptions, spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, realpathSync, rmdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { installText } from "../command-line.js";
import { detectPackageManager, repoRootOrHere } from "../compat/repo.js";
import { linksOut, setupFiles } from "../compat/setup.js";
import { NOTHING_WRITTEN, openGuard } from "../dirty-tree.js";
import { git } from "../git.js";
import { type Launch, launch } from "../program.js";
import {
  asRecorded,
  formatTooNew,
  judgeLayerFile,
  judgeTouchPoint,
  type Ledger,
  LedgerError,
  notInits,
  pathRefusal,
  readLedger,
  type TouchPointEntry,
} from "../init/ledger.js";
import type { Change, Role, TouchPoint, TouchPointId } from "../init/touch-points.js";
import { touchPoints } from "../init/touch-points/list.js";
import { hasLedger, type LayerPlace, placeAt } from "../layer-place.js";
import { linksOnTheWay } from "../links.js";
import { type Command, type PackageManager, packageManagerFor } from "../package-manager/package-manager.js";
import { packageManagerRefusal } from "../package-manager/refusal.js";
import {
  assemble,
  type CommandRun,
  type RemoveDetails,
  type RemoveResultData,
  refusedFor,
  type Step as NextStep,
  type Verdict,
} from "../result.js";
import { version as installedVersion } from "../version.js";

export type RemoveOptions = { allowDirty: boolean; json: boolean; help?: boolean };

export const removeUsage = (packageManager: PackageManager | null, place: LayerPlace) => `Usage: loupe remove [options]

Undoes loupe init, in this order: the mount and withLoupe, the Product layer
(${place.shown}), the Biome exclusion, then the dependencies, followed by
${installText(packageManager)}. Anything changed since Loupe wrote it is left alone and listed.
If the mount or withLoupe stays, it stops before the Product layer, so the app
still builds. Rerun it after undoing what it lists. Works only inside git.

Options:
  --allow-dirty    proceed although a file remove would change has uncommitted changes
  --json           write one Result (result.schema.json) to standard output, and the lines,
                   ${packageManager ? `${installText(packageManager)}'s` : "the install's"} included, to standard error

Exit codes: 0 everything removed · 1 refused, or something was left for you to undo`;

export function parseRemoveArgs(argv: readonly string[]): RemoveOptions | string {
  const options: RemoveOptions = { allowDirty: false, json: false };
  for (const arg of argv) {
    if (arg === "--allow-dirty") options.allowDirty = true;
    else if (arg === "--json") options.json = true;
    else if (arg === "-h" || arg === "--help") options.help = true;
    else return `Unknown option: ${arg}`;
  }
  return options;
}

export type RemoveIo = {
  out: (line: string) => void;
  err: (line: string) => void;
  cwd: string;
  /**
   * Runs the package manager at the root; returns its exit status. With `json`, its output goes to standard error and
   * it reads nothing, so standard output carries the Result alone.
   */
  install?: (root: string, json: boolean) => number;
};

/** How one `remove` run ended: its exit code, and the Result it returns, built only when asked for. */
export type RemoveRun = CommandRun<RemoveResultData>;

/** What `remove` does with one touch point. */
type Removal = { kind: "absent" } | ({ kind: "revert" } & Change) | { kind: "kept"; why: string };

/** Which recorded touch point a step is for: its role decides when the step runs, `file` is where the ledger recorded it. */
type Placed = { id: TouchPointId; role: Role; file: string };
/** `before`: the file as it is now, to put back if the install after it fails. */
type Revert = Placed & { kind: "revert"; before: string } & Change;
/** `byHand`: how to take Loupe's edit out by hand. */
type Kept = Placed & { kind: "kept"; why: string; byHand: string };
type Step = Revert | Kept;
type LayerFile = { path: string; delete: boolean; why?: string };

/** Everything a run will do, worked out before anything is written. */
type Plan = {
  /** Where the Product layer is. */
  place: LayerPlace;
  /** One per recorded touch point with something left to do, in the order they run. */
  steps: Step[];
  /** Touch points left that import the Product layer: everything after them waits. */
  holding: string[];
  layer: LayerFile[];
  /** Nothing is left to keep the ledger for. */
  clear: boolean;
};

const isRevert = (s: Step): s is Revert => s.kind === "revert";
const isKept = (s: Step): s is Kept => s.kind === "kept";
/** The touch points of `role` the plan reverts. */
const reverted = (plan: Plan, role: Role): Revert[] => plan.steps.filter(isRevert).filter((s) => s.role === role);

/**
 * One `remove` run: its exit code, and its Result (ADR 0014), built from its plan and what it did. It never asks, so
 * `--json` changes only where its lines go.
 */
export async function runRemove(options: RemoveOptions, io: RemoveIo): Promise<RemoveRun> {
  const root = repoRootOrHere(io.cwd);
  // `remove` detects no Setup: the root says which package manager, before anything is changed.
  const detected = detectPackageManager(root);
  const packageManager = packageManagerFor(detected);
  const guard = openGuard("remove", root, options.allowDirty, io);
  const details: RemoveDetails = { app: null, reverted: [], deleted: [], kept: [], install: null, uncommitted: null };
  const end = (code: number, verdict: Verdict, next: NextStep[] = []): RemoveRun => ({
    code,
    result: () =>
      assemble("remove", installedVersion, verdict, [], next, { ...details, uncommitted: guard?.uncommitted() ?? null }, packageManager),
  });
  if (!guard) return end(1, refusedFor("outside-git"));
  const refusedLedger = (error: unknown): RemoveRun => {
    if (!(error instanceof LedgerError)) throw error;
    io.err(error.message);
    io.out(NOTHING_WRITTEN);
    return end(1, refusedFor(error.reason));
  };
  let place: LayerPlace;
  try {
    place = placeAt(root);
  } catch (error) {
    return refusedLedger(error);
  }
  if (!hasLedger(root, place)) {
    io.out(`Nothing to remove: there is no ${place.ledger}, so loupe init hasn't run here.`);
    return end(0, { outcome: "ok" });
  }
  /** The same command again, for a run that stopped before its first write. */
  const rerun: NextStep[] = [{ kind: "loupe", args: ["remove", ...(options.allowDirty ? ["--allow-dirty"] : [])] }];
  let plan: Plan;
  try {
    const ledger = readRemovableLedger(root, place);
    const app = ledger.productLayer?.app;
    details.app = typeof app === "string" ? app : null;
    // Stopped before the plan reads the layer's files: git lists a link as one file, or nothing of what is past it.
    const linked = linkedLayer(root, place);
    if (linked) {
      io.err(linked.sentence);
      io.out(NOTHING_WRITTEN);
      details.kept.push({ file: linked.link, why: linked.why });
      return end(1, { outcome: "needs-attention" }, rerun);
    }
    plan = planRemoval(root, place, ledger, packageManager);
  } catch (error) {
    return refusedLedger(error);
  }
  const installs = reverted(plan, "adds-dependencies").length > 0;
  // Stopped before the first write, not at the install: the dependencies would be put back with the rest already gone.
  const refusal = installs ? packageManagerRefusal(detected) : undefined;
  if (refusal) {
    io.err(`${refusal.detail} loupe remove ends with an install, so it stops here.`);
    if (refusal.fix) io.err(`Fix: ${refusal.fix}`);
    io.out(NOTHING_WRITTEN);
    return end(1, { outcome: "needs-attention" }, rerun);
  }

  // The dirty-tree rule, for the files this run would change only, so a second
  // run isn't stopped by what the first one left uncommitted.
  const guarded = [
    ...plan.steps.filter(isRevert).map((s) => s.file),
    ...plan.layer.filter((f) => f.delete).map((f) => f.path),
    ...(installs && packageManager ? [packageManager.lockfile] : []),
    ...(plan.clear ? [place.ledger] : []),
  ];
  if (guard.refuses(guarded)) {
    const files = guard.uncommitted();
    return end(1, refusedFor("uncommitted-files"), [
      ...(files.length > 0 ? [{ kind: "commit" as const, files }] : []),
      { kind: "loupe", args: ["remove"] },
    ]);
  }

  const code = execute(root, plan, packageManager, io, options.json, details);
  if (code === 0) return end(0, { outcome: "ok" });
  // Left as is, or the dependencies put back after a failed install: what the run couldn't remove, and a rerun once
  // it is dealt with. What this run changed is uncommitted, so that rerun needs the flag.
  const changed = details.reverted.length > 0 || details.deleted.length > 0 || options.allowDirty;
  return end(code, { outcome: "needs-attention" }, [{ kind: "loupe", args: changed ? ["remove", "--allow-dirty"] : ["remove"] }]);
}

/**
 * The first link on the way to the Product layer, and what to say of it. `init` and `generate` write through one that
 * stays in the repo, but what `remove` would delete then isn't where the ledger records it, so it deletes nothing.
 * One that leads out of the repo is refused before this.
 */
function linkedLayer(root: string, place: LayerPlace): { link: string; why: string; sentence: string } | undefined {
  const [link] = linksOnTheWay(root, place.path);
  if (link === undefined) return undefined;
  const to = path.relative(realpathSync(root), realpathSync(path.join(root, link))).split(path.sep).join("/") || ".";
  const why = `a link to ${to}, and loupe remove deletes only in the Product layer's own folders`;
  return { link, why, sentence: `${link} is ${why}. Move ${to} to ${link}, in place of the link, commit, then run loupe remove again.` };
}

/** Reads the ledger and refuses one `remove` can't trust with deletes, or one recording touch points without their app. */
function readRemovableLedger(root: string, place: LayerPlace): Ledger {
  const ledger = readLedger(root, place);
  const tooNew = formatTooNew(ledger, installedVersion, place);
  if (tooNew) throw new LedgerError(tooNew, "other-version");
  const unusable = pathRefusal(root, ledger, place);
  if (unusable) throw unusable;
  const layer = ledger.productLayer?.path;
  // init records the app before any touch point, and the app says where each touch point is.
  const withoutApp = (ledger.touchPoints?.length ?? 0) > 0 && ledger.productLayer?.app === undefined;
  if ((layer !== undefined && layer !== place.path) || !arrayOrMissing(ledger.touchPoints) || !arrayOrMissing(ledger.files) || withoutApp) {
    throw notWrittenByInit(place);
  }
  // An app at the root was once recorded as "./next.config.ts", which the Setup's files and git name without it.
  return ledger.touchPoints
    ? { ...ledger, touchPoints: ledger.touchPoints.map((t) => ({ ...t, file: path.posix.normalize(t.file) })) }
    : ledger;
}

function notWrittenByInit(place: LayerPlace): LedgerError {
  return new LedgerError(notInits(place));
}

function arrayOrMissing(value: unknown): boolean {
  return value === undefined || Array.isArray(value);
}

/**
 * Works out the whole run: the touch points a role at a time (those that import the Product layer, then
 * the layer, then the one that excludes it, then the dependencies), each role in the reverse of init's order.
 * Throws a LedgerError for a recorded touch point this Loupe doesn't list while its file is there.
 */
function planRemoval(root: string, place: LayerPlace, ledger: Ledger, packageManager: PackageManager | null): Plan {
  const entries = ledger.touchPoints ?? [];
  const app = ledger.productLayer?.app;
  // The recorded app's files, not a detection that could refuse it: what init wrote there is undone even so.
  const files = asRecorded(root, setupFiles(root, typeof app === "string" ? app : undefined), ledger);
  const listed = touchPoints({ ...files, place, version: installedVersion, workspaceProtocol: "" });
  // A root touch point goes unlisted when the repo has no file for it, and its edit went with the file.
  // A recorded file that is still there although nothing lists it means the ledger was edited.
  for (const entry of entries) {
    if (!listed.some((t) => t.id === entry.id) && existsSync(path.join(root, entry.file))) throw notWrittenByInit(place);
  }
  const plan: Plan = { place, steps: [], holding: [], layer: [], clear: false };
  const add = (role: Role, override: (v: Removal) => Removal = (v) => v) => {
    for (const tp of listed.filter((t) => t.role === role).reverse()) {
      const entry = entries.find((e) => e.id === tp.id);
      if (!entry) continue;
      const v = override(judge(root, ledger, entry, tp));
      const placed: Placed = { id: tp.id, role, file: entry.file };
      if (v.kind === "revert") {
        const before = readFileSync(path.join(root, entry.file), "utf8");
        plan.steps.push({ ...placed, kind: "revert", text: v.text, summary: v.summary, before });
      } else if (v.kind === "kept") {
        // Taking a dependency out by hand is done once it is installed without it.
        const then = role === "adds-dependencies" ? `, then run ${installText(packageManager)}` : "";
        plan.steps.push({ ...placed, kind: "kept", why: v.why, byHand: `${tp.revertByHand}${then}` });
      }
    }
  };

  add("imports-layer");
  plan.holding = plan.steps.filter(isKept).map((k) => k.file);
  if (plan.holding.length === 0) {
    plan.layer = layerInventory(root, place, ledger);
    const layerStays = plan.layer.some((f) => !f.delete);
    add("excludes-layer", (v) =>
      layerStays && v.kind === "revert" ? { kind: "kept", why: `${place.path} still has files, so its exclusion stays` } : v,
    );
    add("adds-dependencies");
  }
  plan.clear = plan.holding.length === 0 && !plan.steps.some(isKept) && plan.layer.every((f) => f.delete);
  return plan;
}

function judge(root: string, ledger: Ledger, entry: TouchPointEntry, tp: TouchPoint): Removal {
  // A touch point now drawn from another file doesn't answer for this entry.
  const point = tp.file === entry.file ? tp : undefined;
  const verdict = judgeTouchPoint(root, ledger, entry, point);
  switch (verdict.kind) {
    case "unrecognised":
      return { kind: "kept", why: `loupe remove doesn't recognise ${entry.file} as this touch point any more` };
    // Deleted by hand, or nothing of Loupe's is left in it.
    case "missing":
      return { kind: "absent" };
    case "pending":
      return verdict.claim ? { kind: "kept", why: "a manual step loupe init never recorded (no --adopt)" } : { kind: "absent" };
    case "drift":
      return { kind: "kept", why: "changed since loupe init recorded it" };
    case "intact": {
      if (!point) throw new Error(`${entry.id}: judged intact without its touch point`);
      // Loupe only edits files inside the repo.
      if (linksOut(root, path.join(root, entry.file))) return { kind: "kept", why: "it leads out of the repo through a link" };
      const reverted = point.revert(verdict.text);
      return "manual" in reverted ? { kind: "kept", why: reverted.manual } : { kind: "revert", ...reverted };
    }
    case "unclaimed":
    case "not-loupes":
      throw new Error(`${entry.id}: a ledger entry judged as unrecorded`);
  }
}

/** Every file in the Product layer, with whether it is still Loupe's own to delete. */
function layerInventory(root: string, place: LayerPlace, ledger: Ledger): LayerFile[] {
  const list = (...args: string[]) =>
    git(root, ["ls-files", "-z", ...args, "--exclude-standard", "--", place.path])
      .split("\0")
      .filter(Boolean);
  const out: LayerFile[] = [];
  for (const file of [...new Set(list("--cached", "--others"))].sort()) {
    // The ledger goes last.
    if (file === place.ledger) continue;
    // Git lists a file it tracks even when a folder on the way has become a link since.
    if (linksOnTheWay(path.join(root, place.path), path.posix.relative(place.path, file)).length > 0) {
      out.push({ path: file, delete: false, why: "behind a link, which Loupe never makes" });
      continue;
    }
    const entry = ledger.files?.find((f) => f.path === path.posix.relative(place.path, file));
    const verdict = judgeLayerFile(root, file, entry);
    // A file deleted by hand but still tracked needs nothing.
    if (verdict.kind === "missing") continue;
    if (verdict.kind === "intact") out.push({ path: file, delete: true });
    else if (verdict.kind === "drift") out.push({ path: file, delete: false, why: `edited since loupe ${verdict.by} wrote it` });
    else out.push({ path: file, delete: false, why: "not written by Loupe" });
  }
  // Ignored files carry no hash to check, so only the package manager's node_modules may go.
  const nodeModules = `${place.path}/node_modules/`;
  for (const file of list("--others", "--ignored").sort()) {
    if (!file.startsWith(nodeModules)) out.push({ path: file, delete: false, why: "ignored by git, so Loupe can't tell who wrote it" });
  }
  return out;
}

/** Carries out `plan`, filling `found` with what it did, and returns the exit code. */
function execute(root: string, plan: Plan, packageManager: PackageManager | null, io: RemoveIo, json: boolean, found: RemoveDetails): number {
  const line = (mark: string, label: string, what: string) => io.out(`  ${mark} ${label.padEnd(13)}${what}`);
  /** Runs the steps under a heading, or says there is nothing left. */
  const report = (steps: Step[]) => {
    for (const s of steps) {
      if (isRevert(s)) {
        writeFileSync(path.join(root, s.file), s.text);
        found.reverted.push(s.file);
        line("-", s.id, `${s.file}: ${s.summary}`);
      } else {
        found.kept.push({ file: s.file, why: s.why });
        line("✗", s.id, `${s.file}: ${s.why}; left as is`);
        io.out(`      Undo your edit, or ${s.byHand}; then rerun loupe remove.`);
      }
    }
    if (steps.length === 0) io.out("  Nothing left to remove.");
  };
  const { place } = plan;
  const importers = plan.steps.filter((s) => s.role === "imports-layer");

  io.out("Mount and wrapper");
  report(importers);
  io.out("");

  let installFailed = false;
  if (plan.holding.length > 0) {
    const s = plan.holding.length === 1 ? "s" : "";
    io.err(
      `Stopped before the Product layer, the Biome exclusion and the dependencies: ${plan.holding.join(" and ")} still import${s} ${place.name ?? "Loupe"}, so they stay and the app still builds.`,
    );
  } else {
    io.out(place.title);
    const deletes = plan.layer.filter((f) => f.delete);
    const kept = plan.layer.filter((f) => !f.delete);
    for (const f of deletes) rmSync(path.join(root, f.path), { force: true });
    found.deleted.push(...deletes.map((f) => f.path));
    pruneEmptyDirs(path.join(root, place.path));
    if (deletes.length > 0) io.out(`  - ${deletes.length} file${deletes.length === 1 ? "" : "s"} removed`);
    for (const f of kept) io.out(`  ✗ ${f.path}: ${f.why}; left as is`);
    found.kept.push(...kept.map((f) => ({ file: f.path, why: f.why ?? "left as is" })));
    if (kept.length > 0) {
      const them = kept.length === 1 ? "it" : "them";
      io.out(`      Delete or move ${them} once you have what you need from ${them}, then rerun loupe remove.`);
    }
    if (plan.layer.length === 0) io.out("  Nothing left to remove.");
    io.out("");

    io.out("Biome exclusion and dependencies");
    report(plan.steps.filter((s) => s.role !== "imports-layer"));

    const dependencies = reverted(plan, "adds-dependencies");
    // `runRemove` refused already where there is an install to run and nothing to run it.
    if (dependencies.length > 0 && packageManager) {
      io.out("");
      // The words name the plain install; what runs is the one that may rewrite the lockfile.
      const install = installText(packageManager);
      io.out(`Running ${install}, which updates the lockfile…`);
      const status = io.install ? io.install(root, json) : runInstall(packageManager.install({ rewritesLockfile: true }), root, json, io.err);
      found.install = status;
      if (status !== 0) {
        installFailed = true;
        // Put the dependencies back, so the next run retries the install instead of skipping it.
        for (const s of dependencies) writeFileSync(path.join(root, s.file), s.before);
        found.reverted = found.reverted.filter((f) => !dependencies.some((s) => s.file === f));
        const files = dependencies.map((s) => s.file).join(" and ");
        io.err(`${install} exited with ${status}, so ${files} keep${dependencies.length === 1 ? "s" : ""} the Loupe dependencies. Fix ${packageManager.name}, then rerun loupe remove.`);
      }
    }
  }

  if (plan.clear && !installFailed) {
    rmSync(path.join(root, place.ledger), { force: true });
    found.deleted.push(place.ledger);
    rmSync(path.join(root, place.path, "node_modules"), { recursive: true, force: true });
    pruneEmptyDirs(path.join(root, place.path));
  }

  io.out("");
  if (reverted(plan, "imports-layer").length > 0) {
    io.out("Restart the dev server: a running next dev still has Loupe loaded. .next is left alone.");
  }
  const problems = plan.steps.filter(isKept).length + plan.layer.filter((f) => !f.delete).length;
  if (problems > 0) {
    io.err(`${problems} item${problems === 1 ? " was" : "s were"} left as is; loupe remove never overwrites a hand edit. Undo ${problems === 1 ? "it" : "them"}, then rerun loupe remove.`);
    return 1;
  }
  if (installFailed) return 1;
  io.out(plan.clear ? `Loupe is removed, ${place.ledger} included.` : "Nothing to remove.");
  return 0;
}

/** Removes directories left empty, deepest first; a directory holding anything stays. */
function pruneEmptyDirs(dir: string): boolean {
  if (!existsSync(dir)) return true;
  let empty = true;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory() && pruneEmptyDirs(path.join(dir, entry.name))) continue;
    empty = false;
  }
  if (empty) rmdirSync(dir);
  return empty;
}

/** Runs the Package manager's install and returns its exit status. */
function runInstall(command: Command, root: string, json: boolean, err: RemoveIo["err"]): number {
  // With `--json`, standard output is the Result's alone: the install's lines go to standard error, and it reads nothing.
  const stdio: StdioOptions = json ? ["ignore", 2, "inherit"] : "inherit";
  const [program = "", ...args] = command.argv;
  let run: Launch;
  try {
    run = launch(program, args, path.join(root, command.cwd));
  } catch (error) {
    err((error as Error).message);
    return 1;
  }
  const result = spawnSync(run.file, run.args, { ...run.options, stdio });
  if (result.error) err(result.error.message);
  return result.status ?? 1;
}
