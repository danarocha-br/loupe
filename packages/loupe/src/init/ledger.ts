// `loupe.ledger.json` (ADR 0001), in the Product layer wherever that is (`layer-place.ts`): the only record of an
// install, and the only module that reads, writes or judges it. It records what
// `init` wrote, so a rerun, `remove` and `doctor` can tell Loupe's edits from
// anybody else's, and the compatibility check's yes to untested items.
//
// Sorted keys and arrays, no timestamps but the check's, and it never records
// itself. The installer plugin reads the JSON directly (`productLayer.app`,
// `loupe.version`), so its shape is a contract: change it only with
// `formatVersion`.

import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { linksOut, type SetupFiles } from "../compat/setup.js";
import { readHeader } from "../generate/header.js";
import { linkLeadingOut } from "../links.js";
import { compare } from "../meta/sources.js";
import { hasLedger, LedgerError, type LayerPlace } from "../layer-place.js";
import { sortedKeys } from "../sorted-keys.js";
import { fileHash, sha256 } from "./syntax.js";
import type { Found, TouchPoint, TouchPointId } from "./touch-points.js";

export { LedgerError };
export const LEDGER_FORMAT_VERSION = 1;

export type TouchPointEntry = {
  id: TouchPointId;
  file: string;
  mode: "auto" | "manual";
  /** Of the AST-normalised insertion; null for a `manual` item not adopted yet. */
  sha256: string | null;
};

/** A file `init` wrote into the Product layer, relative to it. `generate`'s files carry their own hash. */
export type FileEntry = { path: string; sha256: string };

/** A yes to an item the compatibility check grades "not tested yet". */
export type Acceptance = { app: string; item: string; seen: string };
export type Accepted = Acceptance & { acceptedAt: string };

export type Ledger = {
  formatVersion?: number;
  loupe?: { package: string; version: string };
  /** `name`: the package's; a single app's folder has none. */
  productLayer?: { app: string; name?: string; path: string };
  touchPoints?: TouchPointEntry[];
  files?: FileEntry[];
  untestedAccepted?: Accepted[];
  [field: string]: unknown;
};

// ── Reading and writing ──────────────────────────────────────────────────────

export function readLedger(root: string, place: LayerPlace): Ledger {
  const file = path.join(root, place.ledger);
  if (!hasLedger(root, place)) return {};
  let ledger: unknown;
  try {
    ledger = JSON.parse(readFileSync(file, "utf8"));
  } catch {
    throw new LedgerError(`${place.ledger} isn't valid JSON. Fix or delete it, then rerun.`);
  }
  const accepted = (ledger as Ledger | null)?.untestedAccepted;
  if (typeof ledger !== "object" || ledger === null || Array.isArray(ledger) || (accepted !== undefined && !Array.isArray(accepted))) {
    throw new LedgerError(`${place.ledger} isn't a Loupe ledger. Fix or delete it, then rerun.`);
  }
  return ledger as Ledger;
}

/** The refusal for a ledger written by a newer Loupe, or undefined when this one can read it. */
export function formatTooNew(ledger: Ledger, version: string, place: LayerPlace): string | undefined {
  if ((ledger.formatVersion ?? LEDGER_FORMAT_VERSION) <= LEDGER_FORMAT_VERSION) return undefined;
  return `${place.ledger} has formatVersion ${ledger.formatVersion}; this Loupe (${version}) reads ${LEDGER_FORMAT_VERSION}. Upgrade Loupe.`;
}

/** The words for a ledger no `loupe init` could have written. */
export function notInits(place: LayerPlace): string {
  return `${place.ledger} isn't one loupe init wrote. Fix or restore it with git, then rerun.`;
}

/**
 * How `app` leaves the repo: by how it's written, through a link, or not at all. `init`, `remove` and `doctor` read,
 * and `init` and `remove` edit, under the app's folder. `init` writes it as the Setup does, a folder from the root or
 * ".", so a non-string, an absolute path or a `..` isn't inside, and a link out holds files git can't restore.
 */
function appLeaves(root: string, app: unknown): "path" | "link" | undefined {
  if (typeof app !== "string" || path.isAbsolute(app) || app.split("/").includes("..")) return "path";
  return linksOut(root, path.join(root, app)) ? "link" : undefined;
}

const ONLY_INSIDE = "Loupe only edits files inside it.";

