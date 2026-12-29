// The Setup: what Loupe detected about a product's repo. A command detects it from disk, here,
// each time it runs. Nothing records it: the ledger and adapt-list.json keep only what a person chose.
// `setupFiles` is the one partial reading: where the Setup's files are for an app a ledger recorded,
// which detection may refuse today (`remove` still undoes what `init` wrote there).

import { existsSync, realpathSync } from "node:fs";
import { dirname, isAbsolute, join, posix, relative, resolve, sep } from "node:path";
import ts from "typescript";
import { isAppFile, isInside, leadsOut } from "../adapt-list.js";
import { sourceFiles as generatedFrom } from "../meta/sources.js";
import {
  appBelow,
  babelConfig,
  bundledReact,
  declaredRange,
  dependencyNames,
  type DetectedPackageManager,
  detectPackageManager,
  devCommand,
  filesImporting,
  findRepoRoot,
  inAppBelow,
  isDir,
  nextApps,
  nextDir,
  type PackageJson,
  type Pkg,
  readJson,
  readWorkspace,
  routers,
  sourceFiles,
  usesReactCompiler,
  workspacePackages,
} from "./repo.js";

/**
 * Plain data: it survives `JSON.stringify`, and "none" is `null`, never a missing key.
 * `root` is absolute. Every other path is relative to it, with forward slashes; the root itself is ".".
 */
export type Setup = {
  root: string;
  workspace: { kind: "pnpm" | "npm" | "yarn" | "bun" | "none"; patterns: string[] };
  /**
   * Which package manager the repo uses, and what at the root says so. Its own answer, not the workspace's kind:
   * a repo with no workspace has one too, and the two can disagree. The Package manager module turns it into commands.
   */
  packageManager: DetectedPackageManager;
  /** The root's formatter config: `biome.jsonc`, else `biome.json`. */
  formatterConfig: string | null;
  app: SetupApp;
  /** `null` when the app has none, a package or its own folder, and when the caller asked for the app alone (`appOnly`). */
  designSystem: SetupDesignSystem | null;
  /**
   * The workspace packages the app depends on that hold `.tsx` but don't count as a design system, for the check to
   * name where `designSystem` is `null`. Else, and under `appOnly`, `[]`.
   */
  uncounted: UncountedPackage[];
};

export type SetupApp = {
  dir: string;
  /** The installed Next.js the app resolves, and the React it bundles: the one the App Router renders with. */
  next: { version: string; react: string | null } | null;
  routers: { app: boolean; pages: boolean };
  /** The `next dev` call its `dev` script reaches: the script it is in, what runs it, and whether it asks for webpack. */
  dev: { script: string; runtime: "bun" | "node"; webpack: boolean } | null;
  babelConfig: string | null;
  reactCompiler: boolean;
  tsconfig: string | null;
  /** What its package.json asks for, as written there (a version, a range, `catalog:`); not what is installed. */
  declares: { next: string | null; react: string | null };
  /** The `workspace:` range its package.json uses most, such as `workspace:^`; `null` when it uses none. */
  workspaceProtocol: string | null;
  /** `next.config.ts`, `.mts`, `.js` or `.mjs`, the first there is. */
  nextConfig: string | null;
  /** `app/layout.tsx`, or `src/app/layout.tsx` when the app has no `app` folder: Next.js reads one of the two. */
  rootLayout: string | null;
};

/**
 * A workspace package the app depends on, or, where it depends on none, the app's own components folder (shadcn's
 * `components/ui`): `dir` is then that folder and nothing above it, since the loader never swaps an import made inside
 * a design system, and the rest of the app is product code.
 */
export type SetupDesignSystem = {
  dir: string;
  /** Its package name, as the app imports it. `null` for the app's own folder, which it imports by path. */
  name: string | null;
  /** `shadcn`: it has a `components.json`, or is the folder the app's names. `cva`: it has none, depends on class-variance-authority and holds `.tsx`. */
  kind: "shadcn" | "cva";
  builtOn: "base-ui" | "radix" | "neither";
  /** Its own; for the app's own folder, the app's. */
  tsconfig: string | null;
  /**
   * The components folder: the one that holds its `.tsx` components, which `generate` reads whole.
   * `null` when the folder its `components.json` names holds no `.tsx`, or when there is none to find. For the app's
   * own folder, `dir` itself.
   */
  components: string | null;
  /**
   * Its `components.json`'s `ui` alias as written, when it leads to no component source and `components` (else
   * `src/components`) is read instead, as Loupe 0.0.7 read it. `null` when there is no alias, or it leads to source.
   */
  strayAlias: string | null;
};

