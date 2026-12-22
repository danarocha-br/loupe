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
 * `onRead` hears every file the context read or looked for: each module whose `'use client'` was read, and for an
 * app at the repo root each package.json it looked for, there or not, since one added or removed changes which
 * files are the app's.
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
    // Asked only for an app at the repo root, of each folder above an import's target. Not cached: Turbopack reruns
    // the loader on a file once a package.json it looked for appears or goes, as it does for a missing adapt-list.json.
    isPackage: (dir) => {
      const file = path.join(options.root, dir, "package.json");
      onRead(file);
      return existsSync(file);
    },
  };
}

export function runLoader(
  source: string,
  resourcePath: string,
  options: LoaderOptions,
): { code: string; map: string | null; dependencies: string[] } {
  // Turbopack caches each file's output: it must be told which other files that output read, or editing
  // adapt-list.json, a target's 'use client' or, for an app at the root, a package.json leaves it stale.
  const dependencies = new Set([options.adaptList]);
  const { code, map } = transform(source, resourcePath, loaderContext(options, (file) => dependencies.add(file)));
  return { code, map, dependencies: [...dependencies] };
}
