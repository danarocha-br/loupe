import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { isInside, isPlain, leadsOut, parseAdaptList, readAppRoot } from "../adapt-list.js";
import { parseJsonText } from "../bom.js";
import { componentsFolderOf, isFoundOwn, isRecordedOwn, linksOut, realFolderOf, realInside } from "../compat/setup.js";
import { IN_APP, isAppFolder, layerFromFlags, type LayerPlace } from "../layer-place.js";
import { extract } from "../meta/command.js";
import { collectSources, compare, type SourceOptions } from "../meta/sources.js";
import type { ModuleMeta } from "../meta/types.js";
import { PRODUCT_LAYER } from "../names.js";
import { apply, type Change, diff, type Refusal } from "./apply.js";
import { ROOT_FLAGS } from "./first-run.js";
import { readHeader } from "./header.js";
import { type CoverageEntry, MissingSpecifierError, plan } from "./plan.js";

export type GenerateOptions = {
  /** Product layer directory (default: where Loupe is, `layer-place.ts`). */
  out?: string;
  /** Design-system root, a package or the app's own components folder; read from the existing adapt-list.json when omitted. */
  designSystem?: string;
  /**
   * The design system's components folder, the one read: `init` passes its Setup's. When omitted, the one
   * adapt-list.json records for the design system, else the one found in it as `loupe check` finds it.
   */
  components?: string;
  /** App root; read from the existing adapt-list.json when omitted. */
  app?: string;
  /** Import specifier of the Product layer; when omitted, its package.json `name`, or the alias of a single app's folder. */
  specifier?: string;
  /**
   * Repo root; when omitted, the root `withLoupe`'s loader reads every path from, found by
   * the one rule they share (`repoRootAbove`): the nearest `pnpm-workspace.yaml` that lists packages, else the nearest
   * package.json `workspaces`, else the nearest directory holding `.git`.
   */
  root?: string;
  check: boolean;
  verbose: boolean;
  help?: boolean;
};

export type GenerateResult = {
  ok: boolean;
  changes: Change[];
  refusals: Refusal[];
  unchanged: number;
  coverage: CoverageEntry[];
  lines: string[];
  /** A line for each folder with its own package.json that an app at the root leaves out, as `--verbose` puts in `lines`; none below the root. */
  leftOut: string[];
};

export const generateUsage = (place: LayerPlace) => `Usage: loupe generate [options]

Writes Adapters, meta/ and adapt-list.json into the Product layer. Writes only
files whose bytes differ, and nothing at all when a generated file was edited by hand.

Options:
  --out <dir>             Product layer directory (default: ${place.path})
  --design-system <dir>   design-system package root, or the app's own components folder
                          (default: from adapt-list.json)
  --app <dir>             app root (default: from adapt-list.json)
  --specifier <name>      import specifier of the Product layer (default: ${place.kind === "folder" ? place.specifier : "its package.json name"})
  --root <dir>            repo root (default: the nearest pnpm-workspace.yaml, else the nearest
                          package.json with workspaces, else the nearest directory holding .git)
  --check                 write nothing; exit 1 when output would change or a file was edited
  --verbose               list every component and what it became`;

export function parseGenerateArgs(argv: readonly string[]): GenerateOptions | string {
  const options: GenerateOptions = { check: false, verbose: false };
  const valued = new Map<string, "out" | "designSystem" | "app" | "specifier" | "root">([
    ["--out", "out"],
    ["--design-system", "designSystem"],
    ["--app", "app"],
    ["--specifier", "specifier"],
    ["--root", "root"],
  ]);
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i] ?? "";
    const key = valued.get(arg);
    if (arg === "--check") options.check = true;
    else if (arg === "--verbose") options.verbose = true;
    else if (arg === "-h" || arg === "--help") options.help = true;
    else if (key) {
      const value = argv[i + 1];
      if (value === undefined || value.startsWith("--")) return `Missing value for ${arg}`;
      options[key] = value;
      i += 1;
    } else return `Unknown option: ${arg}`;
  }
  return options;
}

