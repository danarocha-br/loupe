// The file-system half of the dev loader: reads `adapt-list.json`, resolves
// modules, and hands everything to the pure `transform`. `loader.cts` is the
// CommonJS shell Turbopack loads; it imports this module.

import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { type AdaptList, parseAdaptList } from "./adapt-list.js";
import { createResolver } from "./resolve.js";
import { type TransformContext, transform } from "./transform.js";

export type LoaderOptions = {
  /** Absolute repo root. */
  root: string;
  /** Absolute path of the Product layer's `adapt-list.json`. */
  adaptList: string;
};

const resolver = createResolver();
let cached: { file: string; mtimeMs: number; list: AdaptList } | null = null;

function readAdaptList(file: string): AdaptList {
  const { mtimeMs } = statSync(file);
  if (cached?.file === file && cached.mtimeMs === mtimeMs) return cached.list;
  const list = parseAdaptList(readFileSync(file, "utf8"), file);
  cached = { file, mtimeMs, list };
  return list;
}

/**
 * What `transform` reads, built the one way the loader builds it. `loupe locate`
 * (ADR 0002) builds it here too, so its anchors can't disagree with the page's.
 * `onRead` hears every module whose `'use client'` was read.
 */
export function loaderContext(options: LoaderOptions, onRead: (file: string) => void = () => {}): TransformContext {
  return {
    root: options.root,
    adaptList: readAdaptList(options.adaptList),
    layerDir: path.dirname(options.adaptList),
    resolve: resolver.resolve,
    isClientModule: (file) => {
      onRead(file);
      return resolver.isClientModule(file);
    },
    isPackage: (dir) => isPackage(path.join(options.root, dir)),
  };
}

// Whether an absolute folder holds a package.json, asked only for an app at the repo root and of each folder above an
// import's target once a process. A package added while `next dev` runs is seen once it restarts.
const packages = new Map<string, boolean>();
function isPackage(dir: string): boolean {
  let found = packages.get(dir);
  if (found === undefined) {
    found = existsSync(path.join(dir, "package.json"));
    packages.set(dir, found);
  }
  return found;
}

export function runLoader(
  source: string,
  resourcePath: string,
  options: LoaderOptions,
): { code: string; map: string | null; dependencies: string[] } {
  // Turbopack caches each file's output: it must be told which other files that
  // output read, or editing adapt-list.json or a target's 'use client' leaves it stale.
  const dependencies = new Set([options.adaptList]);
  const { code, map } = transform(source, resourcePath, loaderContext(options, (file) => dependencies.add(file)));
  return { code, map, dependencies: [...dependencies] };
}
