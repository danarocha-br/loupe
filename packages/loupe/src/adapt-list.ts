// `adapt-list.json`: what the dev loader reads from the Product layer.
// `loupe generate` writes it, with a `"$generated"` header key the loader ignores. Every path is POSIX
// and relative to the repo root, so the file holds no machine-specific content.
// It sits at the Product layer's root, and the loader never transforms anything
// under that directory: an Adapter's own import of its original must not be swapped.
//
// {
//   "formatVersion": 2,
//   "designSystem": ["packages/design-system"],
//   "components": { "packages/design-system": "packages/design-system/components" },
//   "app": ["apps/app"],
//   "modules": {
//     "packages/design-system/components/ui/button.tsx": {
//       "adapter": "@repo/loupe/adapters/ds/ui/button",
//       "adapted": ["Button"]
//     }
//   }
// }
//
// A design-system root is recorded by its real path, relative to the repo: a package whose own folder is a link is
// recorded where the link leads, since the loader and the meta lookup resolve every import to a real path and find a
// module by it. Only the recorded values change, so the format stays 2. `generate` refuses a link that leads out of the repo or to its root, as it refuses a root outside.
//
// Format 2 added `components`, each design-system root's components folder: the one `generate` read, whose
// layout `meta/` and `adapters/` mirror under `ds/`. It is a map beside `designSystem`, which keeps its shape,
// so a reader that only wants the roots reads them where every format put them. Format 1 recorded no folder:
// `generate` read `<root>/components` then, and this Loupe still reads a format 1 file that way, so an install
// keeps running until its next `generate` rewrites the file.
//
// An app below the repo root owns every file inside it. An app at the repo root, which `generate` writes as `"."`,
// owns only its own package's files (`isAppFile`): none in a `node_modules`, a dot folder or a folder with a
// package.json of its own. So it is the root minus the Product layer and every other workspace package,
// a design-system package among them, each of which has its package.json. Nothing in the file lists them: every reader finds them on the disk,
// as it finds the modules, and they stay right as packages come and go. Format 2 had no `"."` app before this Loupe,
// and no released Loupe reads format 2. Only `"."` (or `"./"`) spells the root: an empty or odd path is refused,
// not read as the root. A design system is never at the root: it would hold every app. Under an app at the root it
// must be a package of its own, or the app's own components folder, which `generate` checks.
//
// The app's own components folder is the design system where the app depends on no package that is one: a root inside
// the app's, `"designSystem": ["apps/web/components/ui"]` beside `"app": ["apps/web"]`, and its own components folder.
// The app owns those files too, so a reader that tells the two apart asks of the design system first.

import { isAbsolute, sep } from "node:path";

export const ADAPT_LIST_FORMAT_VERSION = 2;

/** How the file writes an app at the repo root, which every reader takes as the repo-relative `""`. */
export const ROOT_APP = ".";

/** The components folder of every design-system root in a format 1 file, which recorded none: `<root>/components`. */
export const FORMAT_1_COMPONENTS = "components";

export type AdaptedModule = {
  /** Import specifier of the Adapter module, written into the import as is. */
  adapter: string;
  /** Exports the Adapter replaces; it re-exports the module's other names. */
  adapted: string[];
};

export type AdaptList = {
  /** The file's: `generate` writes the current one, and a format 1 file reads as below. */
  formatVersion: 1 | typeof ADAPT_LIST_FORMAT_VERSION;
  /**
   * Design-system roots. JSX of their components is anchored everywhere, and
   * imports inside these roots are never swapped.
   */
  designSystem: string[];
  /** Each design-system root → its components folder, the root itself or a folder in it. */
  components: Record<string, string>;
  /**
   * App roots: `""` the repo root, which the file writes `ROOT_APP` (`writtenAppRoot`). JSX of components imported
   * from an app's own files (`isAppFile`) is anchored.
   */
  app: string[];
  /** Source module path → its Adapter. */
  modules: Record<string, AdaptedModule>;
};

export class AdaptListError extends Error {
  override name = "AdaptListError";
}

const isStringArray = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((item) => typeof item === "string");

/** Where the design systems, their components and the apps are: what a reader needs to place a source file. */
export type AdaptListRoots = Pick<AdaptList, "designSystem" | "components" | "app">;

