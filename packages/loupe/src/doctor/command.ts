// `loupe doctor`: the read-only checks of an install, and
// with `--build`, a production build scanned for any trace of Loupe. Plain
// `doctor` writes nothing at all: drift is listed, never repaired.

import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from "node:fs";
import path from "node:path";
import { ADAPT_LIST_FORMAT_VERSION, parseAdaptList } from "../adapt-list.js";
import { installText, type PrintedCommand } from "../command-line.js";
import { checkCompatibility } from "../compat/check.js";
import { dependencyNames, type PackageJson, packageManagerAt, readJson, repoRootOrHere } from "../compat/repo.js";
import { isRecordedOwn, type SetupFiles, setupFiles } from "../compat/setup.js";
import { resultItems } from "../compat/check-result.js";
import { missingLayerAdvice } from "../format-notice.js";
import { runGenerate } from "../generate/command.js";
import { GENERATE_FORMAT_VERSION } from "../generate/header.js";
import { uncommittedInstall } from "../init/guarded.js";
import { initStep } from "../init/init-result.js";
import {
  asRecorded,
  formatTooNew,
  type IgnoredLayout,
  ignoredLayout,
  judgeLayerFile,
  judgeTouchPoint,
  type Ledger,
  LEDGER_FORMAT_VERSION,
  LedgerError,
  notInits,
  pathRefusal,
  readLedger,
} from "../init/ledger.js";
import { touchPoints } from "../init/touch-points/list.js";
import { type LayerPlace, placeAt } from "../layer-place.js";
import { formatOf, generateCommand, type LayerPaths, writeAgainCommand } from "../layer-status.js";
import { compare } from "../meta/sources.js";
import { NPM_PACKAGE } from "../names.js";
import type { PackageManager } from "../package-manager/package-manager.js";
import {
  assemble,
  type DoctorArea,
  type DoctorDetails,
  type DoctorFinding,
  type CommandRun,
  type DoctorResultData,
  installStep,
  refusedFor,
  type Step,
  type Verdict,
} from "../result.js";
import { compareVersions, version as installedVersion } from "../version.js";
import { type BuildRunner, nextBuild, scanBuild } from "./build.js";
import { configImport } from "./config-import.js";

export type DoctorOptions = { build: boolean; json: boolean; help?: boolean };

export type DoctorIo = {
  out: (line: string) => void;
  err: (line: string) => void;
  cwd: string;
  nodeVersion: string;
  /** The running CLI's version; the installed one by default. */
  version?: string;
  /** Runs `next build` in the app; tests replace it. */
  build?: BuildRunner;
};

export const doctorUsage = (place: LayerPlace) => `Usage: loupe doctor [--build]

Checks the install recorded in ${place.ledger} and writes nothing: the
compatibility check, the Loupe versions, the four touch points, the Product
layer's files, and what the Product layer must resolve. A touch point or a
generated file changed by hand is listed as drift and left as it is.

Options:
  --build   also run \`next build\` in the app, under Node, and scan .next for any
            trace of Loupe. This writes the app's .next, as any build does, and
            Next may also rewrite next-env.d.ts or tsconfig.json.
  --json    write one Result (result.schema.json) to standard output, and the lines,
            next build's included, to standard error

Exit codes: 0 healthy · 1 something needs attention`;

export function parseDoctorArgs(argv: readonly string[]): DoctorOptions | string {
  const options: DoctorOptions = { build: false, json: false };
  for (const arg of argv) {
    if (arg === "--build") options.build = true;
    else if (arg === "--json") options.json = true;
    else if (arg === "-h" || arg === "--help") options.help = true;
    else return `Unknown option: ${arg}`;
  }
  return options;
}

/**
 * Items listed under a heading; a failure is a problem, a warning is not. Each is kept for the Result too, under the
 * heading's area, with the next steps its advice names where a step can say it.
 */
class Report {
  readonly problems: DoctorFinding[] = [];
  readonly warnings: DoctorFinding[] = [];
  private readonly steps: Step[] = [];
  /** Until the first heading: the compatibility check's lines. */
  private area: DoctorArea = "check";

