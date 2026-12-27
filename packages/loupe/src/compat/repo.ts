import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { isAppFile } from "../adapt-list.js";
import { parseJsonText, withoutBom } from "../bom.js";
import { APP_FOLDER_LEDGER_PATH } from "../names.js";
import { type PackageManager, packageManagerFor } from "../package-manager/package-manager.js";

export type PackageJson = {
  name?: string;
  scripts?: Record<string, string>;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
  workspaces?: string[] | { packages?: string[] };
  /** Corepack's field, such as `pnpm@10.18.3`: which package manager the repo uses, and which version of it. */
  packageManager?: string;
  /** Read as Node does, by the Setup, to find where a design system's components are. */
  exports?: unknown;
};

export type Pkg = {
  /** Relative to the workspace root, with forward slashes ("apps/app"). */
  dir: string;
  abs: string;
  json: PackageJson;
};

export type Workspace =
  | { kind: "pnpm"; patterns: string[] }
  | { kind: "npm" | "yarn" | "bun"; patterns: string[] }
  | { kind: "none" };

/** The package managers Loupe can tell apart. Which of them it installs with is the Package manager's to say (ADR 0015). */
export type PackageManagerName = "pnpm" | "npm" | "yarn" | "bun";

/** A file at the root that only one package manager writes or reads: its lockfile, or pnpm's workspace file. */
export type PackageManagerSign = { file: string; name: PackageManagerName };

/**
 * Which package manager a repo uses, as its root says, and what was seen there. A fact, read from disk each run and
 * never recorded; `package-manager/package-manager.ts` turns it into commands.
 */
export type DetectedPackageManager = {
  /**
   * The root `package.json`'s `packageManager` field wins. Without one, the signs decide when they all name the
   * same package manager. `null` is not decided: a field that names none of the four, signs that disagree, or no
   * sign at all.
   */
  name: PackageManagerName | null;
  /** The `packageManager` field as written, such as `pnpm@10.18.3`; `null` when there is none, or it is no text. */
  field: string | null;
  /** Every sign at the root, in `PACKAGE_MANAGER_SIGNS`' order. */
  signs: PackageManagerSign[];
};

/**
 * The lockfiles each package manager writes, and pnpm's workspace file, which no other reads. Detection's own list:
 * it names package managers Loupe has no adapter for, so it asks no adapter for its lockfile.
 */
const PACKAGE_MANAGER_SIGNS: readonly PackageManagerSign[] = [
  { file: "pnpm-lock.yaml", name: "pnpm" },
  // Counted without a `packages` list too: whatever it holds, pnpm alone reads it.
  { file: "pnpm-workspace.yaml", name: "pnpm" },
  { file: "package-lock.json", name: "npm" },
  { file: "npm-shrinkwrap.json", name: "npm" },
  { file: "yarn.lock", name: "yarn" },
  { file: "bun.lock", name: "bun" },
  { file: "bun.lockb", name: "bun" },
];

const SKIP = new Set(["node_modules", ".next", ".git", "dist", ".turbo"]);

/** The JSON in the file at `path`; undefined when there is no such file, or it isn't JSON. A byte order mark before it is skipped. */
export function readJson<T>(path: string): T | undefined {
  try {
    return parseJsonText(readFileSync(path, "utf8")) as T;
  } catch {
    return undefined;
  }
}

export function isDir(path: string): boolean {
  try {
    return statSync(path).isDirectory();
  } catch {
    return false;
  }
}

/** The nearest directory up from `cwd` that declares a workspace, if there is one. */
export function findWorkspace(cwd: string): string | undefined {
  for (let dir = cwd; ; dir = dirname(dir)) {
    if (listsPackages(dir)) return dir;
    if (readJson<PackageJson>(join(dir, "package.json"))?.workspaces) return dir;
    if (dirname(dir) === dir) return undefined;
  }
}