export function runGenerate(options: GenerateOptions, cwd: string): GenerateResult {
  const { root: repoRoot, layer: outAbs } = layerFromFlags(cwd, options);
  const toRepo = (absolute: string) => path.relative(repoRoot, absolute).split(path.sep).join("/");
  const outDir = toRepo(outAbs);
  // Before writing, by where it really is too: a link may lead a folder out however it is spelled. The default layer
  // is `init`'s own place, where a link is taken as before.
  if (leadsOut(outDir) || (!options.check && outDir !== PRODUCT_LAYER.path && wouldWriteOutside(repoRoot, outAbs))) {
    throw new Error(`${options.out === undefined ? outDir : `--out ${options.out}`} is outside the repo at ${repoRoot}`);
  }

  // A hand-edited adapt-list.json is refused before its roots are believed.
  const listFile = path.join(outAbs, "adapt-list.json");
  const listText = existsSync(listFile) ? readFileSync(listFile, "utf8") : undefined;
  if (listText !== undefined && readHeader(listText).kind === "edited") {
    const refusals: Refusal[] = [{ file: "adapt-list.json", why: "edited" }];
    const lines = [refusalLine(outDir, refusals[0] as Refusal, options.check), "Nothing written: 1 file in the way."];
    return { ok: false, changes: [], refusals, unchanged: 0, coverage: [], lines, leftOut: [] };
  }
  const notes: string[] = [];
  const previous = listText === undefined ? undefined : readPrevious(listText, notes);
  const dsLink = rootFlag("--design-system", options.designSystem, cwd, toRepo) ?? previous?.designSystem;
  // `""` is the repo root: an app may be it, as in a repo whose root package.json is the Next app.
  const appRoot = rootFlag("--app", options.app, cwd, toRepo) ?? previous?.app;
  if (dsLink === undefined || appRoot === undefined) {
    throw new Error(`Name the design system and the app the first time: ${ROOT_FLAGS}`);
  }
  // A design system at the root would hold the app and every package: `loupe check` refuses it too.
  if (!isPlain(dsLink) || leadsOut(dsLink)) throw new Error("--design-system must be a directory inside the repo, below its root");
  if (leadsOut(appRoot)) throw new Error("--app must be a directory inside the repo");
  const dsRoot = realDesignSystem(repoRoot, dsLink);
  // The app's own components folder, with no package behind it: read once, with the app, as the files of its own they are.
  // Named by hand, it has to be the one `loupe check` finds, so no folder of the app's takes a package's place.
  const recorded = previous?.designSystem === dsRoot ? previous.components : undefined;
  const ownFolder = isRecordedOwn(repoRoot, dsRoot, recorded, appRoot) || isFoundOwn(repoRoot, dsRoot, appRoot);
  // An app at the root owns every folder but a package's: a design system that is neither would be read as the app too.
  if (appRoot === "" && !ownFolder && !existsSync(path.join(repoRoot, dsRoot, "package.json"))) {
    throw new Error(`--design-system must be a package of its own, with a package.json, when the app is the repo root: ${dsRoot} has none`);
  }
  const components = realFolderIn(
    repoRoot,
    dsRoot,
    componentsFolderToRead(options.components, options.designSystem === undefined, dsRoot, dsLink, ownFolder, previous, repoRoot, cwd, toRepo),
  );
  const specifier = options.specifier ?? previous?.specifier ?? packageName(outAbs) ?? (isAppFolder(repoRoot, outAbs) ? IN_APP.specifier : undefined);

  const dsAbs = path.join(repoRoot, dsRoot);
  const appAbs = path.join(repoRoot, appRoot);
  const packages: string[] = [];
  const modules = [
    // The design system's tsconfig reads the components folder, which is the root or inside it, and never the
    // Product layer: one inside a design system read whole would be read back as source.
    ...(ownFolder ? [] : readModules(path.join(dsAbs, "tsconfig.json"), [path.posix.relative(dsRoot, components) || "."], [outAbs], repoRoot)),
    // The app's own files (`isAppFile`): an app at the repo root holds every other package, a design system's and
    // the Product layer among them, and owns none of them. Each has its package.json, which `ownPackageOnly` skips.
    // The app's own components folder is read here too, and `plan` puts it under `ds/`.
    ...readModules(path.join(appAbs, "tsconfig.json"), ["."], [outAbs], repoRoot, {
      ownPackageOnly: appRoot === "",
      onPackage: (dir) => packages.push(toRepo(dir)),
    }),
  ];
  // A design system is read whole, packages inside it too, as the loader and the Toolbar take it: an app at the root
  // left those out of its own.
  const inside = ownFolder ? packages.filter((dir) => isInside(dir, dsRoot)) : [];
  if (inside.length > 0) {
    const folders = inside.map((dir) => path.posix.relative(appRoot, dir));
    modules.push(...readModules(path.join(appAbs, "tsconfig.json"), folders, [outAbs], repoRoot));
  }
  const dsPackage = readPackage(dsAbs);
  let planned: ReturnType<typeof plan>;
  try {
    planned = plan({
      outDir,
      specifier,
      designSystem: { root: dsRoot, components, packageName: dsPackage && !dsPackage.exports ? dsPackage.name : undefined },
      app: { root: appRoot },
      modules,
    });
  } catch (error) {
    if (error instanceof MissingSpecifierError) {
      throw new Error(`${outDir}/package.json has no name; pass --specifier <name>`);
    }
    throw error;
  }
  const { files, coverage } = planned;

  const { changes, refusals, unchanged } = diff(outAbs, files);
  const lines: string[] = [...notes];
  const leftOut = packagesList(packages.filter((dir) => !inside.includes(dir)));
  if (options.verbose) lines.push(...coverageList(coverage), ...leftOut);
  lines.push(...summary(coverage));

  if (refusals.length > 0) {
    for (const refusal of refusals) lines.push(refusalLine(outDir, refusal, options.check));
    lines.push(`Nothing written: ${refusals.length} file${refusals.length === 1 ? "" : "s"} in the way.`);
    return { ok: false, changes, refusals, unchanged, coverage, lines, leftOut };
  }
  if (options.check) {
    for (const change of changes) {
      // "It", not `loupe generate`: a bare command would drop this run's `--out` and `--root`.
      lines.push(`${outDir}/${change.file}: ${checkReason(change)}. Run it again without --check.`);
    }
    lines.push(
      changes.length === 0
        ? `Up to date: ${unchanged} files.`
        : `${changes.length} file${changes.length === 1 ? "" : "s"} out of date; nothing written.`,
    );
    return { ok: changes.length === 0, changes, refusals, unchanged, coverage, lines, leftOut };
  }
  apply(outAbs, files, changes);
  const written = changes.filter((c) => c.action === "write").length;
  lines.push(`${written} written · ${changes.length - written} deleted · ${unchanged} unchanged in ${outDir}`);
  return { ok: true, changes, refusals, unchanged, coverage, lines, leftOut };
}