  constructor(readonly io: DoctorIo) {}

  heading(text: string, area: DoctorArea): void {
    this.area = area;
    this.io.out("");
    this.io.out(text);
  }
  ok(text: string): void {
    this.io.out(`  ✓ ${text}`);
  }
  /** `advice` follows `details` and is never cut short with them: it says what to do about every one. */
  warn(text: string, details: string[] = [], advice: string[] = []): void {
    this.warnings.push({ area: this.area, text });
    this.io.out(`  ! ${text}`);
    this.list(details, advice);
  }
  fail(text: string, details: string[] = [], advice: string[] = [], steps: Step[] = []): void {
    this.found(text, steps);
    this.io.out(`  ✗ ${text}`);
    this.list(details, advice);
  }
  /** A problem whose lines were printed already, as the check prints its own. */
  found(text: string, steps: Step[] = []): void {
    this.problems.push({ area: this.area, text });
    for (const step of steps) {
      if (!this.steps.some((s) => JSON.stringify(s) === JSON.stringify(step))) this.steps.push(step);
    }
  }
  /** The steps the problems' advice names, each once, in the order found. */
  next(): Step[] {
    return [...this.steps];
  }
  note(text: string): void {
    this.io.out(`    ${text}`);
  }
  private list(details: string[], advice: string[]): void {
    for (const d of details.slice(0, 20)) this.note(d);
    if (details.length > 20) this.note(`… and ${details.length - 20} more`);
    for (const line of advice) this.note(line);
  }
}

/** How one `doctor` run ended: its exit code, and the Result it returns, built only when asked for. */
export type DoctorRun = CommandRun<DoctorResultData>;