/** What only the caller knows. Detection never picks among several apps or several design systems. */
export type SetupChoice = {
  /** The repo's root, when the caller has it already; relative to `cwd`. Else found from `cwd`, as `findRepoRoot` does. */
  root?: string;
  /** The app's folder, absolute or relative to the root: `--app`, the ledger's app, or a person's answer. */
  app?: string;
  /** The design system's folder, absolute or relative to the root. Only read when the app depends on several. */
  designSystem?: string;
  /** Leaves the design system out: it is `null` in the Setup, and several of them refuse nothing. */
  appOnly?: boolean;
};

export type Detection =
  | { setup: Setup }
  | {
      /** Why there is no Setup: one sentence, the same whichever command prints it. */
      refused: string;
      root: string;
      /** The app, once that much is settled: what is open is its design system. */
      app?: string;
      /** Present when a choice settles it: pass the folder chosen as `choice.app` or `choice.designSystem`. */
      several?: Several;
      /** Present when the refusal is that the folder named as `choice.app` or `choice.designSystem` isn't one. */
      named?: "app" | "designSystem";
    };

/** `router`: what every app among the candidates has. An App Router app leaves the Pages Router ones out. */
export type Several =
  | { of: "app"; router: keyof typeof ROUTER_NAME; candidates: AppCandidate[] }
  | { of: "designSystem"; candidates: DesignSystemCandidate[] };

/** `importing`: how many of the app's files import one of `designSystems`, its design-system candidates' names. */
export type AppCandidate = { dir: string; designSystems: string[]; importing: number };

export type DesignSystemCandidate = { dir: string; name: string };

export type UncountedPackage = { dir: string; name: string; tsconfig: string | null };

export const ROUTER_NAME = { app: "App Router", pages: "Pages Router" } as const;

/**
 * Reads the repo around `cwd` and never writes, asks or prints. The app is `choice.app`, else the app
 * `cwd` is inside, else the only one (an App Router app before a Pages Router one). The design system is
 * the only candidate, else `choice.designSystem`, else, with no candidate, the app's own components folder. Candidates are in folder order.
 * Throws `findRepoRoot`'s error when no root is given and none is found.
 */
export function detectSetup(cwd: string, choice: SetupChoice = {}): Detection {
  const from = resolve(cwd);
  const root = choice.root === undefined ? findRepoRoot(from) : resolve(from, choice.root);
  const workspace = readWorkspace(root);
  const pkgs = workspacePackages(root, workspace);

  if (workspace.kind === "none" && isBelowRoot(root, from, pkgs, choice.app)) return { refused: NOT_AT_ROOT, root };
  const app = chooseApp(root, from, pkgs, choice.app);
  if ("refused" in app) return { ...app, root };
  const designSystem = choice.appOnly ? { chosen: undefined } : chooseDesignSystem(root, app.chosen, pkgs, choice.designSystem);
  if ("refused" in designSystem) return { ...designSystem, root, app: app.chosen.dir };

  return {
    setup: {
      root,
      workspace: { kind: workspace.kind, patterns: workspace.kind === "none" ? [] : workspace.patterns },
      packageManager: detectPackageManager(root),
      formatterConfig: formatterConfig(root),
      app: appFacts(root, app.chosen),
      designSystem: designSystem.chosen ?? null,
      uncounted: choice.appOnly || designSystem.chosen ? [] : uncountedPackages(root, app.chosen, pkgs),
    },
  };
}

/**
 * Whether the app meant is below the root, where only a workspace's can be chosen: the app named, else the app `from`
 * is in, is below it; or the root is no app, and there is one below.
 */
function isBelowRoot(root: string, from: string, pkgs: Pkg[], named: string | undefined): boolean {
  const meant = named === undefined ? from : resolve(root, named);
  return inAppBelow(root, meant) || (nextApps(pkgs).length === 0 && appBelow(root));
}

const NOT_AT_ROOT = "No workspace, and the app is not at the root. Without a workspace, Loupe installs only into an app at the top of the repository.";

/** The files of a Setup that its touch points are drawn from. Without `app`, only the root's. */
export type SetupFiles = {
  formatterConfig: Setup["formatterConfig"];
  app?: Pick<SetupApp, "dir" | "nextConfig" | "rootLayout">;
};

/**
 * The Setup's files with nothing chosen and nothing refused, for a command that has its app already or can
 * do without one: `init` before the check, and `remove` and `doctor` with the ledger's app, which they name
 * whether or not it is still a Next.js app. `app` is absolute or relative to the root, as in `SetupChoice`.
 */