/**
 * The root `withLoupe`'s loader reads the Product layer against, so a run from the app
 * folder agrees with it even when the workspace sits inside a larger git checkout, or the
 * app's own package.json declares `workspaces`. The pnpm workspace comes first;
 * `findWorkspace` alone would stop at such an app.
 */
export function findRepoRoot(from: string): string {
  const root = repoRootAbove(from);
  if (root === undefined) throw new Error(`No git repository above ${from}; pass --root <dir>`);
  return root;
}

/**
 * `findRepoRoot`, but `from` itself where that would throw. `check`, `init`, `remove` and `doctor` take
 * it: each says in its own words what is wrong with a folder that no repo holds.
 */
export function repoRootOrHere(from: string): string {
  return repoRootAbove(from) ?? resolve(from);
}

/**
 * The one rule for a repo's root (ADR 0015), which the CLI and `withLoupe` both take: the nearest workspace file
 * above `from`, a `pnpm-workspace.yaml` before a `package.json` with `workspaces`, else the top of the git
 * repository. A `pnpm-workspace.yaml` that lists no packages is no workspace (ADR 0017), so it is passed over.
 * With no git repository either, as in a container that copies a single app without its `.git`, the folder a single
 * app's install is in, else the one with pnpm's settings. `undefined` when `from` is under none of them.
 */
export function repoRootAbove(from: string): string | undefined {
  const start = resolve(from);
  const holding = (name: string) => nearest(start, (dir) => existsSync(join(dir, name)));
  return nearest(start, listsPackages) ?? findWorkspace(start) ?? holding(".git") ?? holding(APP_FOLDER_LEDGER_PATH) ?? holding(PNPM_WORKSPACE);
}

/** The nearest directory up from `from` that passes `test`, if there is one. */
function nearest(from: string, test: (dir: string) => boolean): string | undefined {
  for (let dir = from; ; dir = dirname(dir)) {
    if (test(dir)) return dir;
    if (dirname(dir) === dir) return undefined;
  }
}

const PNPM_WORKSPACE = "pnpm-workspace.yaml";

/** The text of the `pnpm-workspace.yaml` in `dir`; undefined when there is none. */
function pnpmWorkspaceFile(dir: string): string | undefined {
  const file = join(dir, PNPM_WORKSPACE);
  return existsSync(file) ? withoutBom(readFileSync(file, "utf8")) : undefined;
}

/**
 * Whether `dir`'s `pnpm-workspace.yaml` makes it a workspace: its `packages` key lists something, whatever that is.
 * pnpm 11 writes the file into a single app too, with its own settings alone.
 */