/** One `doctor` run: its exit code, and its Result (ADR 0014), built from what it found. It never asks or writes. */
export async function runDoctor(options: DoctorOptions, io: DoctorIo): Promise<DoctorRun> {
  const version = io.version ?? installedVersion;
  const root = repoRootOrHere(io.cwd);
  const details: DoctorDetails = { app: null, items: [], problems: [], warnings: [], build: false };
  // Read at the root, as the Setup reads it: the check refuses an app its install outlived, with no Setup, and the
  // advice is still an install.
  const packageManager = packageManagerAt(root);
  const end = (code: number, verdict: Verdict, next: Step[] = []): DoctorRun => ({
    code,
    result: () => assemble("doctor", version, verdict, [], next, details, packageManager),
  });
  let place: LayerPlace;
  let ledger: Ledger;
  try {
    place = placeAt(root);
    ledger = readLedger(root, place);
  } catch (error) {
    if (!(error instanceof LedgerError)) throw error;
    io.err(error.message);
    return end(1, refusedFor(error.reason));
  }
  const layer = ledger.productLayer;
  if (!layer) {
    io.err(`Loupe isn't installed here: ${place.ledger} records no install. Run loupe init.`);
    return end(1, refusedFor("not-installed"), [{ kind: "loupe", args: ["init"] }]);
  }
  // `init` records the app and the layer's path with the rest of `productLayer`, and the checks here read under both.
  const incomplete = layer.app === undefined || typeof layer.path !== "string";
  const unusable = pathRefusal(root, ledger, place) ?? (incomplete ? new LedgerError(notInits(place)) : undefined);
  if (unusable) {
    // A newer format's fields may mean something else, so there the thing to say is to upgrade.
    const tooNew = formatTooNew(ledger, version, place);
    io.err(tooNew ?? unusable.message);
    return end(1, refusedFor(tooNew === undefined ? unusable.reason : "other-version"));
  }
  details.app = layer.app;
  const report = new Report(io);
  io.out(`Loupe doctor — ${layer.app}`);
  io.out("");

  // 9. The compatibility check, rerun: it never asks or writes in this mode.
  const adaptList = readAdaptList(root, layer.path);
  const check = await checkCompatibility({
    cwd: root,
    app: layer.app,
    designSystem: adaptList?.designSystem[0],
    mode: "report",
    nodeVersion: io.nodeVersion,
    io: { out: io.out, err: io.out, ask: async () => "" },
  });
  details.items = resultItems(check);
  const answers = { app: layer.app, designSystem: check.setup?.designSystem?.dir };
  if (!check.ok) {
    const { stopped } = check;
    if (stopped?.by === "question" && stopped.question.of === "untested") {
      const n = stopped.question.items.length;
      report.found(`${n} untested item${n === 1 ? "" : "s"} not accepted yet`, [initStep(answers)]);
    } else if (stopped?.by === "unsupported") report.found("Loupe can't be installed here");
    else report.found("The compatibility check didn't pass");
  }

  const init = initStep(answers);
  versions(report, root, place, ledger, layer.app, version, adaptList, init, packageManager);
  // The Setup the check detected, else the recorded app's files: the check refuses an app its install outlived.
  const files = check.setup ?? setupFiles(root, layer.app);
  const recorded = asRecorded(root, files, ledger);
  touchPointChecks(report, root, place, ledger, recorded, version, ignoredLayout(root, files, ledger), answers);
  const uncommitted = () => uncommittedInstall(root, recorded, version, place);
  // What the Toolbar's cards are given too, so the doctor's commands match theirs. Plain `generate` reads
  // its roots from adapt-list.json, so while that is missing every line names the command that writes it again.
  const paths: LayerPaths = { root, adaptList: path.join(root, layer.path, "adapt-list.json"), app: path.join(root, layer.app) };
  const command = existsSync(paths.adaptList) ? generateCommand(paths) : writeAgainCommand(paths);
  productLayerChecks(report, ledger, layer.path, paths, command, init);
  const designSystem = adaptList?.designSystem[0];
  // A newer format's list, which this Loupe can't read, has no `components` here, and isn't taken for anything.
  const ownComponents = isRecordedOwn(root, designSystem, adaptList?.components?.[designSystem ?? ""], layer.app);
  resolution(report, root, place, layer.path, layer.app, files.app?.nextConfig ?? null, ownComponents, command, init, packageManager, uncommitted);

  if (options.build) {
    await buildCheck(report, root, place, layer.app, io, options.json);
    details.build = true;
  }

  details.problems = report.problems;
  details.warnings = report.warnings;
  io.out("");
  if (report.problems.length > 0) {
    const n = report.problems.length;
    io.err(`Result: ${n} problem${n === 1 ? "" : "s"}. loupe doctor changed nothing${options.build ? " but the app's .next" : ""}.`);
    return end(1, { outcome: "needs-attention" }, report.next());
  }
  const w = report.warnings.length;
  const warned = w > 0 ? `, with ${w} warning${w === 1 ? "" : "s"}` : "";
  io.out(`Result: healthy${warned}. loupe doctor changed nothing${options.build ? " but the app's .next" : ""}.`);
  return end(0, { outcome: "ok" });
}

type AdaptListRoots = { designSystem: string[]; app: string[]; components?: Record<string, string>; formatVersion?: number };

function readAdaptList(root: string, layerPath: string): AdaptListRoots | undefined {
  const file = path.join(root, layerPath, "adapt-list.json");
  if (!existsSync(file)) return undefined;
  const text = readFileSync(file, "utf8");
  try {
    return parseAdaptList(text, `${layerPath}/adapt-list.json`);
  } catch {
    // A newer format fails to parse; its formatVersion is still worth reporting.
    try {
      const raw = JSON.parse(text) as Partial<AdaptListRoots>;
      return { designSystem: raw.designSystem ?? [], app: raw.app ?? [], formatVersion: raw.formatVersion };
    } catch {
      return undefined;
    }
  }
}