export function parseAdaptList(json: string, where = "adapt-list.json"): AdaptList {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch (error) {
    throw new AdaptListError(`${where} is not valid JSON: ${(error as Error).message}`);
  }
  const fail = (reason: string): never => {
    throw new AdaptListError(`${where}: ${reason}`);
  };
  if (typeof raw !== "object" || raw === null) return fail("expected an object");
  const list = raw as Record<string, unknown>;

  const formatVersion =
    list.formatVersion === 1 || list.formatVersion === ADAPT_LIST_FORMAT_VERSION
      ? list.formatVersion
      : fail(`formatVersion is ${JSON.stringify(list.formatVersion)}, this Loupe reads 1 and ${ADAPT_LIST_FORMAT_VERSION}`);
  if (!isStringArray(list.designSystem)) fail("designSystem must be an array of paths");
  const designSystem = (list.designSystem as string[]).map(trimSlashes);
  if (designSystem.some((root) => root === "" || root === ROOT_APP)) fail("designSystem must not name the repo root");
  const components = formatVersion === 1
    ? Object.fromEntries(designSystem.map((root) => [root, `${root}/${FORMAT_1_COMPONENTS}`]))
    : parseComponents(list.components, designSystem, fail);
  if (!isStringArray(list.app)) fail("app must be an array of paths");
  if (typeof list.modules !== "object" || list.modules === null || Array.isArray(list.modules)) {
    fail("modules must be an object");
  }

  const modules: Record<string, AdaptedModule> = {};
  for (const [source, entry] of Object.entries(list.modules as Record<string, unknown>)) {
    const value = entry as Partial<AdaptedModule> | null;
    if (typeof value?.adapter !== "string" || value.adapter === "") {
      fail(`modules["${source}"].adapter must be a non-empty string`);
    }
    if (!isStringArray(value?.adapted) || value.adapted.length === 0) {
      fail(`modules["${source}"].adapted must list at least one export`);
    }
    modules[trimSlashes(source)] = {
      adapter: value?.adapter as string,
      adapted: [...(value?.adapted as string[])],
    };
  }

  const app = (list.app as string[]).map((written) => {
    const root = readAppRoot(written);
    return root ?? fail(`app ${JSON.stringify(written)} must be a plain path inside the repo, or "${ROOT_APP}" for its root`);
  });

  return { formatVersion, designSystem, components, app, modules };
}

/** An app root as the file writes it: `ROOT_APP` for the repo root, `""`. */
export function writtenAppRoot(root: string): string {
  return root === "" ? ROOT_APP : root;
}

/**
 * An app root as written, as every reader takes it: repo-relative, the root `""`. Only `ROOT_APP` and `./` spell the
 * root; anything else must be a plain path, and is undefined when it isn't (`""`, `/`, `./.`, `a/../b`).
 */
export function readAppRoot(written: string): string | undefined {
  if (written === ROOT_APP || written === `${ROOT_APP}/`) return "";
  const root = trimSlashes(written);
  return isPlain(root) ? root : undefined;
}

/**
 * Whether repo-relative file `path` is app `root`'s own. An app below the repo root owns every file inside it, as it
 * always has. An app at the repo root, `""`, owns only its own package's: none in a `node_modules`, a dot folder or a
 * folder with a package.json of its own, which `isPackage` says of a repo-relative folder. So it holds
 * no other workspace package, a design system's or the Product layer's among them, and `generate` reads it the
 * same way (`sourceFiles`' `ownPackageOnly`). A single app's Product layer is a folder with no package.json, so
 * whoever asks leaves that one out first. A design system that is the app's own folder, it does hold.
 */
export function isAppFile(path: string, root: string, isPackage: (dir: string) => boolean): boolean {
  if (root !== "") return isInside(path, root);
  let dir = "";
  for (const folder of path.split("/").slice(0, -1)) {
    if (folder === "node_modules" || folder.startsWith(".")) return false;
    dir = dir === "" ? folder : `${dir}/${folder}`;
    if (isPackage(dir)) return false;
  }
  return true;
}

/** The components folder of design-system `root`, which `parseAdaptList` names for every root it returns. */
export function componentsOfRoot(roots: AdaptListRoots, root: string): string {
  const folder = roots.components[root];
  if (folder === undefined) throw new AdaptListError(`adapt-list.json names no components folder for "${root}"`);
  return folder;
}

/** Whether repo-relative `path`, a folder or a file, is `root` or inside it. Everything is inside the repo root, `""`. */
export function isInside(path: string, root: string): boolean {
  return root === "" || path === root || path.startsWith(`${root}/`);
}

/**
 * Whether `relative`, the path `path.relative` gives from a folder, leads out of it: `..`, what is under `..`, or
 * another root. A folder named `..x` is inside. Whether the folder itself (`""`) counts is each caller's to say.
 */
export function leadsOut(relative: string): boolean {
  return relative === ".." || relative.startsWith("../") || relative.startsWith(`..${sep}`) || isAbsolute(relative);
}

/** Format 2's `components`: one folder for each root, and for nothing else, inside its root. */
function parseComponents(raw: unknown, roots: readonly string[], fail: (reason: string) => never): Record<string, string> {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return fail("components must be an object");
  const entries = Object.entries(raw as Record<string, unknown>).map(([root, folder]) => {
    if (typeof folder !== "string") return fail(`components["${root}"] must be a path`);
    return [trimSlashes(root), trimSlashes(folder)] as const;
  });
  const components = Object.fromEntries(entries);
  for (const [root] of entries) {
    if (!roots.includes(root)) fail(`components["${root}"] names no designSystem root`);
  }
  for (const root of roots) {
    const folder = components[root];
    if (folder === undefined) fail(`components must name the components folder of "${root}"`);
    // Compared as written, so written plainly: `ds/../x` is inside `ds` by its letters alone.
    else if (!isPlain(folder)) fail(`components["${root}"] must be a plain path, with no empty, "." or ".." parts`);
    else if (!isInside(folder, root)) fail(`components["${root}"] must be inside it`);
  }
  return components;
}

/** A repo-relative path in the form `generate` writes: no leading `/`, and no empty, `.` or `..` part. */
export function isPlain(path: string): boolean {
  return path.split("/").every((part) => part !== "" && part !== "." && part !== "..");
}

function trimSlashes(path: string): string {
  return path.replace(/^\.\//, "").replace(/\/+$/, "");
}
