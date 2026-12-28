// `loupe init`: the compatibility check, then the Product layer,
// the four touch points and `generate`, each init-written file recorded in the
// ledger before it is written. It never runs the package manager, so it never writes the lockfile.

import { existsSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import path from "node:path";
import { type Answers, readAnswer } from "../answer-flags.js";
import { commandText } from "../command-line.js";
import { type CheckIo, type CheckResult, checkCompatibility } from "../compat/check.js";
import { resultItems } from "../compat/check-result.js";
import { declaredRange, type PackageJson, packageManagerAt, readJson, repoRootOrHere } from "../compat/repo.js";
import { type Setup, type SetupDesignSystem, type SetupFiles, setupFiles } from "../compat/setup.js";
import { resolvedFromFile } from "../doctor/config-import.js";
import { NOTHING_WRITTEN, openGuard } from "../dirty-tree.js";
import { linkedFolderRefusal } from "../generate/apply.js";
import { type GenerateResult, runGenerate } from "../generate/command.js";
import { type LayerPlace, placeAt } from "../layer-place.js";
import { NPM_PACKAGE } from "../names.js";
import { type PackageManager, packageManagerFor } from "../package-manager/package-manager.js";
import { installStep, type Reason, refusedFor, type Step } from "../result.js";
import { compareVersions, version as installedVersion } from "../version.js";
import {
  claimOf,
  editOf,
  editRefusal,
  type FileEntry,
  formatTooNew,
  type IgnoredLayout,
  asRecorded,
  ignoredLayout,
  installRefusal,
  judgeLayerFile,
  judgeTouchPoint,
  layerRefusal,
  LEDGER_FORMAT_VERSION,
  type Ledger,
  LedgerError,
  pathRefusal,
  pendingFiles,
  readableOutside,
  readLedger,
  readText,
  saveLedger,
  type TouchPointEntry,
} from "./ledger.js";
import { protectedPaths, uncommittedInstall } from "./guarded.js";
import { generatePart, type InitEnd, type InitFound, type InitRun, initResult, initStep } from "./init-result.js";
import { appFolderFiles, productLayerFiles } from "./product-layer.js";
import { fileHash, sha256 } from "./syntax.js";
import type { TouchPoint } from "./touch-points.js";
import { touchPoints } from "./touch-points/list.js";

export type InitOptions = Answers & { allowDirty: boolean; adopt: boolean; json: boolean; help?: boolean };

/** A touch point needs a hand edit, then `loupe init --adopt`. */
export const EXIT_MANUAL = 2;

export const initUsage = (place: LayerPlace) => `Usage: loupe init [options]

Runs the compatibility check, creates the Product layer (${place.shown}),
makes four edits (the app's package.json and Next config, the root layout and the
Biome config), then runs loupe generate. Each edit is recorded in ${place.ledger}.
A rerun writes only what is missing; with a newer Loupe installed, it upgrades
the install. Loupe never writes the lockfile.

Options:
  --app <dir>                the app to install into (asked when there are several)
  --design-system <dir>      the design system to cover (asked when the app depends on several)
  --accept-untested <items>  say yes to these untested items, by key, comma-separated (runtime,bundler),
                             instead of being asked; one the list leaves out stops init
  --adopt                    record touch points you edited by hand after a "manual step" message,
                             then run generate; edits nothing else
  --allow-dirty              proceed although a touch point, the lockfile or the Product layer has uncommitted changes
  --json                     write one Result (result.schema.json) to standard output, the lines to standard
                             error, and never ask: a question nobody answered comes back in the Result

Exit codes: 0 done · 1 refused or something needs attention · ${EXIT_MANUAL} a manual step is needed`;

export function parseInitArgs(argv: readonly string[]): InitOptions | string {
  const options: InitOptions = { allowDirty: false, adopt: false, json: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i] ?? "";
    if (arg === "--allow-dirty") options.allowDirty = true;
    else if (arg === "--adopt") options.adopt = true;
    else if (arg === "--json") options.json = true;
    else if (arg === "-h" || arg === "--help") options.help = true;
    else {
      const taken = readAnswer(argv, i, options);
      if (typeof taken === "string") return taken;
      if (taken === 0) return `Unknown option: ${arg}`;
      i += taken - 1;
    }
  }
  return options;
}

export type InitIo = CheckIo & { cwd: string; nodeVersion: string; version?: string };

/**
 * One `init` run: its exit code, and its Result (ADR 0014), built from what it decided as it went. With `json`, the
 * check never asks: a question nobody answered ends the run, and comes back in the Result.
 */