export function setupFiles(root: string, app?: string): SetupFiles {
  return {
    formatterConfig: formatterConfig(root),
    ...(app === undefined ? {} : { app: appFiles(root, folderIn(root, app)) }),
  };
}

/**
 * The components folder of the design system in `dir` (absolute, or relative to the root), found as `detectSetup`
 * finds a Setup's: for `loupe generate` told a design system by hand, with no Setup in play. Where no folder holds
 * a `.tsx`, a folder of `.ts` components counts, as `generate` reads them and Loupe 0.0.7 read them by hand; the
 * Setup's, which `loupe check` grades, needs a `.tsx`. `null` when there is none to read.
 */
export function componentsFolderOf(root: string, dir: string): string | null {
  const folder = folderIn(root, dir);
  const abs = join(root, folder);
  const ds = { dir: folder, abs, json: readJson<PackageJson>(join(abs, "package.json")) ?? {} };
  return componentsFolder(ds).components ?? componentsFolder(ds, { tsxOnly: false }).components;
}

/** The refusal for a design system named that the app doesn't depend on. */
export function designSystemNamedNothing(named: string, app: string): string {
  return `${named} isn't a design system ${app} depends on.`;
}

/** `path`, absolute or relative to the root, as the Setup writes a folder: POSIX, "." for the root. */
export function folderIn(root: string, path: string): string {
  return toPosix(relative(root, resolve(root, path))) || ".";
}

/**
 * Where the folder `dir` (absolute, or relative to the root) really is, as `folderIn` writes it: the path the loader and
 * the meta lookup know it by, since each resolves every import to a real path. `null` when a link leads it out of the
 * repo. A folder that doesn't exist can't be followed, so it is returned as written.
 */
export function realFolderOf(root: string, dir: string): string | null {
  const abs = resolve(root, dir);
  if (!existsSync(abs)) return folderIn(root, dir);
  const inside = realInside(root, abs);
  return inside === null ? null : inside || ".";
}

/** Whether `a` and `b`, each absolute or relative to the root, are one folder: as written, or by where they really are. */
export function sameFolder(root: string, a: string, b: string): boolean {
  if (folderIn(root, a) === folderIn(root, b)) return true;
  const real = realFolderOf(root, a);
  return real !== null && real === realFolderOf(root, b);
}

function formatterConfig(root: string): string | null {
  return firstExisting(root, ["biome.jsonc", "biome.json"]);
}

function appFiles(root: string, dir: string): NonNullable<SetupFiles["app"]> {
  const within = (file: string) => posix.join(dir, file);
  // Next.js ignores `src/app` when there is an `app` at the app's root, with a layout or without.
  const appFolder = isDir(join(root, dir, "app")) ? "app" : "src/app";
  return {
    dir,
    nextConfig: firstExisting(root, ["ts", "mts", "js", "mjs"].map((ext) => within(`next.config.${ext}`))),
    rootLayout: firstExisting(root, [within(`${appFolder}/layout.tsx`)]),
  };
}

type Chosen<T> = { chosen: T } | { refused: string; several?: Several; named?: "app" | "designSystem" };

function chooseApp(root: string, from: string, pkgs: Pkg[], named: string | undefined): Chosen<Pkg> {
  const apps = nextApps(pkgs);
  if (named !== undefined) {
    const dir = folderIn(root, named);
    const found = apps.find((a) => a.dir === dir);
    return found ? { chosen: found } : { refused: `${named} is not a Next.js app in this workspace.`, named: "app" };
  }
  const here = apps.find((a) => from === a.abs || from.startsWith(a.abs + sep));
  if (here) return { chosen: here };
  const appRouter = apps.filter((a) => routers(a.abs).app);
  const candidates = appRouter.length > 0 ? appRouter : apps;
  const [only] = candidates;
  if (!only) return { refused: "No Next.js app found in this workspace." };
  if (candidates.length === 1) return { chosen: only };
  const router = appRouter.length > 0 ? "app" : "pages";
  return {
    refused: `Several ${ROUTER_NAME[router]} apps; pass the app to check.`,
    several: {
      of: "app",
      router,
      candidates: candidates.map((a) => {
        const designSystems = designSystemCandidates(root, a, pkgs).map((d) => d.name);
        return { dir: a.dir, designSystems, importing: filesImporting(a, designSystems) };
      }),
    },
  };
}

type Candidate = { pkg: Pkg; name: string; kind: SetupDesignSystem["kind"] };