// 1 and 2. One Loupe version everywhere, and formats this CLI can read.
function versions(
  report: Report,
  root: string,
  place: LayerPlace,
  ledger: Ledger,
  app: string,
  cli: string,
  adaptList: AdaptListRoots | undefined,
  init: Step,
  packageManager: PackageManager | null,
): void {
  report.heading("Versions", "versions");
  const appJson = readJson<PackageJson>(path.join(root, app, "package.json")) ?? {};
  const seen: [string, string | undefined][] = [
    [`${app}/package.json`, appJson.devDependencies?.[NPM_PACKAGE] ?? appJson.dependencies?.[NPM_PACKAGE]],
    ["the ledger", ledger.loupe?.version],
    [copyFolder(root, app, packageManager), resolvedVersion(path.join(root, app), NPM_PACKAGE)],
    ["this CLI", cli],
  ];
  const values = new Set(seen.map(([, v]) => v));
  if (values.size === 1 && !values.has(undefined)) {
    report.ok(`Loupe ${cli} in ${seen.map(([where]) => where).join(", ")}`);
  } else {
    // Everything but the ledger is on a newer Loupe: an upgrade init hasn't finished (ADR 0001).
    const recorded = ledger.loupe?.version;
    const upgrading = recorded !== undefined && compareVersions(cli, recorded) > 0 && seen.every(([where, v]) => where === "the ledger" || v === cli);
    report.fail(
      `Loupe versions differ`,
      seen
        .map(([where, v]) => `${where}: ${v ?? "missing"}`)
        .concat(
          upgrading
            ? `Run loupe init to finish upgrading to ${cli}.`
            : `Install ${NPM_PACKAGE} exact-pinned, run ${installText(packageManager)}, and run the CLI from that copy.`,
        ),
      [],
      upgrading ? [init] : [],
    );
  }

  const ledgerFormat = ledger.formatVersion;
  const listFormat = adaptList?.formatVersion ?? (adaptList ? ADAPT_LIST_FORMAT_VERSION : undefined);
  const formats: string[] = [];
  if (ledgerFormat === undefined || ledgerFormat > LEDGER_FORMAT_VERSION) {
    formats.push(`${place.ledger}: formatVersion ${ledgerFormat ?? "missing"}, this Loupe reads ${LEDGER_FORMAT_VERSION}`);
  }
  if (listFormat !== undefined && listFormat > ADAPT_LIST_FORMAT_VERSION) {
    formats.push(`adapt-list.json: formatVersion ${listFormat}, this Loupe reads ${ADAPT_LIST_FORMAT_VERSION}`);
  }
  if (formats.length > 0) report.fail("A format this Loupe can't read", formats.concat("Upgrade Loupe."));
  else report.ok(`Ledger formatVersion ${ledgerFormat}${listFormat === undefined ? "" : `, adapt-list formatVersion ${listFormat}`}`);
}