export async function runInit(options: InitOptions, io: InitIo): Promise<InitRun> {
  const version = io.version ?? installedVersion;
  const root = repoRootOrHere(io.cwd);
  // For what comes before the check, when there is no Setup yet to say which package manager: the root says. Where there
  // is none, the check refuses the repo and says why.
  const atRoot = packageManagerAt(root);
  const guard = openGuard("init", root, options.allowDirty, io);
  // What the Result says, filled in as the run decides it.
  let run: Run | undefined;
  const found: InitFound = {
    app: options.app ?? null,
    designSystem: options.designSystem ?? null,
    items: [],
    ledgerVersion: null,
    upgrade: null,
    uncommitted: () => guard?.uncommitted(),
    written: () => (run ? [...run.written].sort() : []),
    leftAsIs: [],
    generate: null,
  };
  const end = (code: number, how: InitEnd): InitRun => ({ code, result: () => initResult(version, how, found, atRoot) });
  /** The answers given, for a rerun after a refusal: the yes it would have recorded is still to record. */
  const rerunAfterRefusal = (): Step => {
    const accept = options.acceptUntested ? ["--accept-untested", options.acceptUntested.join(",")] : [];
    return initStep(found, ...accept, ...(options.adopt ? ["--adopt"] : []));
  };
  /** Refused for uncommitted files: commit them, then rerun. */
  const dirtyEnd = (): InitRun => {
    const files = guard?.uncommitted() ?? [];
    const commit: Step[] = files.length > 0 ? [{ kind: "commit", files }] : [];
    return end(1, { verdict: refusedFor("uncommitted-files"), next: [...commit, rerunAfterRefusal()] });
  };
  if (!guard) return end(1, { verdict: refusedFor("outside-git") });

  // Where Loupe is, or where this run puts it.
  let place: LayerPlace;
  let ledger: Ledger;
  try {
    place = placeAt(root);
    ledger = readLedger(root, place);
  } catch (error) {
    if (!(error instanceof LedgerError)) throw error;
    io.err(error.message);
    return end(1, { verdict: refusedFor(error.reason) });
  }
  const recorded = ledger.loupe?.version;
  found.ledgerVersion = typeof recorded === "string" ? recorded : null;
  // A newer format is refused first: its fields may mean something else.
  const tooNew = formatTooNew(ledger, version, place);
  const refused = tooNew === undefined ? pathRefusal(root, ledger, place) : new LedgerError(tooNew, "other-version");
  if (refused) {
    io.err(refused.message);
    io.out(NOTHING_WRITTEN);
    return end(1, { verdict: refusedFor(refused.reason) });
  }
  // A newer Loupe is an upgrade: init reconciles every item, then moves the recorded version (ADR 0001).
  const order = recorded === undefined ? 0 : compareVersions(version, recorded);
  if (order < 0) {
    io.err(`${place.ledger} was written by Loupe ${recorded}; this is ${version}.`);
    io.err(`Install ${NPM_PACKAGE}@${recorded}.`);
    io.out(NOTHING_WRITTEN);
    return end(1, { verdict: refusedFor("other-version") });
  }
  const upgrade: Upgrade | undefined = recorded !== undefined && order > 0 ? { from: recorded, to: version } : undefined;
  if (upgrade) found.upgrade = { ...upgrade, finished: false };

  const knownApp = options.app ?? ledger.productLayer?.app;
  found.app = knownApp ?? null;
  // The bump comes first: a newer Loupe run through `pnpm dlx` must not move an app still pinned to the old one.
  // Only a plain version is checked; a `catalog:` or `workspace:` pin is the person's own way to name it.
  if (atRoot && upgrade && knownApp !== undefined) {
    const appJson = path.posix.join(knownApp, "package.json");
    const pin = declaredRange(readJson<PackageJson>(path.join(root, knownApp, "package.json")) ?? {}, NPM_PACKAGE);
    if (pin === undefined || (/^\d/.test(pin) && pin !== version)) {
      io.err(`${knownApp}/package.json has ${NPM_PACKAGE} ${pin ?? "missing"}, and this is Loupe ${version}.`);
      io.err(`To upgrade, set it to ${version}, run ${commandText(atRoot.install())}, commit, then rerun loupe init.`);
      io.out(NOTHING_WRITTEN);
      const next: Step[] = [
        { kind: "edit", file: appJson, snippet: `"${NPM_PACKAGE}": "${version}"` },
        installStep(atRoot),
        { kind: "commit", files: [appJson, atRoot.lockfile] },
        initStep(found),
      ];
      return end(1, { verdict: refusedFor("other-version"), next });
    }
  }
  // Guards the files a run would change.
  const bump = upgrade && knownApp !== undefined ? { ...upgrade, ledger: place.ledger, bumped: [...(atRoot ? [atRoot.lockfile] : []), path.posix.join(knownApp, "package.json")] } : undefined;
  const refusesDirty = (files: SetupFiles): boolean =>
    guard.refuses(protectedPaths(atRoot, files, version, place), { upgrade: bump, pending: pendingFiles(ledger) });
  // Before the check, so a refusal records nothing, and again from `proceed`: once the app is known, and after a yes.
  // `--adopt` writes only the ledger and generate's output, so it skips this.
  if (!options.adopt && refusesDirty(setupFiles(root, knownApp))) return dirtyEnd();

  const ledgerBefore = readText(root, place.ledger);
  // What init can't go on without, settled before the check asks for its yes, so a refusal leaves nothing written.
  let needs: { designSystem: SetupDesignSystem; protocol: string; files: Map<string, string>; packageManager: PackageManager } | undefined;
  // Why `proceed` said no: init's own stop, which the check only reports as declined.
  let stop: (() => InitRun) | undefined;
  const proceed = (setup: Setup): boolean => {
    const app = setup.app.dir;
    found.app = app;
    found.designSystem = setup.designSystem?.dir ?? null;
    // Says why, and keeps the Result's reason, when there is a `why`: whether it refused. `proceed` then returns false.
    const refuse = (why: string | undefined, reason: Reason): boolean => {
      if (why === undefined) return false;
      io.err(why);
      io.out(NOTHING_WRITTEN);
      stop = () => end(1, { verdict: refusedFor(reason) });
      return true;
    };
    if (refuse(installRefusal(root, app), "outside-repo")) return false;
    // Again: only now is the app known where the ledger and `--app` named none, and a file may have been saved
    // while the check waited for its yes. Before the files it edits are looked into: one replaced by a folder can't be read.
    if (!options.adopt && refusesDirty(setup)) {
      stop = dirtyEnd;
      return false;
    }
    // The ledger as it is now, which the run goes on with: a branch switched during the question may have changed it.
    let current: Ledger;
    try {
      current = readLedger(root, place);
    } catch (error) {
      if (!(error instanceof LedgerError)) throw error;
      refuse(error.message, error.reason);
      return false;
    }
    const unusable = pathRefusal(root, current, place);
    if (unusable) {
      refuse(unusable.message, unusable.reason);
      return false;
    }
    const { designSystem } = setup;
    const { react, next } = setup.app.declares;
    if (!designSystem || !react || !next) {
      io.err(designSystem ? `${app}/package.json must list react and next.` : `Couldn't tell which design system ${app} uses.`);
      io.out(NOTHING_WRITTEN);
      // Nothing Loupe can install on, though no item graded it so.
      stop = () => end(1, { verdict: { outcome: "unsupported" } });
      return false;
    }
    const packageManager = packageManagerFor(setup.packageManager);
    if (!packageManager) throw new Error("The check let through a repo with no package manager to install with.");
    const protocol = packageManager.workspaceRange(setup.app.workspaceProtocol);
    const files =
      place.kind === "folder"
        ? appFolderFiles()
        : productLayerFiles({ version, designSystem: designSystem.name, workspaceProtocol: protocol, react, next });
    if (!options.adopt) {
      const layerWhy =
        [...files.keys()].map((file) => layerRefusal(root, `${place.path}/${file}`)).find((why) => why !== undefined) ??
        linkedFolderRefusal(path.join(root, place.path), place.path);
      const points = touchPoints({ ...setup, place, version, workspaceProtocol: protocol });
      if (refuse(layerWhy ?? editedFileRefusal(root, setup, points, current), "outside-repo")) return false;
    }
    needs = { designSystem, protocol, files, packageManager };
    return true;
  };
  const check = await checkCompatibility({
    // With no workspace the folder it runs in can be an app Loupe can't install into, under one at the root that it can.
    cwd: place.kind === "folder" ? io.cwd : root,
    app: knownApp,
    designSystem: options.designSystem,
    acceptUntested: options.acceptUntested,
    asks: !options.json,
    mode: "full",
    nodeVersion: io.nodeVersion,
    io,
    proceed,
  });
  const { setup } = check;
  found.items = resultItems(check);
  if (check.app !== undefined) found.app = check.app;
  if (setup) found.designSystem = setup.designSystem?.dir ?? null;
  if (!check.ok || !setup || !needs) return stop?.() ?? checkStopped(check, end);
  const app = setup.app.dir;
  const checkWroteLedger = readText(root, place.ledger) !== ledgerBefore;
  // The check may have just recorded a yes in the ledger.
  ledger = readLedger(root, place);
  const { designSystem, protocol, files, packageManager } = needs;
  io.out("");

  // A mount an older init put in a layout Next.js ignores: said, never moved.
  const leftToCommit = () => uncommittedInstall(root, asRecorded(root, setup, ledger), version, place);
  run = new Run(root, place, ledger, io, upgrade, options, ignoredLayout(root, setup, ledger), found, packageManager, leftToCommit);
  // That yes is uncommitted too, so a stop after it names the ledger among what was written.
  if (checkWroteLedger) run.written.add(place.ledger);
  run.ledger.formatVersion ??= LEDGER_FORMAT_VERSION;
  // A first install records its version up front; an upgrade moves it last (Run.finish).
  run.ledger.loupe ??= { package: NPM_PACKAGE, version };
  run.ledger.productLayer = { app, ...(place.kind === "folder" ? {} : { name: place.name }), path: place.path };
  const points = touchPoints({ ...setup, place, version, workspaceProtocol: protocol });

  if (options.adopt) {
    io.out("Touch points");
    for (const tp of points) run.adopt(tp);
    if (!run.wrote && run.manual === 0) io.out("  Nothing to adopt.");
  } else {
    run.section(place.title, () => {
      for (const [file, content] of files) run.productFile(file, content);
    });
    if (run.problems > 0) return end(...run.finish());

    io.out("");
    run.section("Touch points", () => {
      for (const tp of points) run.touchPoint(tp);
    });
  }
  io.out("");

  // Last: its meta hashes the app's sources, the edited touch points included.
  let generated: GenerateResult;
  try {
    generated = runGenerate(
      {
        out: place.path,
        designSystem: designSystem.dir,
        // The Setup's: what the check graded. Without one, generate finds it the same way.
        components: designSystem.components ?? undefined,
        app,
        specifier: place.specifier,
        root,
        check: false,
        verbose: false,
      },
      root,
    );
  } catch (error) {
    io.err(error instanceof Error ? error.message : String(error));
    found.generate = generatePart(place, false, [], []);
    return end(...run.stopped());
  }
  for (const line of generated.lines) (generated.ok ? io.out : io.err)(line);
  found.generate = generatePart(place, generated.ok, generated.ok ? generated.changes : [], generated.refusals);
  if (!generated.ok) return end(...run.stopped());
  if (generated.changes.length > 0) run.wrote = true;
  run.releaseHeld();

  return end(...run.finish());
}