/** The workspace packages the app depends on, other than itself. */
function dependenciesOf(app: Pkg, pkgs: Pkg[]): Pkg[] {
  const deps = new Set(dependencyNames(app.json));
  return pkgs.filter((pkg) => pkg !== app && pkg.json.name !== undefined && deps.has(pkg.json.name));
}

/**
 * Workspace packages the app depends on that could be its design system. One whose folder a link leads out of the
 * repo is none, and nothing in it is read: Loupe reads and records only what is inside the repo.
 */
function designSystemCandidates(root: string, app: Pkg, pkgs: Pkg[]): Candidate[] {
  return dependenciesOf(app, pkgs).flatMap((pkg): Candidate[] => {
    const name = pkg.json.name as string;
    if (linksOut(root, pkg.abs)) return [];
    if (existsSync(join(pkg.abs, "components.json"))) return [{ pkg, name, kind: "shadcn" }];
    const cva =
      dependencyNames(pkg.json).includes("class-variance-authority") && sourceFiles(pkg.abs, /\.tsx$/).length > 0;
    return cva ? [{ pkg, name, kind: "cva" }] : [];
  });
}

/**
 * The dependencies that hold `.tsx` where none is a candidate. Not the workspace root, which holds every package's
 * files and could never be the design system, nor a folder a link leads out of the repo, in which nothing is read.
 */
function uncountedPackages(root: string, app: Pkg, pkgs: Pkg[]): UncountedPackage[] {
  return dependenciesOf(app, pkgs)
    .filter((pkg) => pkg.dir !== "." && !linksOut(root, pkg.abs) && holdsReadableTsx(pkg.abs))
    .map((pkg) => ({ dir: pkg.dir, name: pkg.json.name as string, tsconfig: firstExisting(root, [posix.join(pkg.dir, "tsconfig.json")]) }));
}

/** Whether `dir` holds a `.tsx`, or false where a folder in it can't be read: that package goes unnamed, and the check goes on. */
function holdsReadableTsx(dir: string): boolean {
  try {
    return sourceFiles(dir, /\.tsx$/).length > 0;
  } catch {
    return false;
  }
}

function chooseDesignSystem(root: string, app: Pkg, pkgs: Pkg[], named: string | undefined): Chosen<SetupDesignSystem | undefined> {
  const candidates = designSystemCandidates(root, app, pkgs);
  if (candidates.length <= 1) {
    const [only] = candidates;
    const linkedOut = only ? undefined : dependenciesOf(app, pkgs).find((pkg) => linksOut(root, pkg.abs));
    if (linkedOut) {
      return { refused: `${linkedOut.dir} is a link that leads out of the repo, and Loupe reads only inside it: it can't be the design system.` };
    }
    // A package wins: the app's own folder is looked for only where it depends on none.
    return only ? { chosen: designSystemFacts(root, only) } : ownComponents(root, app, pkgs);
  }
  // A package the app names by its link or by where the link leads is the same one: `generate` records the latter.
  const found = named === undefined ? undefined : candidates.find((d) => sameFolder(root, d.pkg.dir, named));
  if (found) return { chosen: designSystemFacts(root, found) };
  if (named !== undefined) return { refused: designSystemNamedNothing(named, app.dir), named: "designSystem" };
  return {
    refused: "Several design systems; pass the one to check.",
    several: { of: "designSystem", candidates: candidates.map((d) => ({ dir: d.pkg.dir, name: d.name })) },
  };
}

/**
 * The app's own components as its design system: the one folder its `components.json` names for shadcn's `ui`. The
 * alias is read as an import in the app is, through its tsconfig, since that is how the loader finds each component:
 * there is no folder to fall back on, as a package has. Refused where it leads out of the app, by its letters or through
 * a link, and no folder out there is read. `undefined` when the app has no such folder.
 */