function listsPackages(dir: string): boolean {
  const lines = (pnpmWorkspaceFile(dir) ?? "").split(/\r?\n/).map((line) => line.replace(/(^|\s)#.*/, "").trimEnd());
  const key = lines.findIndex((line) => /^(["']?)packages\1\s*:/.test(line));
  if (key === -1) return false;
  const beside = (lines[key] ?? "").replace(/^[^:]*:\s*/, "");
  if (beside !== "") return !/^(\[\s*\]|\{\s*\}|null|~)$/.test(beside);
  // The value is on the lines below: a list, which may start at the margin, or anything indented. The next key is neither.
  const below = lines.slice(key + 1).find((line) => line !== "") ?? "";
  return /^(\s|-)/.test(below);
}

function normalise(pattern: string): string {
  return pattern.replace(/^\.\//, "").replace(/\/+$/, "");
}

function pnpmPatterns(yaml: string): string[] {
  const patterns: string[] = [];
  let inPackages = false;
  for (const line of yaml.split("\n")) {
    if (/^packages\s*:/.test(line)) {
      inPackages = true;
      continue;
    }
    if (!inPackages || /^\s*(#|$)/.test(line)) continue;
    const item = /^\s*-\s*['"]?([^'"#\s]+)['"]?/.exec(line);
    if (item?.[1]) patterns.push(normalise(item[1]));
    else if (/^\S/.test(line)) inPackages = false;
  }
  return patterns;
}

/**
 * The workspace declared at `root`. A `pnpm-workspace.yaml` that lists packages comes first, except where the repo says
 * it uses another package manager (`named`) and lists `workspaces` too: only pnpm reads that file.
 */
export function readWorkspace(root: string): Workspace {
  const named = detectPackageManager(root).name;
  const ws = readJson<PackageJson>(join(root, "package.json"))?.workspaces;
  if (listsPackages(root) && !(ws && named !== null && named !== "pnpm")) return { kind: "pnpm", patterns: pnpmPatterns(pnpmWorkspaceFile(root) ?? "") };
  if (!ws) return { kind: "none" };
  // Whatever else the field holds names no package, and the grades then refuse the workspace.
  const listed: unknown = Array.isArray(ws) ? ws : ws.packages;
  const patterns = (Array.isArray(listed) ? listed : []).filter((p): p is string => typeof p === "string").map(normalise);
  // `workspaces` under pnpm, which doesn't read it, stays the package.json kind; the grades say so.
  if (named !== null) return { kind: named === "pnpm" ? "npm" : named, patterns };
  if (existsSync(join(root, "yarn.lock"))) return { kind: "yarn", patterns };
  if (existsSync(join(root, "bun.lock")) || existsSync(join(root, "bun.lockb"))) {
    return { kind: "bun", patterns };
  }
  return { kind: "npm", patterns };
}

/**
 * Which package manager the repo at `root` uses, by ADR 0015's rule: see `DetectedPackageManager`. It reads the
 * root alone, so a command with no Setup (`remove`, or `init` before its check) can ask it too.
 */
export function detectPackageManager(root: string): DetectedPackageManager {
  const written: unknown = readJson<PackageJson>(join(root, "package.json"))?.packageManager;
  const field = typeof written === "string" && written !== "" ? written : null;
  const signs = PACKAGE_MANAGER_SIGNS.filter((sign) => existsSync(join(root, sign.file))).map((sign) => ({ ...sign }));
  if (field !== null) return { name: namedBy(field), field, signs };
  const [only, ...others] = new Set(signs.map((sign) => sign.name));
  return { name: only !== undefined && others.length === 0 ? only : null, field, signs };
}

/** The Package manager of the repo at `root`, for a command with no Setup to read it from; `null` as `packageManagerFor` has it. */
export function packageManagerAt(root: string): PackageManager | null {
  return packageManagerFor(detectPackageManager(root));
}

/** The package manager a `packageManager` field names: `pnpm@10.18.3`, or the bare name some repos write. */
function namedBy(field: string): PackageManagerName | null {
  const name = field.split("@", 1)[0];
  return PACKAGE_MANAGER_SIGNS.find((sign) => sign.name === name)?.name ?? null;
}

export function coversPackages(workspace: Workspace): boolean {
  return (
    workspace.kind !== "none" &&
    workspace.patterns.some((p) => p === "packages/*" || p === "packages/**")
  );
}

/**
 * Whether a `!` pattern leaves `dir` out of a workspace listed in the root `package.json`. One in `pnpm-workspace.yaml`
 * isn't read: pnpm repos are graded as they were before npm's.
 */
export function leavesOut(workspace: Workspace, dir: string): boolean {
  if (workspace.kind === "none" || workspace.kind === "pnpm") return false;
  return workspace.patterns.some((p) => p.startsWith("!") && globRegex(normalise(p.slice(1))).test(dir));
}

function toPkg(root: string, abs: string): Pkg | undefined {
  const json = readJson<PackageJson>(join(abs, "package.json"));
  if (!json) return undefined;
  return { dir: relative(root, abs).split(sep).join("/") || ".", abs, json };
}

function subdirs(dir: string): string[] {
  if (!isDir(dir)) return [];
  return readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isDirectory() && !SKIP.has(e.name))
    .map((e) => join(dir, e.name));
}

function segmentRegex(segment: string): RegExp {
  const escaped = segment.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*");
  return new RegExp(`^${escaped}$`);
}

/** A whole pattern: `*` stays within a segment, `**` crosses them. */
function globRegex(pattern: string): RegExp {
  const escaped = pattern.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*+/g, (stars) => (stars === "*" ? "[^/]*" : ".*"));
  return new RegExp(`^${escaped}$`);
}

/** Directories matching `segments` under `base`; `*` matches within a segment, `**` any depth. */
function expand(base: string, segments: string[]): string[] {
  const [segment, ...rest] = segments;
  if (segment === undefined) return [base];
  if (segment === "**") {
    const all: string[] = [];
    const walk = (dir: string) => {
      all.push(...expand(dir, rest));
      for (const sub of subdirs(dir)) walk(sub);
    };
    walk(base);
    return all;
  }
  if (!segment.includes("*")) return expand(join(base, segment), rest);
  const match = segmentRegex(segment);
  return subdirs(base)
    .filter((dir) => match.test(dir.slice(dir.lastIndexOf(sep) + 1)))
    .flatMap((dir) => expand(dir, rest));
}

export function workspacePackages(root: string, workspace: Workspace): Pkg[] {
  if (workspace.kind === "none") {
    const self = toPkg(root, root);
    return self ? [self] : [];
  }
  // pnpm always counts the root as a project, whatever `packages` lists; npm, Yarn and Bun count only what `workspaces` names.
  const dirs = new Set([
    ...(workspace.kind === "pnpm" ? [root] : []),
    ...workspace.patterns.filter((p) => !p.startsWith("!")).flatMap((p) => expand(root, p.split("/"))),
  ]);
  return [...dirs].flatMap((dir) => toPkg(root, dir) ?? []).filter((pkg) => !leavesOut(workspace, pkg.dir)).sort((a, b) => a.dir.localeCompare(b.dir));
}

/** The range `json` declares for `name`, in `dependencies` before `devDependencies`; a value that isn't a string names none. */
export function declaredRange(json: PackageJson, name: string): string | undefined {
  const range: unknown = json.dependencies?.[name] ?? json.devDependencies?.[name];
  return typeof range === "string" ? range : undefined;
}

export function dependencyNames(json: PackageJson): string[] {
  return Object.keys({ ...json.dependencies, ...json.devDependencies, ...json.peerDependencies });
}

export function routers(appAbs: string): { app: boolean; pages: boolean } {
  return {
    app: isDir(join(appAbs, "app")) || isDir(join(appAbs, "src", "app")),
    pages: isDir(join(appAbs, "pages")) || isDir(join(appAbs, "src", "pages")),
  };
}

export function nextApps(pkgs: Pkg[]): Pkg[] {
  return pkgs.filter((p) => {
    if (!dependencyNames(p.json).includes("next")) return false;
    const r = routers(p.abs);
    return r.app || r.pages;
  });
}

/** Whether `abs` is a Next.js app's folder. */
function isNextApp(abs: string): boolean {
  const pkg = toPkg(abs, abs);
  return pkg !== undefined && nextApps([pkg]).length > 0;
}

/** Whether `dir` is a Next.js app below `root`, or in one. */
export function inAppBelow(root: string, dir: string): boolean {
  return dir.startsWith(root + sep) && (isNextApp(dir) || inAppBelow(root, dirname(dir)));
}

/**
 * Whether a folder up to `levels` below `root` is a Next.js app: `web`, `apps/web` or `clients/acme/web`. It only picks
 * which refusal is said, so it doesn't walk a whole repo for it. One that can't be read, such as a database's, holds none.
 */
export function appBelow(root: string, levels = 3): boolean {
  if (levels === 0) return false;
  try {
    return subdirs(root).some((dir) => isNextApp(dir) || appBelow(dir, levels - 1));
  } catch {
    return false;
  }
}

/** The installed `next` the app resolves, walking up `node_modules` as Node does. */
export function nextDir(appAbs: string): string | undefined {
  for (let dir = appAbs; ; dir = dirname(dir)) {
    const candidate = join(dir, "node_modules", "next");
    if (existsSync(join(candidate, "package.json"))) return candidate;
    if (dirname(dir) === dir) return undefined;
  }
}

/** The App Router renders with the React that Next bundles, not the app's own. */
export function bundledReact(next: string): string | undefined {
  for (const file of ["react.development.js", "react.production.js"]) {
    const path = join(next, "dist", "compiled", "react", "cjs", file);
    if (!existsSync(path)) continue;
    const match = /exports\.version\s*=\s*["']([^"']+)["']/.exec(readFileSync(path, "utf8"));
    if (match?.[1]) return match[1];
  }
  return undefined;
}

export type DevCommand = { script: string; runtime: "bun" | "node"; webpack: boolean };

/** Follows the dev script through other scripts it runs to the `next dev` call. */
export function devCommand(scripts: Record<string, string> = {}, name = "dev", depth = 0): DevCommand | undefined {
  // A package.json can hold anything here: a script that isn't a string runs nothing.
  const script: unknown = scripts?.[name];
  if (typeof script !== "string" || depth > 5) return undefined;
  for (const part of script.split(/&&|\|\||;|"|'/)) {
    if (!/\bnext\s+dev\b/.test(part)) continue;
    return {
      script: name,
      runtime: /\bbunx?\s+--bun\b/.test(part) ? "bun" : "node",
      webpack: /\s--webpack(?![\w-])/.test(part),
    };
  }
  const refs = [
    ...script.matchAll(/\bnpm:([\w:.-]+)/g),
    ...script.matchAll(/\b(?:npm|pnpm|yarn|bun)\s+(?:run\s+)?([\w:.-]+)/g),
  ].flatMap((m) => (m[1] && m[1] !== name && m[1] in scripts ? m[1] : []));
  for (const ref of refs) {
    const found = devCommand(scripts, ref, depth + 1);
    if (found) return found;
  }
  return undefined;
}

const BABEL_FILES = [
  ".babelrc",
  ".babelrc.json",
  ".babelrc.js",
  ".babelrc.cjs",
  "babel.config.js",
  "babel.config.cjs",
  "babel.config.mjs",
  "babel.config.json",
];

export function babelConfig(appAbs: string): string | undefined {
  return BABEL_FILES.find((f) => existsSync(join(appAbs, f)));
}

export function usesReactCompiler(appAbs: string): boolean {
  return ["ts", "mts", "mjs", "js", "cjs"].some((ext) => {
    const path = join(appAbs, `next.config.${ext}`);
    return existsSync(path) && /reactCompiler\s*:\s*(true|\{)/.test(readFileSync(path, "utf8"));
  });
}

export function sourceFiles(dir: string, extensions = /\.(tsx?|jsx?|mjs)$/): string[] {
  const files: string[] = [];
  const walk = (current: string) => {
    if (!isDir(current)) return;
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      if (SKIP.has(entry.name)) continue;
      const full = join(current, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (extensions.test(entry.name)) files.push(full);
    }
  };
  walk(dir);
  return files;
}

/**
 * How many of `app`'s files import one of `names`. An app at the workspace root counts its own alone (`isAppFile`),
 * not another package's, which the walk from its folder also reaches.
 */
export function filesImporting(app: Pkg, names: string[]): number {
  if (names.length === 0) return 0;
  const isPackage = (dir: string) => existsSync(join(app.abs, dir, "package.json"));
  const own = (file: string) => app.dir !== "." || isAppFile(relative(app.abs, file).split(sep).join("/"), "", isPackage);
  return sourceFiles(app.abs).filter(own).filter((file) => {
    // A file that can't be read, such as a link to nothing, imports nothing.
    let text: string;
    try {
      text = readFileSync(file, "utf8");
    } catch {
      return false;
    }
    return names.some((name) => new RegExp(`["']${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(/|["'])`).test(text));
  }).length;
}
