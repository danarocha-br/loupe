// Compares a plan with the Product layer on disk and writes the difference.
// Any hand-edited or foreign file in the way stops the whole run before a byte
// is written: there is no `--force`, deleting the file is the consent.

import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { linksOnTheWay } from "../links.js";
import { compare } from "../meta/sources.js";
import { formatVersionField, GENERATE_FORMAT_VERSION, lfOnly, readHeader } from "./header.js";

/** Everything `generate` owns inside the Product layer. Other files there are left alone. */
const OWNED_DIRS = ["adapters", "meta"];
const OWNED_FILES = ["adapt-list.json"];
const TEMP = ".loupe-tmp";

export type Change = {
  /** Relative to the Product layer, POSIX. */
  file: string;
  action: "write" | "delete";
  why: "missing" | "changed" | "formatVersion" | "stale" | "leftover";
};

export type Refusal = { file: string; why: "edited" | "foreign" };

export type Diff = { changes: Change[]; refusals: Refusal[]; unchanged: number };

/**
 * The refusal to work in the Product layer when a folder `generate` works in is a link: one it owns, or one that holds
 * a file of `files`. `outDir` is written as `shown`. It works only in the layer's own folders, wherever a link leads: it
 * wouldn't see the files that are behind one before writing over them, nor would `remove` find those it wrote there.
 */
export function linkedFolderRefusal(outDir: string, shown: string, files: Iterable<string> = []): string | undefined {
  const folders = new Set([...OWNED_DIRS, ...[...files].map((file) => path.posix.dirname(file))]);
  for (const folder of [...folders].sort(compare)) {
    const [link] = linksOnTheWay(outDir, folder);
    if (link === undefined) continue;
    return `${shown}/${link} is a link, and loupe generate writes only in the Product layer's own folders. Delete the link, or put a folder in its place, then run it again.`;
  }
  return undefined;
}

/** Call it once `linkedFolderRefusal` has nothing to say: it reads every folder `generate` owns. */
export function diff(outDir: string, desired: ReadonlyMap<string, string>): Diff {
  const changes: Change[] = [];
  const refusals: Refusal[] = [];
  let unchanged = 0;
  const existing = ownedFiles(outDir);

  for (const file of existing) {
    // Staged bytes from a run that was interrupted between staging and renaming.
    if (file.endsWith(TEMP)) {
      changes.push({ file, action: "delete", why: "leftover" });
      continue;
    }
    const content = readFileSync(path.join(outDir, file), "utf8");
    const want = desired.get(file);
    if (want === lfOnly(content)) {
      unchanged += 1;
      continue;
    }
    const header = readHeader(content);
    if (header.kind === "edited") refusals.push({ file, why: "edited" });
    // A file we did not write is ours to leave alone, unless we need its path.
    else if (header.kind === "foreign") {
      if (want !== undefined) refusals.push({ file, why: "foreign" });
    } else if (want === undefined) changes.push({ file, action: "delete", why: "stale" });
    else {
      const why = header.formatVersion === GENERATE_FORMAT_VERSION && formatVersionField(content) === formatVersionField(want) ? "changed" : "formatVersion";
      changes.push({ file, action: "write", why });
    }
  }
  const present = new Set(existing);
  for (const file of desired.keys()) {
    if (!present.has(file)) changes.push({ file, action: "write", why: "missing" });
  }
  changes.sort((a, b) => compare(a.file, b.file));
  refusals.sort((a, b) => compare(a.file, b.file));
  return { changes, refusals, unchanged };
}

/**
 * Writes every change, or none. New bytes are staged next to their targets first,
 * so a failed write leaves the Product layer as it was, but for what an interrupted
 * run left staged, which goes first; the renames that follow do not fail on a local
 * disk in practice.
 */
export function apply(outDir: string, desired: ReadonlyMap<string, string>, changes: readonly Change[]): void {
  // First: one of these may have the name this run stages a file under.
  for (const change of changes) if (change.why === "leftover") deleteFile(outDir, change.file);
  const staged: [string, string][] = [];
  try {
    for (const change of changes) {
      if (change.action !== "write") continue;
      const target = path.join(outDir, change.file);
      const temp = `${target}${TEMP}`;
      mkdirSync(path.dirname(target), { recursive: true });
      // Whatever has the name goes, a link itself and not what it leads to, and `wx` only ever makes a new file.
      rmSync(temp, { force: true });
      writeFileSync(temp, desired.get(change.file) ?? "", { flag: "wx" });
      staged.push([temp, target]);
    }
  } catch (error) {
    for (const [temp] of staged) rmSync(temp, { force: true });
    throw error;
  }
  // Deletes before renames: on a case-insensitive disk, `Badge.tsx` replacing a
  // stale `badge.tsx` is the same file, and deleting after would remove the new one.
  for (const change of changes) if (change.action === "delete" && change.why !== "leftover") deleteFile(outDir, change.file);
  for (const [temp, target] of staged) renameSync(temp, target);
}

function deleteFile(outDir: string, file: string): void {
  rmSync(path.join(outDir, file));
  pruneEmptyDirs(outDir, path.posix.dirname(file));
}

function ownedFiles(outDir: string): string[] {
  const found: string[] = [];
  const walk = (relative: string) => {
    for (const entry of readdirSync(path.join(outDir, relative), { withFileTypes: true })) {
      const child = `${relative}/${entry.name}`;
      if (entry.isDirectory()) walk(child);
      else if (entry.isFile()) found.push(child);
    }
  };
  for (const dir of OWNED_DIRS) if (existsSync(path.join(outDir, dir))) walk(dir);
  for (const file of OWNED_FILES) if (existsSync(path.join(outDir, file))) found.push(file);
  return found.sort(compare);
}

function pruneEmptyDirs(outDir: string, relative: string): void {
  let dir = relative;
  while (dir !== "." && dir !== "" && !OWNED_DIRS.includes(dir)) {
    const full = path.join(outDir, dir);
    if (!existsSync(full) || readdirSync(full).length > 0) return;
    rmdirSync(full);
    dir = path.posix.dirname(dir);
  }
}
