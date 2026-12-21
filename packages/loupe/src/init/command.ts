// `loupe init`: the compatibility check, then the Product layer,
// the four touch points and `generate`, each init-written file recorded in the
// ledger before it is written. It never runs the package manager, so it never writes the lockfile.

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { type CheckIo, checkCompatibility } from "../compat/check.js";
import { declaredRange, type PackageJson, readJson, repoRootOrHere } from "../compat/repo.js";
import { type Setup, type SetupDesignSystem, type SetupFiles, setupFiles } from "../compat/setup.js";
import { LOCKFILE, NOTHING_WRITTEN, openGuard } from "../dirty-tree.js";
import { type GenerateResult, runGenerate } from "../generate/command.js";
import { NPM_PACKAGE, PRODUCT_LAYER } from "../names.js";
import { compareVersions, version as installedVersion } from "../version.js";
import {
  claimOf,
  editOf,
  type FileEntry,
  formatTooNew,
  type IgnoredLayout,
  ignoredLayout,
  installRefusal,
  judgeLayerFile,
  judgeTouchPoint,
  layoutRefusal,
  LEDGER_FORMAT_VERSION,
  LEDGER_PATH,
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
import { productLayerFiles } from "./product-layer.js";
import { fileHash, sha256 } from "./syntax.js";
import type { TouchPoint } from "./touch-points.js";
import { touchPoints } from "./touch-points/list.js";

export type InitOptions = { app?: string; allowDirty: boolean; adopt: boolean; help?: boolean };

/** A touch point needs a hand edit, then `loupe init --adopt`. */
export const EXIT_MANUAL = 2;

export const initUsage = `Usage: loupe init [options]

Runs the compatibility check, creates the Product layer (${PRODUCT_LAYER.path}),
makes four edits (the app's package.json, next.config.ts, the root layout and the
Biome config), then runs loupe generate. Each edit is recorded in ${LEDGER_PATH}.
A rerun writes only what is missing; with a newer Loupe installed, it upgrades
the install. Loupe never writes the lockfile.

Options:
  --app <dir>      the app to install into (asked when there are several)
  --adopt          record touch points you edited by hand after a "manual step" message,
                   then run generate; edits nothing else
  --allow-dirty    proceed although a touch point, the lockfile or the Product layer has uncommitted changes

Exit codes: 0 done · 1 refused or something needs attention · ${EXIT_MANUAL} a manual step is needed`;

export function parseInitArgs(argv: readonly string[]): InitOptions | string {
  const options: InitOptions = { allowDirty: false, adopt: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i] ?? "";
    if (arg === "--allow-dirty") options.allowDirty = true;
    else if (arg === "--adopt") options.adopt = true;
    else if (arg === "-h" || arg === "--help") options.help = true;
    else if (arg === "--app") {
      const value = argv[i + 1];
      if (value === undefined || value.startsWith("--")) return "--app needs a directory, such as --app apps/app.";
      options.app = value;
      i += 1;
    } else if (arg.startsWith("--app=")) options.app = arg.slice("--app=".length);
    else return `Unknown option: ${arg}`;
  }
  return options;
}

export type InitIo = CheckIo & { cwd: string; nodeVersion: string; version?: string };