// 3 and 8. Each touch point present with the hash init recorded; the Biome exclusion is one of them.
function touchPointChecks(
  report: Report,
  root: string,
  place: LayerPlace,
  ledger: Ledger,
  files: SetupFiles,
  version: string,
  ignored: IgnoredLayout | undefined,
  answers: { app: string; designSystem?: string },
): void {
  report.heading("Touch points", "touch-points");
  const init = initStep(answers);
  const points = touchPoints({ ...files, place, version, workspaceProtocol: "" });
  const recorded = ledger.touchPoints ?? [];
  const ids = new Set(points.map((t) => t.id));
  const missing = (label: string) => report.fail(`${label}: Loupe's edit is missing`, ["Run loupe init to reapply it."], [], [init]);
  const drift = (label: string) =>
    report.fail(`${label}: drift, changed by hand since loupe init recorded it`, [
      "Left as it is. Undo the change, or remove and reinstall Loupe.",
    ]);
  for (const tp of points) {
    const entry = recorded.find((t) => t.id === tp.id);
    const label = `${tp.id.padEnd(13)}${tp.file}`;
    if (tp.id === "root-layout" && ignored) {
      // The mount is in the layout the ledger recorded, which Next.js doesn't read: whatever else is true of it, it never shows.
      report.fail(
        `${label}: Next.js doesn't read it`,
        [`${path.posix.dirname(ignored.reads)} exists, so Next.js ignores ${tp.file}.`],
        [`Put the mount in ${ignored.reads}: loupe init says how.`],
      );
      continue;
    }
    const verdict = judgeTouchPoint(root, ledger, entry, tp);
    switch (verdict.kind) {
      case "unclaimed":
      case "not-loupes":
        report.fail(`${label}: not in the ledger`, ["Run loupe init."], [], [init]);
        break;
      case "pending":
        // Only a manual step is waiting for --adopt. An `auto` entry with no hash recorded an edit
        // its touch point couldn't find again: whatever is there now doesn't match the record.
        if (entry?.mode === "manual") {
          report.fail(`${label}: manual step not recorded yet`, ["Make the edit loupe init printed, then run loupe init --adopt."], [], [
            initStep(answers, "--adopt"),
          ]);
        } else if (verdict.claim) {
          drift(label);
        } else {
          missing(label);
        }
        break;
      case "missing":
        missing(label);
        break;
      case "drift":
        drift(label);
        break;
      case "unrecognised":
        throw new Error(`${tp.id}: judged without its touch point`);
      case "intact":
        if (verdict.claim.found.outdated) {
          report.fail(`${label}: an older Loupe's edit`, ["Run loupe init to bring it up to date."], [], [init]);
          break;
        }
        report.ok(`${label}${entry?.mode === "manual" ? " (manual)" : ""}`);
        break;
    }
  }
  if (!points.some((t) => t.role === "excludes-layer")) report.ok("No root Biome config, so no Biome exclusion is needed");
  // A ledger entry for a file that no longer exists, such as a deleted biome.jsonc.
  for (const entry of recorded) {
    if (!ids.has(entry.id)) report.fail(`${entry.id.padEnd(13)}${entry.file}: the file is gone`, ["Restore it, or run loupe init."], [], [init]);
  }
}