function ownComponents(root: string, app: Pkg, pkgs: Pkg[]): Chosen<SetupDesignSystem | undefined> {
  const file = posix.join(app.dir, "components.json");
  const appIs = realFolderOf(root, app.dir);
  // An app that is itself out of the repo has nothing Loupe reads.
  if (appIs === null || leadsOut(app.dir) || !existsSync(join(root, file))) return { chosen: undefined };
  // `generate` and the loader know the app by the folder recorded for it, and each component by its real path.
  if (appIs !== app.dir) return { refused: `${app.dir} is a link to ${appIs}, and Loupe reads an app's own components only where the app really is: they can't be the design system.` };
  if (linksOut(root, join(root, file))) {
    return { refused: `${file} is a link that leads out of the repo, and Loupe reads only inside it: the app's own components can't be the design system.` };
  }
  const leading = (outOf: string, reads: string) => ({
    refused: `${file} names a components folder that leads out of ${outOf}, and ${reads} only inside it: it can't be the design system.`,
  });

  let empty: string | undefined;
  // TypeScript uses the first `paths` target that exists; a later fallback is not the folder read.
  const folders = uiFolders(app);
  const used = folders.find((one) => existsSync(one));
  for (const abs of folders) {
    const written = folderIn(root, abs);
    const folder = leadsOut(written) ? null : spelledFolderOf(root, abs);
    if (folder === null) {
      if (used !== undefined && abs !== used) continue;
      return leading("the repo", "Loupe reads");
    }
    if (!isInside(folder, app.dir === "." ? "" : app.dir)) {
      // Another package's components, as in shadcn's monorepo template, aren't the app's own: it has none.
      if (pkgs.some((pkg) => pkg !== app && pkg.dir !== "." && isInside(folder, pkg.dir))) continue;
      if (used !== undefined && abs !== used) continue;
      return leading(app.dir, "Loupe reads an app's own components");
    }
    if (folder !== app.dir && existsSync(join(root, folder, "tsconfig.json"))) {
      return { refused: `${folder} has a tsconfig.json of its own, and Loupe reads an app's own components through the app's: it can't be the design system.` };
    }
    if (!isAppsOwnFolder(root, folder, app.dir) || holdsRoutes(app, folder)) continue;
    if (generatedFrom([join(root, folder)], [], { ownPackageOnly: true }).some((source) => source.endsWith(".tsx"))) {
      return { chosen: ownFacts(root, app, folder, folder) };
    }
    empty ??= folder;
  }
  return { chosen: empty === undefined ? undefined : ownFacts(root, app, empty, null) };
}

/**
 * `realFolderOf`, spelled as the disk spells it: a file system that ignores case takes `./Components/UI` for
 * `components/ui`, and `generate` reads the files under the second.
 */
function spelledFolderOf(root: string, abs: string): string | null {
  if (!existsSync(abs)) return folderIn(root, abs);
  const inside = folderIn(realpathSync.native(root), realpathSync.native(abs));
  return leadsOut(inside) ? null : inside;
}

function ownFacts(root: string, app: Pkg, dir: string, components: string | null): SetupDesignSystem {
  const tsconfig = firstExisting(root, [posix.join(app.dir, "tsconfig.json")]);
  return { dir, name: null, kind: "shadcn", builtOn: builtOn(app.json), tsconfig, components, strayAlias: null };
}

/** Where the app's `components.json` says shadcn's `ui` is, as absolute folders, likeliest first: `ui`, else `components` + `/ui`. */
function uiFolders(app: Pkg): string[] {
  const aliases = readJson<ComponentsJson>(join(app.abs, "components.json"))?.aliases;
  const { ui, components } = aliases ?? {};
  const alias = typeof ui === "string" ? ui : typeof components === "string" ? `${components}/ui` : "";
  // A path, which no import alias is, says where the folder is all the same.
  const folders = isPathSpecifier(alias) ? [resolve(app.abs, alias)] : throughTsconfig(join(app.abs, "tsconfig.json"), alias);
  // No file system holds a path with a null byte, which Node throws on, or one longer than PATH_MAX, which is slow to look for.
  return folders.filter((abs) => !abs.includes("\0") && abs.length <= 4096);
}

/** Whether `folder` is the app's own or holds its `app` routes, whose imports the loader must still swap. */
function holdsRoutes(app: Pkg, folder: string): boolean {
  return ["app", "src/app"].some((routes) => isInside(posix.join(app.dir, routes), folder));
}

/**
 * Whether the design system adapt-list.json records is app `app`'s own components folder, as `generate` wrote it: a
 * folder of the app's that is its own components folder. `components` is what it records for `dir`.
 */
export function isRecordedOwn(root: string, dir: string | undefined, components: string | undefined, app: string): boolean {
  return dir !== undefined && components === dir && isAppsOwnFolder(root, dir, app);
}

/** Whether the Setup finds `dir` as app `app`'s own components: its components.json's folder, where it depends on no package. */
export function isFoundOwn(root: string, dir: string, app: string): boolean {
  if (!isAppsOwnFolder(root, dir, app)) return false;
  const pkgs = workspacePackages(root, readWorkspace(root));
  const pkg = pkgs.find((one) => one.dir === (app || "."));
  const found = pkg && chooseDesignSystem(root, pkg, pkgs, undefined);
  return found !== undefined && "chosen" in found && found.chosen?.name === null && found.chosen.dir === dir;
}