/** The check stopped `init` on its own: an open question, something unsupported, or a flag or ledger it refused. */
function checkStopped(check: CheckResult, end: (code: number, how: InitEnd) => InitRun): InitRun {
  const { stopped } = check;
  switch (stopped?.by) {
    case "question":
      return end(1, { verdict: { outcome: "needs-answer" }, question: stopped.question });
    case "unsupported":
      return end(1, { verdict: { outcome: "unsupported" } });
    case "bad-flag":
    case "unusable-ledger":
    case "outside-repo":
      return end(1, { verdict: refusedFor(stopped.by) });
    default:
      // A no at the prompt, which only a run without `--json` can give: there, no Result is asked for. Should one be,
      // the throw ends as a `failed` Result.
      return {
        code: 1,
        result: () => {
          throw new Error("loupe init --json stopped without a reason it can return.");
        },
      };
  }
}

/** Prints one line about a touch point: a mark, then what happened to it. */
type Line = (mark: string, what: string) => void;

/** An install moving from the recorded Loupe version to the newer one installed. */
type Upgrade = { from: string; to: string };

/**
 * One `init` run: the ledger in memory, written ahead of every file it describes. During an `upgrade`,
 * the recorded version moves last, and only when nothing was left blocked: no item left as is, no manual
 * step waiting. `--adopt` reconciles nothing else, so it never moves it.
 */