export async function runInit(options: InitOptions, io: InitIo): Promise<number> {
  const version = io.version ?? installedVersion;
  const root = repoRootOrHere(io.cwd);
  const guard = openGuard("init", root, options.allowDirty, io);
  if (!guard) return 1;

  let ledger: Ledger;
  try {
    ledger = readLedger(root);
  } catch (error) {
    if (!(error instanceof LedgerError)) throw error;
    io.err(error.message);
    return 1;
  }
  // A newer format is refused first: its fields may mean something else.
  const refused = formatTooNew(ledger, version) ?? pathRefusal(root, ledger);
  if (refused) {
    io.err(refused);
    io.out(NOTHING_WRITTEN);
    return 1;
  }
  // A newer Loupe is an upgrade: init reconciles every item, then moves the recorded version (ADR 0001).
  const recorded = ledger.loupe?.version;
  const order = recorded === undefined ? 0 : compareVersions(version, recorded);
  if (order < 0) {
    io.err(`${LEDGER_PATH} was written by Loupe ${recorded}; this is ${version}.`);
    io.err(`Install ${NPM_PACKAGE}@${recorded}.`);
    io.out(NOTHING_WRITTEN);
    return 1;
  }
  const upgrade: Upgrade | undefined = recorded !== undefined && order > 0 ? { from: recorded, to: version } : undefined;

  const knownApp = options.app ?? ledger.productLayer?.app;
  // The bump comes first: a newer Loupe run through `pnpm dlx` must not move an app still pinned to the old one.
  // Only a plain version is checked; a `catalog:` or `workspace:` pin is the person's own way to name it.
  if (upgrade && knownApp !== undefined) {
    const pin = declaredRange(readJson<PackageJson>(path.join(root, knownApp, "package.json")) ?? {}, NPM_PACKAGE);
    if (pin === undefined || (/^\d/.test(pin) && pin !== version)) {
      io.err(`${knownApp}/package.json has ${NPM_PACKAGE} ${pin ?? "missing"}, and this is Loupe ${version}.`);
      io.err(`To upgrade, set it to ${version}, run pnpm install, commit, then rerun loupe init.`);
      io.out(NOTHING_WRITTEN);
      return 1;
    }
  }
  // Guards the files a run would change.
  const bump = upgrade && knownApp !== undefined ? { ...upgrade, bumped: [LOCKFILE, path.posix.join(knownApp, "package.json")] } : undefined;
  const refusesDirty = (files: SetupFiles): boolean =>
    guard.refuses(protectedPaths(files, version), { upgrade: bump, pending: pendingFiles(ledger) });
  // Before the check, so a refusal records nothing, and again from `proceed`: once the app is known, and after a yes.
  // `--adopt` writes only the ledger and generate's output, so it skips this.
  if (!options.adopt && refusesDirty(setupFiles(root, knownApp))) return 1;

  const ledgerBefore = readText(root, LEDGER_PATH);
  // What init can't go on without, settled before the check asks for its yes, so a refusal leaves nothing written.
  let needs: { designSystem: SetupDesignSystem; react: string; next: string } | undefined;
  const proceed = (setup: Setup): boolean => {
    const app = setup.app.dir;
    const refuse = (why: string | undefined): boolean => {
      if (why === undefined) return false;
      io.err(why);
      io.out(NOTHING_WRITTEN);
      return true;
    };
    if (refuse(installRefusal(root, app))) return false;
    // Again: only now is the app known where the ledger and `--app` named none, and a file may have been saved
    // while the check waited for its yes. Before the layout is looked into: a file replaced by a folder can't be read.
    if (!options.adopt && refusesDirty(setup)) return false;
    // The ledger as it is now, which the run goes on with: a branch switched during the question may have changed it.
    let current: Ledger;
    try {
      current = readLedger(root);
    } catch (error) {
      if (!(error instanceof LedgerError)) throw error;
      io.err(error.message);
      io.out(NOTHING_WRITTEN);
      return false;
    }
    if (refuse(pathRefusal(root, current))) return false;
    if (!options.adopt && refuse(editedLayoutRefusal(root, setup, current, version))) return false;
    const { designSystem } = setup;
    const { react, next } = setup.app.declares;
    if (!designSystem || !react || !next) {
      io.err(designSystem ? `${app}/package.json must list react and next.` : `Couldn't tell which design system ${app} uses.`);
      io.out(NOTHING_WRITTEN);
      return false;
    }
    needs = { designSystem, react, next };
    return true;
  };
  const check = await checkCompatibility({
    cwd: root,
    app: knownApp,
    mode: "full",
    nodeVersion: io.nodeVersion,
    io,
    proceed,
  });
  const { setup } = check;
  if (!check.ok || !setup || !needs) return 1;
  const app = setup.app.dir;
  const checkWroteLedger = readText(root, LEDGER_PATH) !== ledgerBefore;
  // The check may have just recorded a yes in the ledger.
  ledger = readLedger(root);
  const { designSystem, react, next } = needs;
  io.out("");

  const protocol = setup.app.workspaceProtocol ?? "workspace:*";

  // A mount an older init put in a layout Next.js ignores: said, never moved.
  const run = new Run(root, ledger, io, upgrade, options, ignoredLayout(root, setup, ledger));
  // That yes is uncommitted too, so a stop after it names the ledger among what was written.
  if (checkWroteLedger) run.written.add(LEDGER_PATH);
  run.ledger.formatVersion ??= LEDGER_FORMAT_VERSION;
  // A first install records its version up front; an upgrade moves it last (Run.finish).
  run.ledger.loupe ??= { package: NPM_PACKAGE, version };
  run.ledger.productLayer = { app, name: PRODUCT_LAYER.name, path: PRODUCT_LAYER.path };
  const points = touchPoints({ ...setup, version, workspaceProtocol: protocol });

  if (options.adopt) {
    io.out("Touch points");
    for (const tp of points) run.adopt(tp);
    if (!run.wrote && run.manual === 0) io.out("  Nothing to adopt.");
  } else {
    io.out(`Product layer ${PRODUCT_LAYER.path} (${PRODUCT_LAYER.name})`);
    const files = productLayerFiles({ version, designSystem: designSystem.name, workspaceProtocol: protocol, react, next });
    for (const [file, content] of files) run.productFile(file, content);
    if (run.problems > 0) return run.finish();

    io.out("");
    io.out("Touch points");
    for (const tp of points) run.touchPoint(tp);
  }
  io.out("");

  // Last: its meta hashes the app's sources, the edited touch points included.
  let generated: GenerateResult;
  try {
    generated = runGenerate(
      {
        out: PRODUCT_LAYER.path,
        designSystem: designSystem.dir,
        // The Setup's: what the check graded. Without one, generate finds it the same way.
        components: designSystem.components ?? undefined,
        app,
        specifier: PRODUCT_LAYER.name,
        root,
        check: false,
        verbose: false,
      },
      root,
    );
  } catch (error) {
    io.err(error instanceof Error ? error.message : String(error));
    return run.stopped();
  }
  for (const line of generated.lines) (generated.ok ? io.out : io.err)(line);
  if (!generated.ok) return run.stopped();
  if (generated.changes.length > 0) run.wrote = true;

  return run.finish();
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
  /** The Product layer's own package.json was written: its dependencies and Loupe peer need an install. */
  layerPackageJsonChanged = false;

  constructor(
    readonly root: string,
    readonly ledger: Ledger,
    readonly io: InitIo,
    readonly upgrade: Upgrade | undefined,
    readonly options: InitOptions,
    /** The layout the ledger recorded where Next.js reads another: `init` leaves its mount where it is. */
    readonly ignored: IgnoredLayout | undefined,
  ) {}

  private record(): void {
    if (!saveLedger(this.root, this.ledger)) return;
    this.wrote = true;
    this.written.add(LEDGER_PATH);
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

  productFile(file: string, content: string): void {
    const repoPath = `${PRODUCT_LAYER.path}/${file}`;
    const want = fileHash(content);
    const entry = this.ledger.files?.find((f) => f.path === file);
    const verdict = judgeLayerFile(this.root, repoPath, entry);
    const line = (mark: string, what: string) => this.io.out(`  ${mark} ${file.padEnd(14)}${what}`);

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
      const edited = verdict.kind === "drift" && verdict.by === "init";
      line("✗", edited ? "edited by hand since loupe init wrote it; left as is" : "not written by loupe init; left as is");
      this.io.err(`    Restore ${repoPath} with git, or move it away, then rerun loupe init.`);
      return;
    }
    // Missing, or ours and unedited but out of date: recorded first, then written.
    this.setFile({ path: file, sha256: want });
    this.write(repoPath, content);
    if (file === "package.json") this.layerPackageJsonChanged = true;
    line("+", verdict.kind === "missing" ? (entry ? "restored" : "written") : "updated");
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
        // A hash Loupe 0.0.4 or earlier recorded, with the Loupe version in it.
        if (entry && verdict.claim.hash !== entry.sha256) {
          this.setTouchPoint({ ...entry, sha256: verdict.claim.hash });
          line("✓", "recorded again, without Loupe's version in its hash");
        }
        return;
      case "drift":
        this.problems += 1;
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
    if (!claim) {
      this.manual += 1;
      line("!", "no Loupe edit found to adopt");
      this.printManual(tp, "Make this edit by hand, then rerun loupe init --adopt:");
      return;
    }
    this.setTouchPoint({ id: tp.id, file: tp.file, mode: "manual", sha256: claim.hash });
    line("✓", "adopted (manual)");
  }

  /** A line about `tp`: a mark, then what happened to it. */
  private lineFor(tp: TouchPoint): Line {
    return (mark, what) => this.io.out(`  ${mark} ${tp.id.padEnd(13)}${tp.file}: ${what}`);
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
    this.printManual(tp, `Move the mount there from ${ignored.recorded}, then run loupe init --adopt:`);
  }

  /** The ledger recorded `entry` at another file than the one the Setup names, and the mount is there: the record follows it. */
  private followMove(tp: TouchPoint, entry: TouchPointEntry, hash: string, line: Line): boolean {
    if (entry.file === tp.file) return false;
    this.setTouchPoint({ ...entry, file: tp.file, sha256: hash });
    line("✓", `moved here from ${entry.file}`);
    return true;
  }

  private apply(tp: TouchPoint, text: string | undefined, line: Line, verb: string): void {
    const applied = tp.apply(text);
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

  private printManual(tp: TouchPoint, lead: string): void {
    this.io.out(`    ${lead}`);
    for (const l of tp.applyByHand) this.io.out(`    ${l}`);
  }

  /** What an upgrade that can't finish yet says, and nothing otherwise. */
  private unfinished(why: string): string | undefined {
    const { upgrade } = this;
    return upgrade && `${LEDGER_PATH} stays at Loupe ${upgrade.from} ${why}. Then rerun loupe init to finish upgrading to ${upgrade.to}.`;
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
    this.io.out(`Next: run pnpm install to link ${PRODUCT_LAYER.name}. Loupe never writes the lockfile.`);
  }

  /**
   * `generate` failed, after everything else: says what this run wrote and how to pick up. Those writes are
   * uncommitted, so a plain rerun would stop at the dirty-tree rule; `--adopt` doesn't ask it.
   */
  stopped(): number {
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
    return 1;
  }

  finish(): number {
    const { io } = this;
    io.out("");
    const { upgrade } = this;
    if (this.printProblems()) return 1;
    const upgraded = upgrade !== undefined && this.manual === 0 && !this.options.adopt;
    if (upgraded) {
      this.ledger.loupe = { package: NPM_PACKAGE, version: upgrade.to };
      this.record();
    }
    const rerun = upgrade && !upgraded && this.manual === 0 ? `Rerun loupe init to finish upgrading to ${upgrade.to}.` : undefined;
    if (!this.wrote && this.manual === 0) {
      io.out(`Nothing to do: everything matches ${LEDGER_PATH}.`);
      if (rerun) io.out(rerun);
      return 0;
    }
    // A manual step that is only said, as for a mount in a layout Next.js ignores, writes nothing.
    if (this.wrote) io.out(`Recorded in ${LEDGER_PATH}.`);
    if (upgraded) io.out(`Upgraded from Loupe ${upgrade.from} to ${upgrade.to}.`);
    if (upgraded) {
      // The layer's package.json pins the new version as a peer, and nothing installs it: until pnpm install
      // runs, the layer keeps resolving the old Loupe and `pnpm install --frozen-lockfile` fails. A rerun after
      // a blocked upgrade writes nothing more, so this can't wait for a write to happen.
      io.out(`Next: run pnpm install so ${PRODUCT_LAYER.name} resolves Loupe ${upgrade.to}, then commit pnpm-lock.yaml. Loupe never writes the lockfile.`);
    } else {
      this.printLinkStep();
    }
    if (this.manual > 0) {
      this.printManualCount();
      const line = this.unfinished("until the manual steps are recorded");
      if (line) io.out(line);
      return EXIT_MANUAL;
    }
    if (rerun) io.out(rerun);
    return 0;
  }
}

/**
 * `layoutRefusal`, for the layout this run would write: the Setup's, unless the ledger's mount is in one Next.js
 * ignores. One inside the repo is left to the run. One a link leads out is read only when it is a plain file of the
 * size a layout has, and refused unread otherwise.
 */
function editedLayoutRefusal(root: string, setup: Setup, ledger: Ledger, version: string): string | undefined {
  if (ignoredLayout(root, setup, ledger)) return undefined;
  const layout = touchPoints({ ...setup, version, workspaceProtocol: "" }).find((t) => t.id === "root-layout");
  const leaving = layout && layoutRefusal(root, layout.file);
  if (!layout || !leaving) return undefined;
  if (!readableOutside(root, layout.file)) return leaving;
  const entry = ledger.touchPoints?.find((t) => t.id === layout.id);
  const edit = editOf(judgeTouchPoint(root, ledger, entry, layout));
  // A layout init can't edit gets a manual step, which writes nothing there.
  return edit && !("unexpected" in layout.apply(edit.text)) ? leaving : undefined;
}

/** The files whose uncommitted changes stop `init`: what it may write, and the lockfile. */
function protectedPaths(files: SetupFiles, version: string): string[] {
  // Without the app, only the touch points at the root are known yet.
  const points = touchPoints({ ...files, version, workspaceProtocol: "" });
  return [LOCKFILE, `${PRODUCT_LAYER.path}/`, ...points.map((t) => t.file)];
}
