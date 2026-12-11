// Whether a package's `workbench/props.json` still matches its `src`, read without the generator
// that wrote it (`pnpm props`, the root's `scripts/props.mts`, which runs Loupe's `loupe meta`
// for 12–15 s a package). Both workbenches' `props.test.ts` take it, `@loupe/patterns`' through
// `@loupe/ui/workbench/props`. It reads the file as data: `@loupe/ui` never imports Loupe.

import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

/** What the generator says of one prop: `loupe meta`'s `PropMeta`, as written. */
export type PropMeta =
  | { editable: true; kind: "options"; options: (string | number | boolean)[]; status: string; from: string; default?: PropDefault; state?: true }
  | { editable: true; kind: "text"; from: string; default?: PropDefault; state?: true }
  | { editable: false; reason: string; detail?: string; from: string; default?: PropDefault; state?: true };

/** The default the generator read, from a destructure in the component's own body. */
export type PropDefault =
  | { source: "destructure" | "defaultVariants"; value: string | number | boolean | null; expression?: string }
  | { source: "conflict"; value: string | number | boolean | null; defaultVariants: string | number | boolean | null }
  | { source: "unknown" };

/** One package's `workbench/props.json`. */
export type PropsFile = {
  generator: string;
  formatVersion: number;
  /** Every module of `src` the generator read, as the walk below finds them. */
  sources: string[];
  /** Keyed by the module's path in the package, `src/button/button.tsx`. */
  modules: Record<
    string,
    {
      /** `sha256:<hex>` of the module and of every file of `src` it takes types from. */
      files: Record<string, string>;
      components: Record<string, { shape: string; generic?: true; alsoType?: true; props: Record<string, PropMeta> }>;
    }
  >;
};

export const PROPS_COMMAND = "pnpm props";

/**
 * The modules of `src` the generator reads, by their path in the package: every `.ts` and
 * `.tsx` but declarations, tests and stories, outside `node_modules` and dot folders. Loupe's
 * `meta/sources.ts` walks the same way.
 */
export function propSources(pkg: string): string[] {
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === "node_modules" || entry.name.startsWith(".")) continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (/\.(ts|tsx)$/.test(entry.name) && !/\.d\.ts$|\.(test|spec|stories)\.(ts|tsx)$/.test(entry.name)) files.push(full);
    }
  };
  walk(path.join(pkg, "src"));
  return files.map((file) => path.relative(pkg, file).split(path.sep).join("/")).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

const hash = (file: string) => {
  try {
    return `sha256:${createHash("sha256").update(readFileSync(file)).digest("hex")}`;
  } catch {
    return undefined;
  }
};

/**
 * What has changed in `pkg`'s `src` since `file` was written, one line each: a module added or
 * removed, or a file its props are read from that no longer has the hash it had. Empty when the
 * file is fresh.
 */
export function staleProps(pkg: string, file: PropsFile): string[] {
  const stale: string[] = [];
  const now = propSources(pkg);
  const then = new Set(file.sources);
  for (const source of now) if (!then.has(source)) stale.push(`${source} is new`);
  for (const source of file.sources) if (!now.includes(source)) stale.push(`${source} is gone`);
  const checked = new Set<string>();
  for (const [module, { files }] of Object.entries(file.modules)) {
    for (const [source, sha] of Object.entries(files)) {
      if (checked.has(source)) continue;
      checked.add(source);
      const current = hash(path.join(pkg, source));
      if (current === undefined) {
        if (!stale.includes(`${source} is gone`)) stale.push(`${source} is gone (${module} reads it)`);
      } else if (current !== sha) stale.push(`${source} has changed`);
    }
  }
  return stale;
}

/** The message a stale file fails with: what changed, and the command that writes it again. */
export function staleMessage(name: string, stale: readonly string[]): string {
  return `${name}: workbench/props.json is out of date. Run \`${PROPS_COMMAND}\`, which needs Loupe built.\n${stale.map((line) => `  - ${line}`).join("\n")}`;
}