/** Whether a link leads `abs`, a folder under `root` as spelled, out of it. `abs` needn't exist yet. */
function wouldWriteOutside(root: string, abs: string): boolean {
  let at = abs;
  // A link to nothing is passed over: writing through it fails at the first folder. The walk ends at the top of the
  // file system too, where a root that is spelled another way, or on a drive that isn't there, never matches.
  while (at !== root && !existsSync(at)) {
    const up = path.dirname(at);
    if (up === at) return false;
    at = up;
  }
  return at !== root && linksOut(root, at);
}

/** Reads modules with the checker and rebases every path on the repo root. */
function readModules(
  tsconfig: string,
  include: string[],
  exclude: string[],
  repoRoot: string,
  options: SourceOptions = {},
): ModuleMeta[] {
  if (!existsSync(tsconfig)) throw new Error(`No tsconfig.json at ${path.relative(repoRoot, tsconfig)}`);
  const sources = collectSources(tsconfig, include, exclude, options);
  // Pinned: the docgen fallback reads differently, and output must not depend on the machine.
  const { modules } = extract(sources, "ts-morph");
  const rebase = (relative: string) =>
    path.relative(repoRoot, path.resolve(sources.root, relative)).split(path.sep).join("/");
  return modules.map((module) => ({
    ...module,
    source: rebase(module.source),
    files: Object.fromEntries(
      Object.entries(module.files)
        .map(([file, hash]) => [rebase(file), hash] as const)
        .sort(([a], [b]) => compare(a, b)),
    ),
  }));
}

function summary(coverage: readonly CoverageEntry[]): string[] {
  const count = (outcome: string) => coverage.filter((entry) => entry.coverage.outcome === outcome);
  const reasons = (entries: CoverageEntry[]) => {
    const tally = new Map<string, number>();
    for (const entry of entries) {
      const reason = "reason" in entry.coverage ? entry.coverage.reason : "";
      tally.set(reason, (tally.get(reason) ?? 0) + 1);
    }
    return [...tally].sort(([a, x], [b, y]) => y - x || compare(a, b)).map(([r, n]) => `${n} ${r}`).join(" · ");
  };
  const adapters = count("adapter");
  const inspectOnly = count("inspect-only");
  const shape = count("skipped-by-shape");
  const lines = [
    `Coverage: ${adapters.length} Adapters · ${inspectOnly.length} Inspect only · ${shape.length} skipped by shape`,
  ];
  if (inspectOnly.length > 0) lines.push(`  Inspect only: ${reasons(inspectOnly)}`);
  if (shape.length > 0) lines.push(`  Skipped by shape: ${reasons(shape)}`);
  return lines;
}