/**
 * Whether `dir` is a folder of app `app`'s own, with no package behind it: below the app, in no `node_modules`, dot
 * folder or folder with a package.json, and with no tsconfig.json of its own. `generate` then reads it with the rest
 * of the app, through the app's tsconfig. Both are relative to the root, which is `.` or `""`.
 */
function isAppsOwnFolder(root: string, dir: string, app: string): boolean {
  const inApp = posix.relative(app, dir);
  if (inApp === "" || leadsOut(inApp) || existsSync(join(root, dir, "tsconfig.json"))) return false;
  // Asked of a file in it, relative to the app: what an app at a root owns is what any app's own package holds.
  return isAppFile(`${inApp}/${PROBE}`, "", (folder) => existsSync(join(root, app, folder, "package.json")));
}

function appFacts(root: string, app: Pkg): SetupApp {
  const installed = nextDir(app.abs);
  const version = installed ? readJson<{ version?: string }>(join(installed, "package.json"))?.version : undefined;
  const babel = babelConfig(app.abs);
  const within = (file: string) => posix.join(app.dir, file);
  return {
    ...appFiles(root, app.dir),
    next: installed && version ? { version, react: bundledReact(installed) ?? null } : null,
    routers: routers(app.abs),
    dev: devCommand(app.json.scripts) ?? null,
    babelConfig: babel ? within(babel) : null,
    reactCompiler: usesReactCompiler(app.abs),
    tsconfig: firstExisting(root, [within("tsconfig.json")]),
    declares: { next: declaredRange(app.json, "next") ?? null, react: declaredRange(app.json, "react") ?? null },
    workspaceProtocol: workspaceProtocol(app.json),
  };
}

/** The `workspace:` range the app's package.json uses most; a tie goes to the first in code-unit order. */
function workspaceProtocol(json: PackageJson): string | null {
  const tally = new Map<string, number>();
  for (const value of [...Object.values(json.dependencies ?? {}), ...Object.values(json.devDependencies ?? {})]) {
    if (typeof value === "string" && value.startsWith("workspace:")) tally.set(value, (tally.get(value) ?? 0) + 1);
  }
  return [...tally].sort(([a, x], [b, y]) => y - x || (a < b ? -1 : 1))[0]?.[0] ?? null;
}

function designSystemFacts(root: string, { pkg, name, kind }: Candidate): SetupDesignSystem {
  return {
    dir: pkg.dir,
    name,
    kind,
    builtOn: builtOn(pkg.json),
    tsconfig: firstExisting(root, [posix.join(pkg.dir, "tsconfig.json")]),
    ...componentsFolder(pkg),
  };
}

function builtOn(json: PackageJson): SetupDesignSystem["builtOn"] {
  const deps = dependencyNames(json);
  if (deps.some((d) => d === "@base-ui/react" || d === "@base-ui-components/react")) return "base-ui";
  const radix = deps.some((d) => d === "radix-ui" || (d.startsWith("@radix-ui/react-") && d !== "@radix-ui/react-icons"));
  return radix ? "radix" : "neither";
}

type ComponentsJson = { aliases?: { ui?: unknown; components?: unknown } };

/** Where a design system's components are when its `components.json` says nowhere that holds them. */
export const DEFAULT_COMPONENTS = ["components", "src/components"];

/**
 * shadcn's `aliases.ui` is an import specifier, so it is resolved as an import is: through the package's
 * `exports`, then its tsconfig (`paths`, else `baseUrl`), then read as a path under the package. Where it
 * leads to no source (`~/components/ui` with no `paths` for it), the folder is `components`, else
 * `src/components`, as without an alias and as Loupe 0.0.7 read it. The package root comes after them, and so
 * does every folder an alias naming the package itself leads to: 0.0.7 read `components` for that alias.
 * A folder counts only if it holds a `.tsx`, or with `tsxOnly` false any file `generate` reads.
 */
function componentsFolder(ds: Pkg, { tsxOnly = true } = {}): Pick<SetupDesignSystem, "components" | "strayAlias"> {
  const counts = (file: string) => !tsxOnly || file.endsWith(".tsx");
  const ui = readJson<ComponentsJson>(join(ds.abs, "components.json"))?.aliases?.ui;
  // An alias that isn't a string names nothing, as a missing one does.
  const named = typeof ui === "string" ? foldersOf(ds, ui) : [];
  // An alias naming the package leads to its root or its main entry's folder, after where 0.0.7 looked.
  const last = (folder: string) => folder === "." || ui === ds.json.name;
  const folders = [...named.filter((folder) => !last(folder)), ...DEFAULT_COMPONENTS, ...named.filter(last)];
  const found = folders.find((folder) => holdsSource(ds, folder, counts));
  if (found === undefined) return { components: null, strayAlias: null };
  // Read where 0.0.7 looked because the alias leads to no source at all, which the check says. An alias naming the
  // package leads to its root, which holds the source, so it is no stray, though `components` is read before it.
  const stray = typeof ui === "string" && !named.some((folder) => holdsSource(ds, folder, counts));
  return { components: posix.join(ds.dir, aboveUi(found)), strayAlias: stray ? ui : null };
}

