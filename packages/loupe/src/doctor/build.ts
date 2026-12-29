// `loupe doctor --build`: `next build` under Node, then `.next` scanned
// for anything of Loupe. `withLoupe` returns the config untouched outside
// `next dev`, and the layout's mount is dev-gated; this is the proof that both held.

import { spawn } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { ANCHOR_ATTRIBUTE } from "../call-site.js";
import { nextDir } from "../compat/repo.js";
import type { LayerPlace } from "../layer-place.js";
import { compare } from "../meta/sources.js";
import { NPM_PACKAGE } from "../names.js";
import { childEnv, type Launch, launch } from "../program.js";

/**
 * What must not appear anywhere in a production build.
 * Not `LoupeMount`: the layout's dev-gated mount is a `'use client'` module, so a
 * production build keeps it as a client reference that renders null. The Toolbar
 * stays out behind its dev-only dynamic import; `data-loupe-toolbar`
 * is the attribute only Toolbar code writes, so it finds the Toolbar if it leaks.
 * `loupe-flag-preview` is the flag preview's Server Actions' marker,
 * `loupe-proposal-context` the Proposal's, and `loupe-instance-meta` the
 * one that reads `meta/` for Instances with no Adapter.
 */
export const BUILD_NEEDLES = [
  ANCHOR_ATTRIBUTE,
  "__loupe",
  "loupe/dist/loader.cjs",
  "@repo/loupe",
  "@danarocha/loupe",
  "data-loupe-toolbar",
  "loupe-flag-preview",
  "loupe-proposal-context",
  "loupe-layer-status",
  "loupe-instance-meta",
] as const;

/**
 * What `required-server-files.json` must not name: it serialises the config's loader rules.
 * The loader is matched by its path inside Loupe, since other packages ship a `loader.cjs` too.
 */
export const SERVER_FILES_NEEDLES = ["loupe/dist/loader.cjs", "@danarocha/loupe", "adapt-list.json"] as const;

/**
 * What a healthy build of a single app does name (ADR 0017): its layout imports the mount from Loupe itself, so the
 * client reference carries the mount's path. A workspace's layout imports it from the Product layer.
 */
const MOUNT_PATH = `${NPM_PACKAGE}/dist/mount.js`;

/**
 * Skipped: `cache` holds TypeScript's incremental state, which names every file
 * in the tsconfig, and `dev` is `next dev`'s own output, which a build leaves alone.
 */
const SKIPPED = new Set(["cache", "dev"]);

/**
 * Source maps are skipped too: their `sourcesContent` is the app's own source,
 * so the layout's import line of the mount is in them. Code that runs is in the
 * files they map, and those are scanned.
 */
const SOURCE_MAP = /\.map$/;

export type BuildResult = { code: number; describe: string };
/** With `json`, `next build`'s output goes to standard error, so standard output carries the Result alone. */
export type BuildRunner = (appAbs: string, io: { out: (line: string) => void; json?: boolean }) => Promise<BuildResult>;

/**
 * Runs the app's own `next` under Node, never the app's build script: on
 * orbix-ai that script runs Bun, and Loupe's production claim is about Node.
 */
export const nextBuild: BuildRunner = async (appAbs, io) => {
  const dir = nextDir(appAbs);
  if (!dir) return { code: 1, describe: `Next.js is not installed in ${appAbs}` };
  const describe = `Node ${process.versions.bun ? "from PATH" : process.versions.node}, \`next build\``;
  const args = [path.join(dir, "dist", "bin", "next"), "build"];
  // The build runs the app's own code, so its repository's folders stay on PATH.
  let run: Launch = { file: process.execPath, args, options: { cwd: appAbs, env: childEnv() } };
  // Under Bun, `process.execPath` is Bun; fall back to the Node on PATH.
  try {
    if (process.versions.bun) run = launch("node", args, appAbs);
  } catch (error) {
    io.out(`  ${(error as Error).message}`);
    return { code: 127, describe };
  }
  io.out(`  Running next build under ${run.file} in ${appAbs} …`);
  const code = await new Promise<number>((resolve) => {
    const child = spawn(run.file, run.args, {
      ...run.options,
      env: { ...run.options.env, NODE_ENV: "production" },
      stdio: ["ignore", io.json ? 2 : "inherit", "inherit"],
    });
    child.on("error", () => resolve(127));
    child.on("close", (status) => resolve(status ?? 1));
  });
  return { code, describe };
};

export type BuildScan = {
  /** False when `.next/required-server-files.json` is missing: no build to scan. */
  found: boolean;
  files: number;
  /** Each needle with the `.next`-relative files it was found in. */
  hits: Map<string, string[]>;
  /** Whether a single app's build names the mount's path, `MOUNT_PATH`, which is no hit. */
  mountPath: boolean;
  /** Needles named by `required-server-files.json`. */
  serverFiles: string[];
};

export function scanBuild(dotNext: string, place: LayerPlace): BuildScan {
  const hits = new Map<string, string[]>(BUILD_NEEDLES.map((n) => [n, []]));
  const serverFilesPath = path.join(dotNext, "required-server-files.json");
  if (!existsSync(serverFilesPath)) return { found: false, files: 0, hits, mountPath: false, serverFiles: [] };

  const needles = BUILD_NEEDLES.map((n) => [n, Buffer.from(n)] as const);
  const inFolder = place.kind === "folder";
  let mountPath = false;
  let files = 0;
  const walk = (relative: string) => {
    for (const entry of readdirSync(path.join(dotNext, relative), { withFileTypes: true })) {
      const child = relative ? `${relative}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        if (!(relative === "" && SKIPPED.has(entry.name))) walk(child);
      } else if (entry.isFile() && !SOURCE_MAP.test(entry.name)) {
        files += 1;
        const bytes = readFileSync(path.join(dotNext, child));
        const mounts = inFolder ? count(bytes, MOUNT_PATH) : 0;
        mountPath ||= mounts > 0;
        for (const [needle, buffer] of needles) {
          const hit = needle === NPM_PACKAGE && mounts > 0 ? count(bytes, needle) > mounts : bytes.includes(buffer);
          if (hit) hits.get(needle)?.push(child);
        }
      }
    }
  };
  walk("");
  for (const list of hits.values()) list.sort(compare);

  const serverFiles = readFileSync(serverFilesPath, "utf8");
  return { found: true, files, hits, mountPath, serverFiles: SERVER_FILES_NEEDLES.filter((n) => serverFiles.includes(n)) };
}

/** How many times `text` is in `bytes`. */
function count(bytes: Buffer, text: string): number {
  let found = 0;
  for (let at = bytes.indexOf(text); at !== -1; at = bytes.indexOf(text, at + text.length)) found += 1;
  return found;
}