/** The refusal to write `file`, repo-relative, in the Product layer when a link on the way leads out of the repo. */
export function layerRefusal(root: string, file: string): string | undefined {
  const link = linkLeadingOut(root, file);
  return link && `${link} is a link that leads out of the repo, or to nothing. ${ONLY_INSIDE} Delete the link, or put what it names in the repo, then rerun.`;
}

/**
 * The refusal for a ledger that isn't in the repo, or that records a path Loupe can't use: an app that leaves the repo,
 * or a touch point that names no file. Undefined when none is so.
 */
export function pathRefusal(root: string, ledger: Ledger, place: LayerPlace): LedgerError | undefined {
  const outside = layerRefusal(root, place.ledger);
  if (outside) return new LedgerError(outside, "outside-repo");
  const touchPoints: unknown = ledger.touchPoints;
  if (Array.isArray(touchPoints) && touchPoints.some((t: Partial<TouchPointEntry> | null) => typeof t?.file !== "string")) {
    return new LedgerError(notInits(place));
  }
  const app: unknown = ledger.productLayer?.app;
  if (app === undefined) return undefined;
  const leaves = appLeaves(root, app);
  if (leaves === "path") return new LedgerError(notInits(place));
  if (!leaves) return undefined;
  const text = `${place.ledger} records the app at ${app}, which leads out of the repo through a link. ${ONLY_INSIDE} Put the app's folder back in the repo, then rerun.`;
  return new LedgerError(text, "outside-repo");
}

/** The refusal to edit an app's or the root's file that a link leads out of the repo, or undefined for one that stays inside it. */
export function editRefusal(root: string, file: string): string | undefined {
  if (!linksOut(root, path.join(root, file))) return undefined;
  return `${file} leads out of the repo through a link. ${ONLY_INSIDE} Put the file in the repo, then rerun.`;
}

/** The most a file that a link leads out of the repo may hold for `init` to read it: a layout or a config is a few lines. */
const MAX_LINKED_BYTES = 1024 * 1024;

/** Whether `init` may read `file`, which a link leads out of the repo: a plain file, of the size such a file has. */
export function readableOutside(root: string, file: string): boolean {
  const stat = statSync(path.join(root, file), { throwIfNoEntry: false });
  return stat !== undefined && stat.isFile() && stat.size <= MAX_LINKED_BYTES;
}

/**
 * The refusal to install into an app that leaves the repo, or undefined for one inside it: recording it would have
 * `pathRefusal` refuse the next run.
 */
export function installRefusal(root: string, app: string): string | undefined {
  const leaves = appLeaves(root, app);
  const how = leaves === "link" ? " through a link" : "";
  return leaves && `${app} leads out of the repo${how}. ${ONLY_INSIDE} Put the app's folder in the repo, then rerun.`;
}

export function serialiseLedger(ledger: Ledger): string {
  const sorted: Ledger = {
    ...ledger,
    ...(ledger.touchPoints && { touchPoints: [...ledger.touchPoints].sort((a, b) => compare(a.id, b.id)) }),
    ...(ledger.files && { files: [...ledger.files].sort((a, b) => compare(a.path, b.path)) }),
  };
  return `${JSON.stringify(sorted, sortedKeys, 2)}\n`;
}

/** Writes only when the bytes would change, so a rerun leaves the file and its mtime alone. */
export function saveLedger(root: string, place: LayerPlace, ledger: Ledger): boolean {
  const file = path.join(root, place.ledger);
  const text = serialiseLedger(ledger);
  if (existsSync(file) && readFileSync(file, "utf8") === text) return false;
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, text);
  return true;
}

export function isAccepted(ledger: Ledger, { app, item, seen }: Acceptance): boolean {
  return (ledger.untestedAccepted ?? []).some((a) => a.app === app && a.item === item && a.seen === seen);
}

/**
 * Records the check's yes, replacing any older yes for the same app and item. The check owns only
 * `untestedAccepted`; every other field is kept as it is.
 */
export function recordAccepted(root: string, place: LayerPlace, entries: Acceptance[], now: Date): void {
  const ledger = readLedger(root, place);
  // NUL can't appear in a path or an item key, so the pair can't collide.
  const replaced = new Set(entries.map((e) => `${e.app}\0${e.item}`));
  const kept = (ledger.untestedAccepted ?? []).filter((a) => !replaced.has(`${a.app}\0${a.item}`));
  saveLedger(root, place, {
    formatVersion: LEDGER_FORMAT_VERSION,
    ...ledger,
    untestedAccepted: [...kept, ...entries.map((e) => ({ ...e, acceptedAt: now.toISOString() }))],
  });
}