/**
 * Whether `folder` holds a file `generate` would read that `counts` takes, and is the design system's own: a link
 * that leads out of the package isn't. Stories, tests and specs are skipped, as `generate` skips them.
 */
function holdsSource(ds: Pkg, folder: string, counts: (file: string) => boolean): boolean {
  const abs = join(ds.abs, folder);
  return generatedFrom([abs]).some(counts) && realInside(ds.abs, abs) !== null;
}

/**
 * Where `abs` really is inside package `pkgAbs`, following links, as a path relative to the package's real root
 * with forward slashes (`""` for the root itself), or `null` when it leads out of the package.
 */
export function realInside(pkgAbs: string, abs: string): string | null {
  const inside = relative(realpathSync(pkgAbs), realpathSync(abs));
  if (leadsOut(inside)) return null;
  return toPosix(inside);
}

/** Whether `abs` is there and a link leads it out of the folder `pkgAbs`. */
export function linksOut(pkgAbs: string, abs: string): boolean {
  return existsSync(abs) && realInside(pkgAbs, abs) === null;
}

/**
 * shadcn nests `ui` in the components folder (`components/ui`), and `generate` reads that folder whole: a
 * folder inside one named `components` gives that one, as every Loupe before the components folder was
 * recorded read it, so an alias to `components/shadcn` reads as `components/ui` does.
 */
function aboveUi(folder: string): string {
  const parts = folder.split("/");
  const last = parts.lastIndexOf("components");
  return last === -1 ? folder : parts.slice(0, last + 1).join("/");
}

/** The folders in the design system that `specifier` may name, likeliest first, relative to the package. */
function foldersOf(ds: Pkg, specifier: string): string[] {
  const name = ds.json.name ?? "";
  const subpath = specifier === name ? "." : specifier.startsWith(`${name}/`) ? `./${specifier.slice(name.length + 1)}` : undefined;
  const asPath = subpath ?? (specifier.startsWith("@/") ? `./${specifier.slice(2)}` : undefined);
  return [
    ...(subpath === undefined ? [] : throughExports(ds.json.exports, subpath)),
    ...throughTsconfig(join(ds.abs, "tsconfig.json"), specifier).map((abs) => toPosix(relative(ds.abs, abs))),
    ...(asPath === undefined ? [] : [asPath]),
  ]
    .map((folder) => posix.join(".", folder).replace(/\/$/, ""))
    .filter((folder) => !leadsOut(folder));
}

/** A file name no package has: asking where it resolves says where a folder's files are served from. */
const PROBE = "__loupe__";

type Pattern = { key: string; star: string; whole: boolean };

/**
 * The `*` patterns among `keys` whose text before the `*` begins `probe`, as Node and TypeScript rank
 * them: the longest such text first. `whole` says the text after the `*` ends `probe` too, which both
 * ask of a match, and those come before the rest. `star` is what the `*` stands for.
 */
function patternsFor(keys: string[], probe: string): Pattern[] {
  return keys
    .filter((key) => key.includes("*") && probe.startsWith(beforeStar(key)))
    .map((key) => {
      const after = key.slice(key.indexOf("*") + 1);
      const rest = probe.slice(beforeStar(key).length);
      const whole = rest.endsWith(after);
      return { key, whole, star: whole ? rest.slice(0, rest.length - after.length) : rest };
    })
    .sort((a, b) => Number(b.whole) - Number(a.whole) || beforeStar(b.key).length - beforeStar(a.key).length);
}

function beforeStar(pattern: string): string {
  return pattern.slice(0, pattern.indexOf("*"));
}

