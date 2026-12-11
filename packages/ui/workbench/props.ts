// Whether a package's `workbench/props.json` still matches its `src`, read without the generator
// that wrote it (`pnpm props`, the root's `scripts/props.mts`, which runs Loupe's `loupe meta`
// for about 15 s a package). Both workbenches' `props.test.ts` take it, `@loupe/patterns`' through
// `@loupe/ui/workbench/props`. It reads the file as data: `@loupe/ui` never imports Loupe.

import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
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

const PROPS_COMMAND = "pnpm props";

/**
 * A file of `src` no props file hashes: the tokens, which the workbenches' Save writes, so a Save
 * would fail the check every time. No prop takes a type from them, and `tokenTypes` fails if one
 * starts to: its options would change unseen.
 */
export const UNHASHED = "src/tokens.ts";

/** `./x.js` → `x.ts`, `x.tsx` or `x/index.ts(x)`, as NodeNext resolves it from TypeScript. */
function resolve(target: string): string | undefined {
  const bare = target.replace(/\.(c|m)?jsx?$/, "");
  return [`${bare}.ts`, `${bare}.tsx`, path.join(bare, "index.ts"), path.join(bare, "index.tsx")].find((file) => existsSync(file));
}

/**
 * The modules of `pkg`'s `src` that `source` imports or re-exports from, by a relative path,
 * by their path in the package. `types`: only by `import type`, `import { type X }`,
 * `export type … from` or `export { type X } from`. A commented-out import counts: a false
 * alarm is safer.
 */
export function importsOf(pkg: string, source: string, { types = false } = {}): string[] {
  const src = path.join(pkg, "src");
  const file = path.join(pkg, source);
  const found = new Set<string>();
  for (const [, typeOnly, clause, specifier] of readFileSync(file, "utf8").matchAll(/\b(?:import|export)\s+(type\s+)?([^;"'`]*?)\s*\bfrom\s*["']([^"']+)["']/g)) {
    if (!specifier?.startsWith(".")) continue;
    if (types && !typeOnly && !/\{[^}]*\btype\s/.test(clause ?? "")) continue;
    const target = resolve(path.resolve(path.dirname(file), specifier.replace(/\?.*$/, "")));
    if (target?.startsWith(src + path.sep)) found.add(path.relative(pkg, target).split(path.sep).join("/"));
  }
  return [...found];
}

/**
 * `source` and the modules of `src` it takes types from, followed from file to file: where its
 * props' types are declared (`view.ts`, for every pattern), but `UNHASHED`. The generator
 * hashes only the module itself, and a union widened in `view.ts` changes the props as much as
 * an edit to the module does.
 *
 * What it misses: a type imported without `type` (no tsconfig sets `verbatimModuleSyntax`), a
 * type read through a value (`typeof`), and a type from another package, such as a pattern's
 * from `@loupe/ui`; `@loupe/ui`'s own check sees that file change, and `pnpm props` writes both
 * packages' files.
 */
export function typeSources(pkg: string, source: string, seen = new Set<string>()): Set<string> {
  if (seen.has(source) || source === UNHASHED) return seen;
  seen.add(source);
  for (const target of importsOf(pkg, source, { types: true })) typeSources(pkg, target, seen);
  return seen;
}

/** The files a props file hashes that take a type from `UNHASHED`, one line each. Empty when none does. */
export function tokenTypes(pkg: string, file: PropsFile): string[] {
  const sources = new Set(Object.values(file.modules).flatMap(({ files }) => Object.keys(files)));
  return [...sources]
    .filter((source) => existsSync(path.join(pkg, source)) && importsOf(pkg, source, { types: true }).includes(UNHASHED))
    .map((source) => `${source} takes a type from ${UNHASHED}, which no props file hashes: declare it elsewhere, such as beside the component`);
}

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
 * file is fresh. A component added to a module that had none is missed: a component has a folder
 * of its own (AGENTS.md), so it comes as a new module, which this sees.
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