class Run {
  problems = 0;
  manual = 0;
  wrote = false;
  /** The files this run has written, from the root, for `stopped` to list. */
  readonly written = new Set<string>();
  /** The app's dependencies changed: the Product layer needs linking. */
  dependenciesChanged = false;
  /** The Product layer's own package.json was written: its dependencies, Loupe among them, need an install. */
  layerPackageJsonChanged = false;
  /**
   * The write of a new package.json over the one there, held until `generate` succeeds. Its `exports` map takes the
   * names this Loupe gives the Adapters, and a `generate` that refuses leaves the list with an older Loupe's.
   */
  private held: (() => void) | undefined;
  /** A line about a file or a touch point was printed since the last heading. */
  private printedItem = false;
  /** The hand edits a manual step asks for, as the Result's next steps name them. */
  private readonly edits: Step[] = [];

  constructor(
    readonly root: string,
    /** Where the Product layer is, and so what the app imports of it. */
    readonly place: LayerPlace,
    readonly ledger: Ledger,
    readonly io: InitIo,
    readonly upgrade: Upgrade | undefined,
    readonly options: InitOptions,
    /** The layout the ledger recorded where Next.js reads another: `init` leaves its mount where it is. */
    readonly ignored: IgnoredLayout | undefined,
    /** What the Result says: the files left as they are, and the upgrade once it finishes. */
    readonly found: InitFound,
    /** What installs here: its command goes in the Result's `install` steps. */
    readonly packageManager: PackageManager,
    /** The install's files with uncommitted changes, asked once the run has written. */
    readonly leftToCommit: () => string[],
  ) {}

