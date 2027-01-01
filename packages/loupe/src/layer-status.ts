// What the Toolbar warns about in the Product layer, read from disk on
// the dev server: components whose source changed since `loupe generate` hashed
// it, components it would add if it ran now ("not generated yet"), a
// `formatVersion` this Loupe doesn't write, and an `adapt-list.json` that went
// missing while the dev server ran.
// Read-only: regeneration stays explicit, so nothing here writes. It also turns
// the absolute paths `withLoupe` knows into the repo-relative ones the printed
// `loupe` commands take (`command-line.ts`): `generate` here, `locate` in the
// Proposal (ADR 0002).

import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { parse } from "@babel/parser";
import { ADAPT_LIST_FORMAT_VERSION, type AdaptListRoots, componentsOfRoot, parseAdaptList } from "./adapt-list.js";
import { parseJsonText } from "./bom.js";
import { type CommandPaths, installedBinCommand, loupeCommand, type PrintedCommand } from "./command-line.js";
import { packageManagerAt } from "./compat/repo.js";
import type { FormatNotice } from "./format-notice.js";
import { isAppFolder } from "./layer-place.js";
import { NPM_PACKAGE } from "./names.js";
import { ROOT_FLAGS, SPECIFIER_FLAG } from "./generate/first-run.js";
import { formatVersionField, GENERATE_FORMAT_VERSION, readHeader } from "./generate/header.js";
import { compare, hashFile, sourceFiles, statStamp } from "./meta/sources.js";

export type StaleModule = {
  /** Repo-relative path of the module `generate` read. */
  source: string;
  /** Its exported components. The Toolbar flags them by name, so a same-named component elsewhere is flagged too. */
  components: string[];
  /** Repo-relative files whose hash no longer matches, or that are gone. */
  changed: string[];
};

export type LayerStatus = {
  /**
   * The command that rewrites the Product layer, and where to run it. While `missing`,
   * the one that writes it again: `generate` reads its roots (and, for a layer with no
   * package name, its specifier) from the file that is gone, so that run names them.
   */
  command: PrintedCommand;
  /**
   * True when `adapt-list.json` is gone, as after a branch switch. `withLoupe` can't
   * start without it, so a file missing here was there when the dev server began.
   * Nothing else in the status can be read then: `format` is null, `stale` empty and `notGenerated` null.
   */
  missing: boolean;
  /** Null when the Product layer's format is the one this Loupe reads. */
  format: FormatNotice | null;
  /** Empty while `format` is set or the Product layer is missing: an older or newer `meta/` can't be trusted. */
  stale: StaleModule[];
  /**
   * Component-cased names exported by a file `generate` reads that `meta/` doesn't
   * list, sorted: what the next run would add. Null while `format` is set, the Product layer is missing or the roots can't be read.
   */
  notGenerated: string[] | null;
};

export type LayerPaths = {
  /** Absolute repo root; every path in `meta/` is relative to it. */
  root: string;
  /** Absolute path of the Product layer's adapt-list.json. */
  adaptList: string;
  /** Absolute app directory, where `@danarocha/loupe` is installed. */
  app: string;
};

const toPosix = (file: string) => file.split(path.sep).join("/");

/** The app and the Product layer, relative to the repo root: what `loupeCommand` needs. */
export function commandPaths({ root, adaptList, app }: LayerPaths): CommandPaths {
  return { app: toPosix(path.relative(root, app)), layer: toPosix(path.relative(root, path.dirname(adaptList))) };
}

/**
 * `loupe generate` as the repo's package manager runs it, such as `pnpm -C apps/app exec loupe generate`, with
 * `--out` only when the layer isn't where `generate` looks by itself. No `--root`: run from the app, `generate` finds
 * the workspace root that `init` wrote the layer against and `loupe doctor` passes here. A path that shells read
 * apart is left out and said in words (`command-line.ts`), since the doctor's come from a ledger anyone can edit.
 *
 * Where the repo has no Package manager, `node` runs the installed bin's file, from the app's folder. The check
 * refuses such a repo (ADR 0015), but one installed before it came to that still has a dev server to serve.
 */
export function generateCommand(paths: LayerPaths): PrintedCommand {
  const packageManager = packageManagerAt(paths.root);
  if (packageManager !== null) return loupeCommand("generate", commandPaths(paths), packageManager);
  return installedBinCommand("generate", commandPaths(paths), toPosix(path.relative(paths.app, nearestBinFile(paths))));
}

