import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { sortedKeys } from "../sorted-keys.js";
import type { ModuleMeta } from "./types.js";

/** 2-space JSON with sorted object keys and a trailing newline; arrays keep their order. */
export function stableJson(value: unknown): string {
  return `${JSON.stringify(value, sortedKeys, 2)}\n`;
}

/** `meta/<source path>.json`, keeping the source extension so `x.ts` and `x.tsx` never collide. */
export function metaPath(outDir: string, source: string): string {
  return path.join(outDir, ...`${source}.json`.split("/"));
}

/** Writes only files whose bytes differ. Returns the paths written. */
export function writeMeta(outDir: string, modules: readonly ModuleMeta[]): string[] {
  const written: string[] = [];
  for (const meta of modules) {
    const file = metaPath(outDir, meta.source);
    const bytes = stableJson(meta);
    let current: string | undefined;
    try {
      current = readFileSync(file, "utf8");
    } catch {
      current = undefined;
    }
    if (current === bytes) continue;
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, bytes);
    written.push(file);
  }
  return written;
}