  private record(): void {
    if (!saveLedger(this.root, this.place, this.ledger)) return;
    this.wrote = true;
    this.written.add(this.place.ledger);
  }

  private write(file: string, content: string): void {
    writeFileSync(path.join(this.root, file), content);
    this.wrote = true;
    this.written.add(file);
  }

  private setFile(entry: FileEntry): void {
    const files = (this.ledger.files ??= []);
    const at = files.findIndex((f) => f.path === entry.path);
    if (at === -1) files.push(entry);
    else files[at] = entry;
    this.record();
  }

  private setTouchPoint(entry: TouchPointEntry): void {
    const entries = (this.ledger.touchPoints ??= []);
    const at = entries.findIndex((t) => t.id === entry.id);
    if (at === -1) entries.push(entry);
    else entries[at] = entry;
    this.record();
  }

  /** Prints `heading`, then what `reconcile` prints under it, or that there was nothing to change. */
  section(heading: string, reconcile: () => void): void {
    this.io.out(heading);
    this.printedItem = false;
    reconcile();
    if (!this.printedItem) this.io.out("  Nothing to change.");
  }

  private item(text: string): void {
    this.printedItem = true;
    this.io.out(`  ${text}`);
  }

  productFile(file: string, content: string): void {
    const repoPath = `${this.place.path}/${file}`;
    const want = fileHash(content);
    const entry = this.ledger.files?.find((f) => f.path === file);
    const verdict = judgeLayerFile(this.root, repoPath, entry);
    const line = (mark: string, what: string) => this.item(`${mark} ${file.padEnd(14)}${what}`);

    if (verdict.kind !== "missing" && fileHash(verdict.text) === want) {
      if (entry?.sha256 !== want) {
        this.setFile({ path: file, sha256: want });
        line("✓", "already in place, recorded");
      }
      return;
    }
    // Only a file the ledger records as init's, unedited, may be overwritten.
    if (verdict.kind !== "missing" && !(verdict.kind === "intact" && verdict.by === "init")) {
      this.problems += 1;
      this.found.leftAsIs.push(repoPath);
      const edited = verdict.kind === "drift" && verdict.by === "init";
      line("✗", edited ? "edited by hand since loupe init wrote it; left as is" : "not written by loupe init; left as is");
      this.io.err(`    Restore ${repoPath} with git, or move it away, then rerun loupe init.`);
      return;
    }
    // Missing, or ours and unedited but out of date: recorded first, then written.
    const write = () => {
      this.setFile({ path: file, sha256: want });
      this.write(repoPath, content);
      if (file === "package.json") this.layerPackageJsonChanged = true;
      line("+", verdict.kind === "missing" ? (entry ? "restored" : "written") : "updated");
    };
    if (file === "package.json" && verdict.kind !== "missing") {
      this.held = write;
      line("·", "to update, once loupe generate has run");
    } else write();
  }

  /** Writes the Product layer's package.json, where one there before waited for `generate`. */
  releaseHeld(): void {
    this.held?.();
    this.held = undefined;
  }