// 4 and 5. init's files match the ledger; generate's match their headers and their sources.
function productLayerChecks(report: Report, ledger: Ledger, layerPath: string, paths: LayerPaths, command: PrintedCommand, init: Step): void {
  const { root } = paths;
  report.heading(`Product layer ${layerPath}`, "product-layer");
  const files = ledger.files ?? [];
  const drift: string[] = [];
  const missing: string[] = [];
  for (const entry of files) {
    const verdict = judgeLayerFile(root, path.posix.join(layerPath, entry.path), entry);
    if (verdict.kind === "missing") missing.push(entry.path);
    else if (verdict.kind === "drift") drift.push(entry.path);
  }
  if (files.length === 0) report.fail("The ledger lists none of loupe init's files", ["Run loupe init."], [], [init]);
  else if (drift.length === 0 && missing.length === 0) report.ok(`${files.length} files from loupe init match the ledger`);
  if (missing.length > 0) report.fail(`${missing.length} of loupe init's files missing`, missing, ["Run loupe init."], [init]);
  if (drift.length > 0) {
    report.fail(`${drift.length} of loupe init's files changed by hand (drift)`, drift, ["Left as they are: git restore them."]);
  }

  if (!existsSync(paths.adaptList)) {
    // `command` writes the file again here, as the Toolbar's card's does.
    report.fail("adapt-list.json is missing", [], [missingLayerAdvice(command, "the command below"), command.text]);
    return;
  }
  let generated: ReturnType<typeof runGenerate>;
  try {
    generated = runGenerate({ out: layerPath, root, check: true, verbose: false }, root);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    report.fail(`loupe generate's files can't be checked: ${message}`);
    return;
  }
  const edited = generated.refusals.filter((r) => r.why === "edited").map((r) => r.file);
  const foreign = generated.refusals.filter((r) => r.why === "foreign").map((r) => r.file);
  const absent = generated.changes.filter((c) => c.why === "missing").map((c) => c.file);
  const leftover = generated.changes.filter((c) => c.why === "leftover").map((c) => c.file);
  // A file stamped by a newer generate is not stale: this Loupe would overwrite it with an older format.
  const newer = generated.changes
    .filter((c) => c.why === "formatVersion" && byNewer(path.join(root, layerPath, c.file)))
    .map((c) => c.file);
  const stale = generated.changes.filter(
    (c) => c.why === "changed" || c.why === "stale" || (c.why === "formatVersion" && !newer.includes(c.file)),
  );

  if (edited.length === 0 && foreign.length === 0 && absent.length === 0 && leftover.length === 0 && newer.length === 0) {
    report.ok(`${generated.unchanged + stale.length} files from loupe generate, none edited by hand`);
  }
  // Under an app at the root, what generate didn't read as the app's, so what nothing above speaks for.
  for (const line of generated.leftOut) report.ok(line);
  if (newer.length > 0) {
    report.fail(`${newer.length} generated file${newer.length === 1 ? "" : "s"} written by a newer Loupe`, newer, ["Upgrade Loupe."]);
  }
  if (edited.length > 0) {
    // generate refuses a hand-edited adapt-list.json alone, and deleting it would lose the roots the command reads.
    const fix = edited.includes("adapt-list.json")
      ? "Left as it is. Restore it with git, then run"
      : "Left as they are. Delete or git restore them, then run";
    report.fail(`${edited.length} generated file${edited.length === 1 ? "" : "s"} edited by hand (drift)`, edited, commandBelow(fix, command));
  }
  if (foreign.length > 0) {
    // Also what a generated file looks like once a hand edit removed its header.
    report.fail(
      `${foreign.length} file${foreign.length === 1 ? "" : "s"} without loupe generate's header where it needs to write (drift)`,
      foreign,
      commandBelow("Left as they are. Move them away or git restore them, then run", command),
    );
  }
  if (absent.length > 0) {
    report.fail(`${absent.length} generated file${absent.length === 1 ? "" : "s"} missing`, absent, commandBelow("Run", command));
  }
  if (leftover.length > 0) {
    report.fail(`${leftover.length} file${leftover.length === 1 ? "" : "s"} left by an interrupted loupe generate`, leftover, commandBelow("Run", command));
  }
  if (stale.length > 0) {
    // The app still runs on the older Adapters, so this is a warning, not a failure.
    report.warn(
      `${stale.length} generated file${stale.length === 1 ? "" : "s"} out of date with the sources`,
      stale.map((c) => (c.why === "stale" ? `${c.file} (its component is gone)` : c.file)),
      commandBelow("Run", command),
    );
  }
}

/**
 * `lead` finished by "the command below from the repo root.", or from the app's folder, then the command on its own
 * line: the one the Toolbar's cards print, with `-C <app>` and `--out` where they apply.
 * A bare `loupe generate` isn't on the path there and writes to the default layer.
 */
function commandBelow(lead: string, command: PrintedCommand): string[] {
  return [`${lead} the command below from ${command.from}.`, command.text];
}