// ── Verdicts ─────────────────────────────────────────────────────────────────
// What Loupe concludes about an item it may have written, against the record
// only (GLOSSARY.md). Whether the item is what *this* version would write is
// `init`'s question, not the ledger's.

/** A Loupe edit found in a touch point's file, and the hash the ledger records for it. */
export type Claim = { found: Found; hash: string };

/**
 * - `intact`: recorded, and Loupe's edit is there unchanged. `claim.hash` is the hash to record: it differs from the
 *   entry's when an earlier Loupe recorded the edit in another form (`Found`'s `aliases`). With `claim.found.outdated`,
 *   the edit is an older Loupe's, which `init` brings up to date.
 * - `drift`: recorded, and the edit was changed by hand since.
 * - `missing`: recorded, and the edit (or the file) is gone.
 * - `pending`: recorded without a hash (a manual step not adopted yet); `claim` is the edit if one is there.
 * - `unclaimed`: not recorded, but a Loupe edit is there; `claim.found.exact` when it is exactly what `init` writes.
 * - `not-loupes`: not recorded, and no Loupe edit is there.
 * - `unrecognised`: recorded, but the caller has no touch point that answers for that file any more, and the
 *   file is still there. Only the caller knows the touch point moved: `remove` passes none when the file differs.
 *
 * `text` is the file's content, undefined when it doesn't exist.
 */
export type TouchPointVerdict =
  | { kind: "intact"; text: string; claim: Claim }
  | { kind: "drift"; text: string }
  | { kind: "missing"; text: string | undefined }
  | { kind: "pending"; text: string | undefined; claim: Claim | undefined }
  | { kind: "unclaimed"; text: string; claim: Claim }
  | { kind: "not-loupes"; text: string | undefined }
  | { kind: "unrecognised" };

/**
 * The root layout the ledger recorded where the Setup names another. Loupe 0.0.4 and earlier looked for the layout in
 * `app` and in `src/app` alike, so it could edit one under `src/app` while an `app` folder with none sat beside it.
 * Next.js reads that `app` and ignores `src/app` then. Without an `app` folder the Setup names the `src/app` layout
 * itself, so a recorded layout that differs from the Setup's is always one that Next.js ignores.
 */
function recordedLayout(root: string, files: SetupFiles, ledger: Ledger): string | undefined {
  const { app } = files;
  const recorded = ledger.touchPoints?.find((t) => t.id === "root-layout")?.file;
  if (!app || recorded === undefined) return undefined;
  const file = path.posix.normalize(recorded);
  const layouts = ["app", "src/app"].map((folder) => path.posix.join(app.dir, folder, "layout.tsx"));
  return layouts.includes(file) && file !== app.rootLayout && existsSync(path.join(root, file)) ? file : undefined;
}

/**
 * `files`, with the root layout the ledger recorded where the Setup names another: the mount `remove` takes out and
 * `doctor` judges is in that file, which `init` no longer edits (`ignoredLayout`).
 */
export function asRecorded<F extends SetupFiles>(root: string, files: F, ledger: Ledger): F {
  const file = recordedLayout(root, files, ledger);
  return file === undefined || !files.app ? files : { ...files, app: { ...files.app, rootLayout: file } };
}

/** A recorded root layout Next.js doesn't read, and the one it reads instead. */
export type IgnoredLayout = { recorded: string; reads: string };

/** The layout an older `init` mounted in that Next.js ignores, where the app's `app` folder is read instead. */
export function ignoredLayout(root: string, files: SetupFiles, ledger: Ledger): IgnoredLayout | undefined {
  const recorded = recordedLayout(root, files, ledger);
  return recorded === undefined || !files.app ? undefined : { recorded, reads: path.posix.join(files.app.dir, "app/layout.tsx") };
}

/**
 * Judges one touch point against its ledger entry. Pass `tp` undefined when no touch point answers for `entry`.
 * `ledger` gives the recorded Loupe version, which an old-format hash is rebuilt with.
 */