  touchPoint(tp: TouchPoint): void {
    const entry = this.ledger.touchPoints?.find((t) => t.id === tp.id);
    const verdict = judgeTouchPoint(this.root, this.ledger, entry, tp);
    const line = this.lineFor(tp);
    const edit = editOf(verdict);
    if (edit) {
      const ignored = this.ignoredFor(tp);
      if (ignored) this.unread(tp, ignored, line);
      else this.apply(tp, edit.text, line, edit.verb);
      return;
    }

    switch (verdict.kind) {
      case "intact":
        if (entry && this.followMove(tp, entry, verdict.claim.hash, line)) return;
        // A hash an earlier Loupe recorded, in another form of the same edit.
        if (entry && verdict.claim.hash !== entry.sha256) {
          this.setTouchPoint({ ...entry, sha256: verdict.claim.hash });
          line("✓", "recorded again, as this Loupe records it");
        }
        return;
      case "drift":
        this.problems += 1;
        this.found.leftAsIs.push(tp.file);
        line("✗", "changed since loupe init recorded it; left as is");
        return;
      case "pending":
      case "unclaimed": {
        const { claim } = verdict;
        if (!claim) throw new Error(`${tp.id}: a verdict with no Loupe edit is one to make`);
        if (claim.found.exact) {
          // Exactly what init writes. A pending manual step stays `manual`: a person made it.
          this.setTouchPoint({ id: tp.id, file: tp.file, mode: entry ? "manual" : "auto", sha256: claim.hash });
          line("✓", entry ? "adopted (manual)" : "already in place, recorded");
          return;
        }
        this.setTouchPoint({ id: tp.id, file: tp.file, mode: "manual", sha256: null });
        this.manual += 1;
        line("!", entry ? "edited by hand; check it, then adopt it" : "has a Loupe edit init didn't write");
        this.printManual(tp, "Check it against these instructions, then run loupe init --adopt:");
        return;
      }
      case "missing":
      case "not-loupes":
        throw new Error(`${tp.id}: a ${verdict.kind} file is one to edit`);
      case "unrecognised":
        throw new Error(`${tp.id}: judged without its touch point`);
    }
  }

  /** `--adopt`: records a hand-made Loupe edit; touches no file but the ledger. */
  adopt(tp: TouchPoint): void {
    const entry = this.ledger.touchPoints?.find((t) => t.id === tp.id);
    const verdict = judgeTouchPoint(this.root, this.ledger, entry, tp);
    const line = this.lineFor(tp);
    const ignored = editOf(verdict) && this.ignoredFor(tp);
    if (ignored) {
      this.unread(tp, ignored, line);
      return;
    }
    if (entry && verdict.kind === "intact" && this.followMove(tp, entry, verdict.claim.hash, line)) return;
    const pending = entry
      ? entry.mode === "manual" && verdict.kind === "pending"
      : verdict.kind === "unclaimed" && !verdict.claim.found.exact;
    if (!pending) return;
    const claim = claimOf(verdict);
    if (!claim || claim.found.outdated) {
      this.manual += 1;
      line("!", claim ? "still has an older Loupe's edit, which isn't this one's" : "no Loupe edit found to adopt");
      this.printManual(tp, "Make this edit by hand, then rerun loupe init --adopt:");
      return;
    }
    this.setTouchPoint({ id: tp.id, file: tp.file, mode: "manual", sha256: claim.hash });
    line("✓", "adopted (manual)");
  }

  /** A line about `tp`: a mark, then what happened to it. */
  private lineFor(tp: TouchPoint): Line {
    return (mark, what) => this.item(`${mark} ${tp.id.padEnd(13)}${tp.file}: ${what}`);
  }

  /** The ignored layout, when this is the root layout and the mount would have to be made: said instead, not made. */
  private ignoredFor(tp: TouchPoint): IgnoredLayout | undefined {
    return tp.id === "root-layout" ? this.ignored : undefined;
  }

  /**
   * The mount is in a layout Next.js ignores, so it never shows: a manual step, with `tp.file` the layout Next.js
   * reads. Nothing is written for it: the ledger keeps naming the file the mount is in, which `remove` takes
   * it out of and `doctor` fails, until it is moved.
   */
  private unread(tp: TouchPoint, ignored: IgnoredLayout, line: Line): void {
    this.manual += 1;
    line("!", `manual step needed: Next.js doesn't read ${ignored.recorded} while ${path.posix.dirname(tp.file)} exists`);
    // The step names the layout to mount in, and stands alone in the Result: the old mount is named in its snippet.
    const takeOut = `Then take the old mount out: in ${ignored.recorded}, ${tp.revertByHand}.`;
    this.printManual(tp, `Move the mount there from ${ignored.recorded}, then run loupe init --adopt:`, [takeOut]);
  }

  /** The ledger recorded `entry` at another file than the one the Setup names, and the mount is there: the record follows it. */
  private followMove(tp: TouchPoint, entry: TouchPointEntry, hash: string, line: Line): boolean {
    if (entry.file === tp.file) return false;
    this.setTouchPoint({ ...entry, file: tp.file, sha256: hash });
    line("✓", `moved here from ${entry.file}`);
    return true;
  }