/** Where `exports` serves the files of `subpath` ("./components") from: one folder per target it names. */
function throughExports(exports: unknown, subpath: string): string[] {
  // Node's shorthand: `exports` with no "./…" key is the package's main entry, ".".
  const entries = isRecord(exports) && Object.keys(exports).some((k) => k.startsWith(".")) ? exports : { ".": exports };
  // An entry of its own, such as "./components": "./src/components/index.ts", is served from that file's folder.
  const own = targets(entries[subpath]);
  if (own.length > 0) return own.map((file) => posix.dirname(file));
  const patterns = patternsFor(Object.keys(entries), `${subpath}/${PROBE}`);
  // Node serves an import from one pattern, the first here. One that ends in an extension
  // ("./components/*.js") and begins with as much serves the imports written with it, so it is read
  // after; a shorter one serves none.
  const best = patterns.find((p) => p.whole);
  const asLong = (p: Pattern) => !best || beforeStar(p.key).length >= beforeStar(best.key).length;
  return patterns
    .filter((p) => p === best || (!p.whole && asLong(p)))
    .flatMap((pattern) =>
      targets(entries[pattern.key])
        .filter((to) => to.includes("*"))
        .map((to) => posix.dirname(beforeStar(to) + pattern.star)),
    );
}

/** Every file an `exports` entry may resolve to: a string, a list of fallbacks, or conditions, nested. */
function targets(entry: unknown): string[] {
  if (typeof entry === "string") return [entry];
  if (Array.isArray(entry)) return entry.flatMap(targets);
  return isRecord(entry) ? Object.values(entry).flatMap(targets) : [];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Reads a tsconfig as TypeScript does, `extends` and comments included, without listing its files. */
const CONFIG_HOST: ts.ParseConfigHost = {
  useCaseSensitiveFileNames: ts.sys.useCaseSensitiveFileNames,
  readDirectory: () => [],
  fileExists: ts.sys.fileExists,
  readFile: ts.sys.readFile,
};

/** Whether `specifier` is a path, relative or absolute, rather than an alias or a package. */
function isPathSpecifier(specifier: string): boolean {
  return /^\.\.?(\/|$)/.test(specifier) || isAbsolute(specifier);
}

/** What a module's file may end in, where a `paths` target names it without, or as it is built. */
const SOURCE_EXTENSIONS = [".ts", ".tsx", ".mts", ".cts", ".js", ".jsx", ".mjs", ".cjs"];

/**
 * Where `tsconfig` sends `specifier` ("@/components/ui") and the files under it, as absolute folders, as
 * TypeScript does: the alias itself through the `paths` entry for it; a file under it through the pattern
 * it matches, else from `baseUrl`. A relative specifier takes none of them.
 */
function throughTsconfig(tsconfig: string, specifier: string): string[] {
  if (specifier === "" || isPathSpecifier(specifier) || !existsSync(tsconfig)) return [];
  // With `/`: on a Windows path, TypeScript throws where it should report a syntax error in the file.
  const json: unknown = ts.readConfigFile(toPosix(tsconfig), ts.sys.readFile).config ?? {};
  const { options } = ts.parseJsonConfigFileContent(json, CONFIG_HOST, dirname(tsconfig), undefined, tsconfig);
  const paths: Record<string, unknown> = options.paths ?? {};
  // `paths` are relative to `baseUrl`, else to the config that declares them, which `extends` may make another.
  const base = options.baseUrl ?? (options as { pathsBasePath?: string }).pathsBasePath ?? dirname(tsconfig);
  // An entry TypeScript would reject, such as one target that isn't in a list, names nothing.
  const listed = (key: string): string[] => {
    const to: unknown = paths[key];
    return (Array.isArray(to) ? to : []).filter((t): t is string => typeof t === "string");
  };
  // An entry for the alias itself names the folder, or a file in it such as its index.
  const itself = (Object.keys(paths).includes(specifier) ? listed(specifier) : []).flatMap((to) => {
    const abs = resolve(base, to);
    if (isDir(abs)) return [abs];
    // A file may be named without its extension, or with the one it is built to (`index.js` for `index.ts`).
    const stem = abs.replace(/\.[cm]?jsx?$/, "");
    return [abs, ...SOURCE_EXTENSIONS.map((ext) => stem + ext)].some((file) => existsSync(file)) ? [dirname(abs)] : [];
  });
  // A file under the alias: the pattern that matches is the whole answer, and `baseUrl` is read without one.
  const pattern = patternsFor(Object.keys(paths), `${specifier}/${PROBE}`).find((p) => p.whole);
  // A function, so that a `$` in the alias is kept as it is.
  const under = pattern
    ? listed(pattern.key).map((to) => dirname(resolve(base, to.replace("*", () => pattern.star))))
    : options.baseUrl === undefined
      ? []
      : [resolve(options.baseUrl, specifier)];
  return [...itself, ...under];
}

function firstExisting(root: string, files: string[]): string | null {
  return files.find((file) => existsSync(join(root, file))) ?? null;
}

function toPosix(path: string): string {
  return path.split(sep).join("/");
}