function coverageList(coverage: readonly CoverageEntry[]): string[] {
  return coverage.map(({ source, name, coverage: c }) => {
    if (c.outcome === "adapter") return `${source}#${name}: Adapter`;
    const label = c.outcome === "inspect-only" ? "Inspect only" : "Skipped by shape";
    return `${source}#${name}: ${label} (${c.reason})`;
  });
}

/** The folders an app at the root doesn't own, each a package of its own: a folder with a package.json drops out. */
function packagesList(packages: readonly string[]): string[] {
  return [...packages].sort(compare).map((dir) => `${dir}/: not the app's, a package of its own (it has a package.json)`);
}

function refusalLine(outDir: string, { file, why }: Refusal, check: boolean): string {
  // Deleting a hand-edited adapt-list.json would lose the roots a run without flags reads from it.
  const fix = file === "adapt-list.json"
    ? "edited by hand since loupe generate wrote it. Restore it with git"
    : why === "edited"
      ? "edited by hand since loupe generate wrote it. Delete it or git restore it"
      : "not written by loupe generate, and generate needs this path. Move it away";
  // Run again with --check, it would only report the file missing.
  return `${outDir}/${file}: ${fix}, then run it again${check ? " without --check" : ""}.`;
}

function checkReason(change: Change): string {
  if (change.why === "missing") return "missing";
  if (change.why === "stale") return "no longer generated";
  if (change.why === "formatVersion") return "written by another formatVersion";
  if (change.why === "leftover") return "left over from an interrupted run";
  return "out of date";
}

function rootFlag(flag: string, value: string | undefined, cwd: string, toRepo: (abs: string) => string): string | undefined {
  if (value === undefined) return undefined;
  // An unset shell variable, `--app "$APP"`, would otherwise name the folder the command runs in.
  if (value.trim() === "") throw new Error(`${flag} needs a directory: pass . for this one`);
  const absolute = path.resolve(cwd, value);
  if (!statSync(absolute, { throwIfNoEntry: false })?.isDirectory()) throw new Error(`Not a directory: ${value}`);
  return toRepo(absolute);
}

/**
 * The rule: a design system is recorded by its real path, relative to the repo, because the loader and the meta lookup
 * resolve every import to a real path (a package at `vendor/ds` that links to `libs/ds` is `libs/ds`), and one a link
 * leads out of the repo or to its root is refused before anything of it is read. As written when it doesn't exist.
 */
function realDesignSystem(repoRoot: string, written: string): string {
  const real = realFolderOf(repoRoot, written);
  if (real === null) throw new Error(`--design-system ${written} is a link that leads out of the repo at ${repoRoot}`);
  if (real === ".") throw new Error(`--design-system ${written} is a link to the repo root: it must be a directory below it`);
  return real;
}

/**
 * `folder` by its real path inside design system `dsRoot`, which is where the loader resolves an import to: a
 * components folder that is a link inside the package (`ui` → `src/ui`) is read, mirrored and recorded where it
 * leads, or the modules it records would never match an import. As written when it doesn't exist, or leads out of
 * `dsRoot`, which is already where the design system really is (`realDesignSystem`).
 */
function realFolderIn(repoRoot: string, dsRoot: string, folder: string): string {
  const abs = path.join(repoRoot, folder);
  if (!existsSync(abs)) return folder;
  const inside = realInside(path.join(repoRoot, dsRoot), abs);
  return inside === null ? folder : path.posix.join(dsRoot, inside);
}

/**
 * The components folder this run reads: the one it is told (`init` passes its Setup's), else, when the design
 * system's root too is read back, the one the last run read, else the one found in it, as the check finds it.
 * `generate --design-system <dir>` by hand finds it the third way; the app's own folder (`ownFolder`) is its own
 * components folder. A folder told or recorded may be spelled through the design system's link (`dsLink`); the one
 * found is read under `dsRoot`, where the design system really is.
 */