  private apply(tp: TouchPoint, text: string | undefined, line: Line, verb: string): void {
    const link = tp.id === "next-config" ? linkedAway(this.root, tp.file) : undefined;
    const applied = link === undefined ? tp.apply(text) : { unexpected: `${tp.file} is a link to ${link}, and its imports are resolved from there.` };
    if ("unexpected" in applied) {
      this.setTouchPoint({ id: tp.id, file: tp.file, mode: "manual", sha256: null });
      this.manual += 1;
      line("!", `manual step needed: ${applied.unexpected}`);
      this.printManual(tp, "Make this edit by hand, then run loupe init --adopt:");
      return;
    }
    const found = tp.find(applied.text);
    this.setTouchPoint({ id: tp.id, file: tp.file, mode: "auto", sha256: found ? sha256(found.canonical) : null });
    this.write(tp.file, applied.text);
    if (tp.role === "adds-dependencies") this.dependenciesChanged = true;
    line("+", verb ? `${verb}: ${applied.summary}` : applied.summary);
  }

  /** `stepOnly`: what the `edit` step's snippet says beside the edit, where `lead` says it for the lines. */
  private printManual(tp: TouchPoint, lead: string, stepOnly: string[] = []): void {
    this.io.out(`    ${lead}`);
    const byHand = tp.applyByHand(readText(this.root, tp.file));
    for (const l of byHand) this.io.out(`    ${l}`);
    this.edits.push({ kind: "edit", file: tp.file, snippet: [...byHand, ...stepOnly].join("\n") });
  }

  /** The Result's next steps for what is still to do by hand: each edit, then `--adopt` to record them. */
  private manualSteps(): Step[] {
    return this.manual === 0 ? [] : [...this.edits, initStep(this.found, "--adopt")];
  }

  /** The install, when this run changed what the app or the Product layer depend on. */
  private linkSteps(): Step[] {
    return this.dependenciesChanged || this.layerPackageJsonChanged ? [installStep(this.packageManager)] : [];
  }

  /**
   * The end of an upgrade: says which files to commit, and returns the step that does. They are the install's files git
   * has as uncommitted, an earlier run's among them, and the lockfile where an install follows.
   */
  private printCommitStep(installs: boolean): Step[] {
    const files = [...new Set([...this.leftToCommit(), ...(installs ? [this.packageManager.lockfile] : [])])].sort();
    if (files.length === 0) return [];
    this.io.out("Then commit what isn't committed yet:");
    for (const file of files) this.io.out(`  ${file}`);
    return [{ kind: "commit", files }];
  }

  /** What an upgrade that can't finish yet says, and nothing otherwise. */
  private unfinished(why: string): string | undefined {
    const { upgrade } = this;
    return upgrade && `${this.place.ledger} stays at Loupe ${upgrade.from} ${why}. Then rerun loupe init to finish upgrading to ${upgrade.to}.`;
  }

  /** Says so when items were left as they are, and whether any were. */
  private printProblems(): boolean {
    const { io, problems } = this;
    if (problems === 0) return false;
    io.err(`${problems} item${problems === 1 ? "" : "s"} need${problems === 1 ? "s" : ""} attention; loupe init never overwrites them.`);
    const line = this.unfinished("until they are resolved");
    if (line) io.err(line);
    return true;
  }

  private printManualCount(): void {
    if (this.manual === 0) return;
    this.io.out(
      `${this.manual} manual step${this.manual === 1 ? "" : "s"} needed. After making ${this.manual === 1 ? "it" : "them"}, run loupe init --adopt.`,
    );
  }

  private printLinkStep(): void {
    if (!this.dependenciesChanged && !this.layerPackageJsonChanged) return;
    // The app depends on the package, which an install links, or in a single app on Loupe alone.
    const does = this.place.kind === "folder" ? `install ${NPM_PACKAGE}` : `link ${this.place.name}`;
    this.io.out(`Next: run ${commandText(this.packageManager.install())} to ${does}. Loupe never writes the lockfile.`);
  }

  /**
   * `generate` failed, after everything else: says what this run wrote and how to pick up. Those writes are
   * uncommitted, so a plain rerun would stop at the dirty-tree rule; `--adopt` doesn't ask it.
   */
  stopped(): [number, InitEnd] {
    const { io, written, options } = this;
    io.out("");
    if (!this.printProblems()) {
      const line = this.unfinished("until loupe generate succeeds");
      if (line) io.err(line);
    }
    this.printManualCount();
    this.printLinkStep();
    if (written.size === 0) io.err("loupe generate failed. loupe init had nothing else to write.");
    else {
      io.err("loupe generate failed. Before it, loupe init wrote:");
      for (const file of [...written].sort()) io.err(`  ${file}`);
    }
    const flag = options.adopt ? " --adopt" : written.size > 0 || options.allowDirty ? " --allow-dirty" : "";
    io.err(`Nothing is lost. Fix what generate reported above, then run loupe init${flag} again: it picks up where it stopped.`);
    // The rerun says again what is still to do by hand, but not the install this run made necessary.
    const rerun = initStep(this.found, ...(flag ? [flag.trim()] : []));
    return [1, { verdict: { outcome: "generate-failed" }, next: [rerun, ...this.linkSteps()] }];
  }