export function judgeTouchPoint(
  root: string,
  ledger: Ledger,
  entry: TouchPointEntry | undefined,
  tp: TouchPoint | undefined,
): TouchPointVerdict {
  if (!tp) {
    const there = entry !== undefined && existsSync(path.join(root, entry.file));
    return there ? { kind: "unrecognised" } : { kind: "missing", text: undefined };
  }
  const text = readText(root, tp.file);
  const found = text === undefined ? undefined : tp.find(text);
  const claim = found ? { found, hash: sha256(found.canonical) } : undefined;
  if (entry?.sha256) {
    if (text === undefined || !claim) return { kind: "missing", text };
    return claim.hash === entry.sha256 || recordedAnotherWay(claim, entry.sha256, ledger)
      ? { kind: "intact", text, claim }
      : { kind: "drift", text };
  }
  if (entry) return { kind: "pending", text, claim };
  if (text !== undefined && claim) return { kind: "unclaimed", text, claim };
  return { kind: "not-loupes", text };
}

/**
 * Whether `hash` is another form of `claim`: one an earlier Loupe recorded, the ledger's version included, or, for an
 * edit in an older shape, today's, which `init` records just before it writes the file.
 */
function recordedAnotherWay(claim: Claim, hash: string, ledger: Ledger): boolean {
  const version = ledger.loupe?.version;
  return version !== undefined && claim.found.aliases?.(version).some((form) => sha256(form) === hash) === true;
}

/** The edit `init` makes in answer to a verdict: to `text`, the file as it is, and the word for the line it prints. */
export type Edit = { text: string | undefined; verb: string };

/**
 * What `init` does with a verdict, decided here for the run that writes and for the checks before it: an edit when
 * the file has none of Loupe's to keep or record, or has an older Loupe's to bring up to date, and nothing otherwise.
 */
export function editOf(verdict: TouchPointVerdict): Edit | undefined {
  switch (verdict.kind) {
    case "missing":
      return { text: verdict.text, verb: "reapplied" };
    case "not-loupes":
      return { text: verdict.text, verb: "" };
    case "intact":
      return verdict.claim.found.outdated ? { text: verdict.text, verb: "" } : undefined;
    case "pending":
    case "unclaimed":
      // A pending step with no edit made yet: init makes it. An older Loupe's, whole: init brings it up to date.
      if (verdict.claim && !(verdict.claim.found.exact && verdict.claim.found.outdated)) return undefined;
      return { text: verdict.text, verb: "" };
    default:
      return undefined;
  }
}

/** The Loupe edit a verdict found, when it found one. */
export function claimOf(verdict: TouchPointVerdict): Claim | undefined {
  return verdict.kind === "pending" || verdict.kind === "unclaimed" ? verdict.claim : undefined;
}

/**
 * The files of the manual steps the ledger still waits on: entries recorded `manual` with no hash yet. Narrower
 * than the `pending` verdict, which any entry without a hash gets: an `auto` one is an edit its touch point
 * couldn't find again, not a step left to a person.
 */
export function pendingFiles(ledger: Ledger): string[] {
  return (ledger.touchPoints ?? []).filter((t) => t.mode === "manual" && !t.sha256).map((t) => t.file);
}

/**
 * - `intact` / `drift`: `by` says whose record it was checked against: the ledger (`init`) or the file's own header (`generate`).
 * - `missing`: the file isn't there (for a recorded file, it is gone).
 * - `not-loupes`: neither the ledger nor a header claims it.
 */
export type FileVerdict =
  | { kind: "intact"; by: "init" | "generate"; text: string }
  | { kind: "drift"; by: "init" | "generate"; text: string }
  | { kind: "missing" }
  | { kind: "not-loupes"; text: string };

/** Judges one Product layer file: against its ledger entry when there is one, else against its generated header. */
export function judgeLayerFile(root: string, repoPath: string, entry: FileEntry | undefined): FileVerdict {
  const text = readText(root, repoPath);
  if (text === undefined) return { kind: "missing" };
  if (entry) return fileHash(text) === entry.sha256 ? { kind: "intact", by: "init", text } : { kind: "drift", by: "init", text };
  const header = readHeader(text).kind;
  if (header === "intact") return { kind: "intact", by: "generate", text };
  if (header === "edited") return { kind: "drift", by: "generate", text };
  return { kind: "not-loupes", text };
}

/** The file's text, undefined when it doesn't exist. */
export function readText(root: string, file: string): string | undefined {
  const abs = path.join(root, file);
  return existsSync(abs) ? readFileSync(abs, "utf8") : undefined;
}