/**
 * The file `loupe`'s bin runs, in the copy nearest the app up to the root: the app's own, or a hoisted one. The app's
 * when there is none. Not `node_modules/.bin/loupe`, which is a shell script that `node` can't run.
 */
function nearestBinFile({ app, root }: LayerPaths): string {
  const inside = (dir: string) => path.join(dir, "node_modules", NPM_PACKAGE, "dist", "bin.js");
  for (let dir = app; ; dir = path.dirname(dir)) {
    if (existsSync(inside(dir))) return inside(dir);
    if (dir === root || path.dirname(dir) === dir) return inside(app);
  }
}


/**
 * The command that writes `adapt-list.json` again, which names what `generate` can no
 * longer read from it: the roots, and the layer's import specifier unless its
 * package.json holds one or it is a single app's folder (another in-app layer, like the fixture's, has neither).
 * The Toolbar's card, `withLoupe` and `loupe doctor` all name this one.
 */
export function writeAgainCommand(paths: LayerPaths): PrintedCommand {
  const layer = path.dirname(paths.adaptList);
  const named = hasPackageName(layer) || isAppFolder(paths.root, layer);
  const { text, from } = generateCommand(paths);
  return { text: `${text} ${ROOT_FLAGS}${named ? "" : ` ${SPECIFIER_FLAG}`}`, from };
}

/** The rule `generate` follows: the specifier is the layer's package.json `name`, where it has one, unless the run is told one. */
function hasPackageName(layer: string): boolean {
  try {
    const name = (parseJsonText(readFileSync(path.join(layer, "package.json"), "utf8")) as { name?: unknown }).name;
    return typeof name === "string" && name !== "";
  } catch {
    return false;
  }
}

/**
 * Only a file that isn't there is a status of its own; any other failure to read it
 * (a permission, a directory in its place) throws, and the caller decides what to say.
 */
export function readLayerStatus(paths: LayerPaths): LayerStatus {
  const command = generateCommand(paths);
  let text: string;
  try {
    text = readFileSync(paths.adaptList, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return { command: writeAgainCommand(paths), missing: true, format: null, stale: [], notGenerated: null };
    }
    throw error;
  }
  const format = formatOf(text);
  if (format !== null) return { command, missing: false, format, stale: [], notGenerated: null };
  const stale: StaleModule[] = [];
  const bySource = new Map<string, Meta>();
  for (const file of metaFiles(path.join(path.dirname(paths.adaptList), "meta"))) {
    const meta = readMeta(file);
    if (meta === null) continue;
    bySource.set(meta.source, meta);
    const changed = Object.entries(meta.files)
      .filter(([relative, hash]) => hashOf(path.join(paths.root, relative)) !== hash)
      .map(([relative]) => relative);
    if (changed.length > 0) stale.push({ source: meta.source, components: meta.components, changed });
  }
  stale.sort((a, b) => compare(a.source, b.source));
  return { command, missing: false, format: null, stale, notGenerated: notGenerated(paths, text, bySource) };
}

/**
 * The header carries `generate`'s format and the `formatVersion` field the loader's;
 * each is compared with its own runtime version. A hand-edited or headerless file
 * is drift, which `loupe doctor` reports.
 */
export function formatOf(text: string): FormatNotice | null {
  const header = readHeader(text);
  if (header.kind === "intact" && header.formatVersion !== GENERATE_FORMAT_VERSION) {
    const runtime = GENERATE_FORMAT_VERSION;
    return { layer: header.formatVersion, runtime, newer: header.formatVersion > runtime };
  }
  const field = formatVersionField(text);
  if (typeof field !== "number" || field === ADAPT_LIST_FORMAT_VERSION) return null;
  return { layer: field, runtime: ADAPT_LIST_FORMAT_VERSION, newer: field > ADAPT_LIST_FORMAT_VERSION };
}

/** Names `generate` would add: exports of an in-scope file with no `meta/`, or new in one whose source changed. */
function notGenerated(paths: LayerPaths, adaptListText: string, bySource: ReadonlyMap<string, Meta>): string[] | null {
  let roots: AdaptListRoots;
  try {
    roots = parseAdaptList(adaptListText, paths.adaptList);
  } catch {
    return null;
  }
  const layer = path.dirname(paths.adaptList);
  // The components folder `generate` read for each root, and each app's own files: what it reads on its next run too.
  const files = [
    ...sourceFiles(roots.designSystem.map((root) => path.join(paths.root, componentsOfRoot(roots, root))), [layer]),
    ...roots.app.flatMap((root) => sourceFiles([path.join(paths.root, root)], [layer], { ownPackageOnly: root === "" })),
  ];
  const found = new Set<string>();
  for (const file of files) {
    const relative = toPosix(path.relative(paths.root, file));
    const meta = bySource.get(relative);
    // Unchanged since `generate` read it: nothing new can be exported.
    if (meta && meta.files[relative] === hashOf(file)) continue;
    const known = new Set(meta?.exports ?? []);
    for (const name of exportedNames(file)) if (COMPONENT_CASE.test(name) && !known.has(name)) found.add(name);
  }
  return [...found].sort(compare);
}

