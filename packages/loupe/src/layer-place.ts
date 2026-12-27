// Where an install's Product layer is (ADR 0017): the workspace package `packages/loupe`, or, in a single app, the folder
// `loupe/`, and all that follows from it: what the app imports, and where the ledger is.
//
// What is installed decides: a command looks for the ledger at both places, and the one found is where Loupe is, so an
// install outlives the shape of the repo it was made in. The repo's shape decides only where there is none, as for a
// fresh `init`; the check's yes alone, kept in a ledger before any `init`, is none. Two are refused. Nothing records the
// place: the ledger's own path says it.

import { existsSync, lstatSync, readdirSync, readFileSync, type Stats } from "node:fs";
import path from "node:path";
import { findRepoRoot, readWorkspace, type Workspace } from "./compat/repo.js";
import { APP_FOLDER, APP_FOLDER_LEDGER_PATH, LEDGER_PATH, NPM_PACKAGE, PRODUCT_LAYER } from "./names.js";

export type LayerPlace = (PackagePlace | FolderPlace) & {
  /** Repo-relative, POSIX. A single app is at the repo's root, so its folder is too. */
  path: string;
  /** The ledger, in it. */
  ledger: string;
  /** The path as a sentence names it: a folder in the app ends in `/`. */
  shown: string;
  /** The heading `init` and `remove` print over what they do to it. */
  title: string;
  /** What the Adapters' specifiers in adapt-list.json begin with. */
  specifier: string;
  /** What the app's Next config imports `withLoupe` from. */
  nextEntry: string;
  /** What the app's root layout imports the mount from. */
  mountModule: string;
};

type PackagePlace = { kind: "package"; name: string };
/** No package, so it has no name. */
type FolderPlace = { kind: "folder"; name?: undefined };

/** A package of the workspace, which the app depends on. */
export const IN_PACKAGE: LayerPlace = {
  kind: "package",
  path: PRODUCT_LAYER.path,
  ledger: LEDGER_PATH,
  name: PRODUCT_LAYER.name,
  shown: PRODUCT_LAYER.path,
  title: `Product layer ${PRODUCT_LAYER.path} (${PRODUCT_LAYER.name})`,
  specifier: PRODUCT_LAYER.name,
  nextEntry: `${PRODUCT_LAYER.name}/next`,
  mountModule: `${PRODUCT_LAYER.name}/mount`,
};

/** A folder in the app, beside its Next config. `.cjs` is the one spelling every flavour of config can load. */
export const IN_APP: LayerPlace = {
  kind: "folder",
  path: APP_FOLDER.path,
  ledger: APP_FOLDER_LEDGER_PATH,
  shown: `${APP_FOLDER.path}/`,
  title: `Product layer ${APP_FOLDER.path}/ (a folder in the app)`,
  specifier: APP_FOLDER.alias,
  nextEntry: `./${APP_FOLDER.path}/next.cjs`,
  mountModule: `${NPM_PACKAGE}/mount`,
};

/** A ledger a command can't go on with; `reason` is the Result's word for why (ADR 0014). */
export class LedgerError extends Error {
  constructor(
    message: string,
    readonly reason: "unusable-ledger" | "other-version" | "outside-repo" = "unusable-ledger",
  ) {
    super(message);
  }
}

/** Where a fresh `init` puts the Product layer: by the repo's shape alone. */
export function placeFor(workspace: Workspace): LayerPlace {
  return workspace.kind === "none" ? IN_APP : IN_PACKAGE;
}

/** Where Loupe is in the repo at `root`, else where a fresh `init` would put it. Throws a `LedgerError` for two ledgers. */
export function placeAt(root: string): LayerPlace {
  const inPackage = isInstalled(root, IN_PACKAGE);
  const inApp = isInstalled(root, IN_APP);
  if (inPackage && inApp) {
    throw new LedgerError(
      `Loupe is recorded in two places, ${IN_PACKAGE.shown} and ${IN_APP.shown}. Remove one of them before running this again.`,
    );
  }
  if (inPackage) return IN_PACKAGE;
  return inApp ? IN_APP : placeFor(readWorkspace(root));
}

/**
 * Whether there is a ledger at `place`. Loupe makes a folder in the app, never a link, so what a link there leads to is
 * not Loupe's to read or write.
 */
export function hasLedger(root: string, place: LayerPlace): boolean {
  if (place.kind === "folder" && lstat(path.join(root, place.path))?.isDirectory() !== true) return false;
  return existsSync(path.join(root, place.ledger));
}

/** Whether the ledger at `place` is an install's: any but one that holds the check's yes and nothing of `init`'s. */
function isInstalled(root: string, place: LayerPlace): boolean {
  if (!hasLedger(root, place)) return false;
  try {
    const ledger: unknown = JSON.parse(readFileSync(path.join(root, place.ledger), "utf8"));
    if (typeof ledger !== "object" || ledger === null || !("untestedAccepted" in ledger)) return true;
    return ["loupe", "productLayer", "touchPoints", "files"].some((field) => field in ledger);
  } catch {
    // Unreadable, so nobody can say it isn't one: `readLedger` refuses it.
    return true;
  }
}

/** `placeAt`, for what only words or a printed command hang on: two ledgers, which every command refuses, leave it to the repo's shape. */
export function likelyPlace(root: string): LayerPlace {
  try {
    return placeAt(root);
  } catch (error) {
    if (!(error instanceof LedgerError)) throw error;
    return placeFor(readWorkspace(root));
  }
}

/** Whether `layer`, absolute, is the folder of the single app at `root`: its import specifier is then known with no package.json to say it. */
export function isAppFolder(root: string, layer: string): boolean {
  return path.relative(root, layer) === IN_APP.path && likelyPlace(root) === IN_APP;
}

/** What every file `init` writes into a folder says of itself. */
export const FOLDER_NOTE = "Written by loupe init. Edit nothing here: loupe init and loupe generate own this folder.";

/**
 * Whether something Loupe didn't write is where a single app's folder goes. An empty folder is nobody's, and one with
 * Loupe's `next.cjs` is an install whose ledger is gone, which `init` records again.
 */
export function folderTaken(root: string): boolean {
  const folder = path.join(root, IN_APP.path);
  const there = lstat(folder);
  if (there === undefined) return false;
  if (!there.isDirectory()) return true;
  if (hasLedger(root, IN_APP) || readdirSync(folder).length === 0) return false;
  const next = path.join(root, IN_APP.nextEntry);
  return !(lstat(next)?.isFile() === true && readFileSync(next, "utf8").includes(FOLDER_NOTE));
}

/**
 * The repo root and the Product layer a command reads, from its `--root` and `--out`,
 * each read from the folder it runs in. `generate` and `locate` both take them.
 */
export function layerFromFlags(cwd: string, flags: { root?: string; out?: string }): { root: string; layer: string } {
  const root = path.resolve(cwd, flags.root ?? findRepoRoot(cwd));
  return { root, layer: path.resolve(cwd, flags.out ?? path.join(root, placeAt(root).path)) };
}

function lstat(file: string): Stats | undefined {
  return lstatSync(file, { throwIfNoEntry: false });
}