function componentsFolderToRead(
  told: string | undefined,
  rootsRecorded: boolean,
  dsRoot: string,
  dsLink: string,
  ownFolder: boolean,
  previous: Previous | undefined,
  repoRoot: string,
  cwd: string,
  toRepo: (abs: string) => string,
): string {
  const isDir = (folder: string) => statSync(path.join(repoRoot, folder), { throwIfNoEntry: false })?.isDirectory() === true;
  // Read back as recorded: by an earlier Loupe that is a link's own path, whose folder is read where it leads (`realFolderIn`).
  const recorded = rootsRecorded && previous?.designSystem === dsLink ? previous.components : undefined;
  if (told === undefined && recorded !== undefined) {
    // Moving it is a change to the Setup, which the check grades: `init` reads the new one.
    if (!isDir(recorded)) throw new Error(`${recorded}, the components folder adapt-list.json records, is gone. Run loupe init to read where it is now.`);
    return recorded;
  }
  // A folder told is the one it really is, however it is spelled: through the design system's link, or its own.
  const real = (folder: string) => {
    const there = realFolderOf(repoRoot, folder);
    return there !== null && isInside(there, dsRoot) ? there : folder;
  };
  const found = () => (ownFolder ? dsRoot : componentsFolderOf(repoRoot, dsRoot));
  const folder = told === undefined ? found() : real(toRepo(path.resolve(cwd, told)));
  if (folder === null) {
    throw new Error(`Found no components folder in ${dsRoot}: no folder there holds a component .ts or .tsx file. Run loupe check to see where it looked.`);
  }
  if (!isInside(folder, dsRoot)) {
    throw new Error(`The components folder ${folder} isn't inside the design system ${dsRoot}`);
  }
  if (!isDir(folder)) throw new Error(`Not a directory: ${folder}`);
  return folder;
}

/** What an earlier run was told: its roots, the components folder it read, and the specifier its Adapter paths start with. */
type Previous = { designSystem?: string; components?: string; app?: string; specifier?: string };

function readPrevious(text: string, notes: string[]): Previous | undefined {
  try {
    const list = parseAdaptList(text);
    const specifier = specifierOf(Object.values(list.modules)[0]?.adapter);
    const designSystem = list.designSystem[0];
    const components = designSystem === undefined ? undefined : list.components[designSystem];
    return { designSystem, components, app: list.app[0], specifier };
  } catch (error) {
    // Another formatVersion fails to parse, and rewriting it is this run's job:
    // its roots are still the ones the designer gave.
    const roots = rootsOf(text);
    if (roots) return roots;
    notes.push(`Ignoring the existing adapt-list.json: ${error instanceof Error ? error.message : String(error)}`);
    return undefined;
  }
}

/** `@repo/loupe` from `@repo/loupe/adapters/ds/ui/button`. */
function specifierOf(adapter: unknown): string | undefined {
  const at = typeof adapter === "string" ? adapter.search(/\/adapters\/(ds|app)\//) : -1;
  return at > 0 ? (adapter as string).slice(0, at) : undefined;
}

/** The roots and specifier of an adapt-list.json in a format this Loupe doesn't read. */
function rootsOf(text: string): Previous | undefined {
  try {
    const raw = JSON.parse(text) as { designSystem?: unknown; app?: unknown; modules?: Record<string, { adapter?: unknown }> };
    const first = (value: unknown) => (Array.isArray(value) && typeof value[0] === "string" ? value[0] : undefined);
    // As parseAdaptList reads them: a design system written `.` is refused as at the root, an odd app root as unnamed.
    const designSystem = first(raw.designSystem)?.replace(/^\.\//, "").replace(/\/+$/, "");
    const written = first(raw.app);
    const app = written === undefined ? undefined : readAppRoot(written);
    if (designSystem === undefined || app === undefined) return undefined;
    return { designSystem, app, specifier: specifierOf(Object.values(raw.modules ?? {})[0]?.adapter) };
  } catch {
    return undefined;
  }
}

function readPackage(dir: string): { name?: string; exports?: unknown } | undefined {
  const file = path.join(dir, "package.json");
  if (!existsSync(file)) return undefined;
  return parseJsonText(readFileSync(file, "utf8")) as { name?: string; exports?: unknown };
}

function packageName(dir: string): string | undefined {
  return readPackage(dir)?.name;
}