/** PascalCase: `buttonVariants`, `useSidebar` or `MAX_ORGS` never names an Instance. */
const COMPONENT_CASE = /^[A-Z][A-Za-z0-9]*[a-z][A-Za-z0-9]*$/;

// Keyed by path and stat, like the caches below.
const exportCache = new Map<string, { stamp: string; names: string[] }>();

/**
 * A module's named value exports, read with the loader's parser: `export function X`,
 * `export const X`, `export class X` and `export { X }`. Types, re-exports from
 * another module and the default export are left out; an Instance of a default
 * export is named by its import, never "default". A file that doesn't parse has none.
 */
export function exportedNames(file: string): string[] {
  const stamp = statStamp(file);
  if (stamp === null) return [];
  const cached = exportCache.get(file);
  if (cached?.stamp === stamp) return cached.names;
  const names: string[] = [];
  try {
    const program = parse(readFileSync(file, "utf8"), {
      sourceType: "module",
      plugins: ["typescript", "jsx"],
      errorRecovery: true,
    }).program;
    for (const node of program.body) {
      if (node.type !== "ExportNamedDeclaration" || node.exportKind === "type" || node.source) continue;
      const declaration = node.declaration;
      if (declaration?.type === "FunctionDeclaration" || declaration?.type === "ClassDeclaration") {
        if (declaration.id) names.push(declaration.id.name);
      } else if (declaration?.type === "VariableDeclaration") {
        for (const declarator of declaration.declarations) {
          if (declarator.id.type === "Identifier") names.push(declarator.id.name);
        }
      }
      for (const specifier of node.specifiers) {
        if (specifier.type !== "ExportSpecifier" || specifier.exportKind === "type") continue;
        const exported = specifier.exported;
        names.push(exported.type === "Identifier" ? exported.name : exported.value);
      }
    }
  } catch {
    names.length = 0;
  }
  exportCache.set(file, { stamp, names });
  return names;
}

function metaFiles(dir: string): string[] {
  const found: string[] = [];
  const walk = (current: string) => {
    let entries: import("node:fs").Dirent[];
    try {
      entries = readdirSync(current, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith(".json")) found.push(full);
    }
  };
  walk(dir);
  return found;
}

type Meta = { source: string; files: Record<string, string>; components: string[]; exports: string[] };

// Keyed by path and stat, so a check after the first reads and hashes only what changed.
// Never evicted: they live as long as one dev server.
const metaCache = new Map<string, { stamp: string; meta: Meta | null }>();
const hashCache = new Map<string, { stamp: string; hash: string }>();


function readMeta(file: string): Meta | null {
  const stamp = statStamp(file);
  if (stamp === null) return null;
  const cached = metaCache.get(file);
  if (cached?.stamp === stamp) return cached.meta;
  let meta: Meta | null = null;
  try {
    const raw = JSON.parse(readFileSync(file, "utf8")) as {
      source?: unknown;
      files?: Record<string, unknown>;
      exports?: Record<string, { kind?: unknown }>;
    };
    if (typeof raw.source === "string" && raw.files && typeof raw.files === "object") {
      meta = {
        source: raw.source,
        files: Object.fromEntries(Object.entries(raw.files).filter((e): e is [string, string] => typeof e[1] === "string")),
        components: Object.entries(raw.exports ?? {})
          .filter(([, entry]) => entry?.kind === "component")
          .map(([name]) => name)
          .sort(),
        exports: Object.keys(raw.exports ?? {}),
      };
    }
  } catch {
    meta = null;
  }
  metaCache.set(file, { stamp, meta });
  return meta;
}

/** What `generate` stored for the file, or null for a file that is gone. */
function hashOf(file: string): string | null {
  const stamp = statStamp(file);
  if (stamp === null) return null;
  const cached = hashCache.get(file);
  if (cached?.stamp === stamp) return cached.hash;
  const hash = hashFile(file);
  hashCache.set(file, { stamp, hash });
  return hash;
}