/** `from "./x"`, `import "./x"` and `import("./x")`. */
const RELATIVE_IMPORT = /(?:\bfrom|\bimport)\s*\(?\s*["'](\.{1,2}\/[^"']+)["']/g;
const EXTENSIONS = ["", ".tsx", ".ts", ".jsx", ".js", "/index.tsx", "/index.ts", "/index.jsx", "/index.js"];
const isFile = (file: string) => statSync(file, { throwIfNoEntry: false })?.isFile() === true;

// 6 and 7. The relative imports of the Adapters that import by path, the app's, the packages each side needs, and the
// Next config's import of the Product layer.
function resolution(
  report: Report,
  root: string,
  place: LayerPlace,
  layerPath: string,
  app: string,
  /** The app's Next config, from the root; null when it has none, which the touch points report. */
  nextConfig: string | null,
  /** The design system is the app's own components folder, whose Adapters import it by path as the app's others do. */
  ownComponents: boolean,
  command: PrintedCommand,
  init: Step,
  packageManager: PackageManager | null,
  /** The install's files with uncommitted changes. */
  uncommitted: () => string[],
): void {
  report.heading("Resolution", "resolution");
  // The sentences say the plain install a person types; the Result's step, the one that may rewrite the lockfile.
  // With no package manager to name, the check's lines above say what to fix, and there is no step to run.
  const run = `Run ${installText(packageManager)}`;
  const install = packageManager ? [installStep(packageManager)] : [];
  const layerAbs = path.join(root, layerPath);
  const byPath = ["app", ...(ownComponents ? ["ds"] : [])].map((side) => path.join(layerAbs, "adapters", side));
  const whose = ownComponents ? "Adapters" : "app Adapters";
  const broken: string[] = [];
  let count = 0;
  for (const file of byPath.flatMap(walk)) {
    if (!/\.[jt]sx?$/.test(file)) continue;
    const text = readFileSync(file, "utf8");
    for (const [, specifier] of text.matchAll(RELATIVE_IMPORT)) {
      if (specifier === undefined) continue;
      count += 1;
      const target = path.resolve(path.dirname(file), specifier);
      if (!EXTENSIONS.some((ext) => isFile(target + ext))) {
        broken.push(`${path.relative(layerAbs, file).split(path.sep).join("/")} imports ${specifier}`);
      }
    }
  }
  if (broken.length > 0) {
    report.fail(
      `${broken.length} relative import${broken.length === 1 ? "" : "s"} of ${whose} don't resolve`,
      broken,
      commandBelow("The component moved: run", command),
    );
  } else report.ok(`${count} relative import${count === 1 ? "" : "s"} of ${whose} resolve`);

  const layerJson = readJson<PackageJson>(path.join(layerAbs, "package.json"));
  const needs: [string, string, string[]][] = [
    [
      layerPath,
      layerAbs,
      layerJson ? dependencyNames(layerJson).sort(compare) : [],
    ],
    [app, path.join(root, app), [NPM_PACKAGE, ...(place.kind === "folder" ? [] : [place.name])].sort(compare)],
  ];
  for (const [label, dir, names] of needs) {
    if (names.length === 0) continue;
    const unresolved = names.filter((name) => !packageDir(dir, name));
    if (unresolved.length === 0) report.ok(`${label} resolves ${names.join(", ")}`);
    else report.fail(`${label} can't resolve ${unresolved.join(", ")}`, [`${run}.`], [], install);
  }

  // Only where the app finds the layer at all: a missing one is reported above.
  const found = place.kind === "folder" ? isFile(path.join(root, app, place.nextEntry)) : packageDir(path.join(root, app), place.name) !== undefined;
  if (nextConfig !== null && found) {
    const { how, resolves, linkedTo } = configImport(path.join(root, nextConfig), place.nextEntry);
    const failed = `${nextConfig} can't resolve ${place.nextEntry}, loaded as ${how}`;
    if (resolves) report.ok(`${nextConfig} resolves ${place.nextEntry}, loaded as ${how}`);
    else if (linkedTo === undefined) report.fail(failed, [], ["Run loupe init."], [init]);
    else {
      const real = path.relative(realpathSync(root), linkedTo).split(path.sep).join("/");
      report.fail(failed, [], [`It is a link to ${real}, and its imports are resolved from there. Put the file itself in place of the link.`]);
    }
  }

  // `init` pins Loupe's version in the layer and never installs it, so an upgrade leaves the layer on
  // the old copy, and a frozen-lockfile install failing, until the next install.
  const pinned = layerJson?.devDependencies?.[NPM_PACKAGE];
  const resolved = resolvedVersion(layerAbs, NPM_PACKAGE);
  // Only the exact version `init` writes; a range or `catalog:` is the person's own way to name it, and a
  // copy that doesn't resolve, or names no version, is reported above.
  if (pinned !== undefined && /^\d/.test(pinned) && resolved !== undefined) {
    if (pinned === resolved) report.ok(`${layerPath} resolves Loupe ${resolved}, the version its devDependencies pin`);
    else {
      const lockfile = packageManager?.lockfile;
      // Named while the upgrade that moved the pin is uncommitted. Once committed, what else is dirty is the person's.
      const dirty = uncommitted();
      const others = dirty.includes(`${layerPath}/package.json`) ? dirty : [];
      const beside = others.length > 0 ? ", with these files of the install that aren't committed yet:" : ".";
      report.fail(
        `${layerPath} pins Loupe ${pinned} in devDependencies, and resolves ${resolved}`,
        [],
        // Advice, which is never cut short: every file is named.
        [
          "A Loupe upgrade leaves the Product layer on the old copy until it is installed.",
          `${run}, then commit ${lockfile ?? "the lockfile"}${beside}`,
          ...others.map((file) => `  ${file}`),
        ],
        lockfile === undefined ? [] : [...install, { kind: "commit", files: [...others, lockfile].sort() }],
      );
    }
  }
}

// 10. Opt-in: a production build, scanned.
async function buildCheck(report: Report, root: string, place: LayerPlace, app: string, io: DoctorIo, json: boolean): Promise<void> {
  report.heading("Production build", "build");
  const appAbs = path.join(root, app);
  const runner = io.build ?? nextBuild;
  const result = await runner(appAbs, { out: io.out, json });
  if (result.code !== 0) {
    report.fail(`next build failed (${result.describe}); exit ${result.code}`);
    return;
  }
  report.ok(`next build passed (${result.describe})`);
  const scan = scanBuild(path.join(appAbs, ".next"), place);
  if (!scan.found) {
    report.fail(`Can't find a build to scan: no ${app}/.next/required-server-files.json`, [
      "doctor --build reads .next; a custom distDir or output: \"export\" isn't supported.",
    ]);
    return;
  }
  report.note(`Scanned ${scan.files} files in ${app}/.next (skipping .next/cache, .next/dev and source maps).`);
  for (const [needle, files] of scan.hits) {
    const but = needle === NPM_PACKAGE && scan.mountPath ? ", except as the path of the mount, which draws nothing there" : "";
    if (files.length === 0) report.ok(`No "${needle}" in .next${but}`);
    else report.fail(`"${needle}" found in ${files.length} file${files.length === 1 ? "" : "s"}`, files);
  }
  if (scan.serverFiles.length === 0) report.ok("required-server-files.json names no Loupe loader");
  else report.fail(`required-server-files.json names ${scan.serverFiles.map((n) => `"${n}"`).join(", ")}`);
}

/** Stamped by a newer generate, or, for adapt-list.json, in a newer format of its own under the same stamp. */
function byNewer(file: string): boolean {
  const text = readFileSync(file, "utf8");
  if (path.basename(file) === "adapt-list.json") return formatOf(text)?.newer === true;
  const match = /formatVersion (\d+), sha256:/.exec(text);
  return (match ? Number(match[1]) : 0) > GENERATE_FORMAT_VERSION;
}

/** The directory of `name` as Node resolves it from `from`: the nearest node_modules holding it. */
export function packageDir(from: string, name: string): string | undefined {
  for (let dir = path.resolve(from); ; dir = path.dirname(dir)) {
    const candidate = path.join(dir, "node_modules", name);
    if (existsSync(path.join(candidate, "package.json"))) return candidate;
    if (path.dirname(dir) === dir) return undefined;
  }
}

/**
 * The folder the app's copy of Loupe is looked for in, as the versions name it. One that hoists puts it in the root's
 * `node_modules`, and leaves one in the app only where two versions meet.
 */
function copyFolder(root: string, app: string, packageManager: PackageManager | null): string {
  if (!packageManager?.hoists) return `${app}/node_modules`;
  const found = packageDir(path.join(root, app), NPM_PACKAGE);
  return found === path.join(root, "node_modules", NPM_PACKAGE) ? "node_modules" : `${app}/node_modules`;
}

/** The version of the copy of `name` that Node resolves from `from`; undefined when none resolves or it names none. */
function resolvedVersion(from: string, name: string): string | undefined {
  const dir = packageDir(from, name);
  return dir && readJson<PackageJson & { version?: string }>(path.join(dir, "package.json"))?.version;
}

function walk(dir: string): string[] {
  if (!existsSync(dir)) return [];
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else if (entry.isFile()) out.push(full);
  }
  return out.sort(compare);
}