  finish(): [number, InitEnd] {
    const { io } = this;
    io.out("");
    const { upgrade } = this;
    if (this.printProblems()) {
      // Once they are resolved, a rerun: `--adopt` while manual steps wait too.
      const next = this.manual > 0 ? this.manualSteps() : [initStep(this.found)];
      return [1, { verdict: { outcome: "needs-attention" }, next }];
    }
    const upgraded = upgrade !== undefined && this.manual === 0 && !this.options.adopt;
    if (upgraded) {
      this.ledger.loupe = { package: NPM_PACKAGE, version: upgrade.to };
      this.record();
      if (this.found.upgrade) this.found.upgrade.finished = true;
    }
    const rerun = upgrade && !upgraded && this.manual === 0 ? `Rerun loupe init to finish upgrading to ${upgrade.to}.` : undefined;
    const rerunSteps: Step[] = rerun ? [initStep(this.found)] : [];
    if (!this.wrote && this.manual === 0) {
      io.out(`Nothing to do: everything matches ${this.place.ledger}.`);
      if (rerun) io.out(rerun);
      return [0, { verdict: { outcome: "ok" }, next: rerunSteps }];
    }
    // A manual step that is only said, as for a mount in a layout Next.js ignores, writes nothing.
    if (this.wrote) io.out(`Recorded in ${this.place.ledger}.`);
    if (upgraded) io.out(`Upgraded from Loupe ${upgrade.from} to ${upgrade.to}.`);
    // A single app's folder pins nothing: the app's own bump was installed before this run.
    const layerToInstall = upgraded && this.place.kind === "package";
    if (layerToInstall) {
      // The layer's package.json pins the new version, and nothing installs it: until an install
      // runs, the layer keeps resolving the old Loupe and a frozen-lockfile install fails. A rerun after
      // a blocked upgrade writes nothing more, so this can't wait for a write to happen.
      const install = commandText(this.packageManager.install());
      io.out(`Next: run ${install} so ${this.place.name} resolves Loupe ${upgrade.to}. Loupe never writes the lockfile.`);
    } else {
      this.printLinkStep();
    }
    const steps: Step[] = layerToInstall ? [installStep(this.packageManager)] : this.linkSteps();
    if (upgraded) steps.push(...this.printCommitStep(steps.length > 0));
    if (this.manual > 0) {
      this.printManualCount();
      const line = this.unfinished("until the manual steps are recorded");
      if (line) io.out(line);
      return [EXIT_MANUAL, { verdict: { outcome: "manual-step" }, next: [...steps, ...this.manualSteps()] }];
    }
    if (rerun) io.out(rerun);
    return [0, { verdict: { outcome: "ok" }, next: [...steps, ...rerunSteps] }];
  }
}

/**
 * `editRefusal`, for the first of `points` this run would write: not the root layout when the ledger's mount is in one
 * Next.js ignores. One inside the repo is left to the run. One a link leads out is read only when it is a plain file of
 * the size such a file has, and refused unread otherwise.
 */
function editedFileRefusal(root: string, setup: Setup, points: readonly TouchPoint[], ledger: Ledger): string | undefined {
  const ignored = ignoredLayout(root, setup, ledger) !== undefined;
  for (const tp of points) {
    if (ignored && tp.id === "root-layout") continue;
    const leaving = editRefusal(root, tp.file);
    if (!leaving) continue;
    if (!readableOutside(root, tp.file)) return leaving;
    const entry = ledger.touchPoints?.find((t) => t.id === tp.id);
    const edit = editOf(judgeTouchPoint(root, ledger, entry, tp));
    // A file init can't edit gets a manual step, which writes nothing there.
    if (edit && !("unexpected" in tp.apply(edit.text))) return leaving;
  }
  return undefined;
}

/**
 * The file `config`, the app's Next config, is a link to, where Next resolves its imports from that file's folder and
 * not the app's (`doctor` checks from there too): an import of the Product layer written into it may not be found.
 */
function linkedAway(root: string, config: string): string | undefined {
  const file = path.join(root, config);
  if (!existsSync(file)) return undefined;
  const real = resolvedFromFile(file);
  if (real === file || path.dirname(real) === realpathSync(path.dirname(file))) return undefined;
  return path.relative(realpathSync(root), real).split(path.sep).join("/");
}
