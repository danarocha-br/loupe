// The two workbenches as one set of docs: `@loupe/ui`'s primitives and `@loupe/patterns`'
// patterns, each on its own dev server (ADR 0011, 0012), each linking to the other. Each gives
// `mountWorkbench` the family, which the side's head draws as a switch between them, and its
// related pages, which a page draws under its lead: a pattern's "Built with", the primitives it
// draws, and a primitive's "Used in", the patterns that draw it.
//
// Read from the source as it stands, so they never go stale: what a pattern's modules import from
// `@loupe/ui`, by the folder `@loupe/ui`'s entry exports each name from, and each workbench's
// pages by the list it draws them from (`primitives.ts`, the patterns' `patterns.ts`). Vite
// reads the files (`import.meta.glob`), as text, and an edit to one draws its links again. This
// module reads the patterns' files from disk and imports none of them, so `@loupe/ui` still
// imports nothing of the patterns': only its workbench, which never ships, reads them.

import { type WorkbenchName, workbenchPorts } from "./ports.js";
import type { Family, Related, RelatedPage } from "./shell/family.js";

const ports = workbenchPorts(import.meta.env.VITE_LOUPE_WORKBENCH_PORTS as string | undefined);
/**
 * Each workbench's title, which its `mountWorkbench` is given and the family knows it by: the
 * switch marks the one it is on, and a page's related line finds the other's port, by it.
 */
export const WORKBENCH_TITLES: Readonly<Record<WorkbenchName, string>> = { ui: "@loupe/ui", patterns: "@loupe/patterns" };
const TITLES = WORKBENCH_TITLES;

export const FAMILY: Family = {
  name: "Loupe",
  members: [
    { title: TITLES.ui, port: ports.ui },
    { title: TITLES.patterns, port: ports.patterns },
  ],
};

/** Each name an `export { … } from` line gives, without the types: `Button`, and `b` for `a as b`. */
function names(list: string): string[] {
  return list
    .split(",")
    .map((name) => name.trim())
    .filter((name) => name && !name.startsWith("type "))
    .map((name) => name.split(/\s+as\s+/).pop() as string);
}

/**
 * The folder of `@loupe/ui`'s `src` each name its entry exports comes from, by its `index.ts`:
 * `Button` from `button/`, and every name a module exports whole (`export * from "./icon/icon.js"`)
 * from that module's folder, by its own `export const`, `function` and `class` lines.
 */
export function foldersByName(index: string, modules: Readonly<Record<string, string>>): Map<string, string> {
  const found = new Map<string, string>();
  for (const [, list, folder] of index.matchAll(/export\s*\{([^}]*)\}\s*from\s*"\.\/([^/"]+)\//g)) {
    for (const name of names(list as string)) found.set(name, folder as string);
  }
  for (const [, folder, file] of index.matchAll(/export\s*\*\s*from\s*"\.\/([^/"]+)\/([^"]+)\.js"/g)) {
    const source = Object.entries(modules).find(([path]) => path.endsWith(`/${folder}/${file}.tsx`) || path.endsWith(`/${folder}/${file}.ts`))?.[1] ?? "";
    for (const [, name] of source.matchAll(/export\s+(?:const|function|class)\s+(\w+)/g)) found.set(name as string, folder as string);
  }
  return found;
}

/** The names a module imports from `@loupe/ui`'s entry, its values alone: an `import type` brings nothing it draws. */
export function uiImports(source: string): string[] {
  const found: string[] = [];
  for (const [, list] of source.matchAll(/import\s*\{([^}]*)\}\s*from\s*"@loupe\/ui"/g)) found.push(...names(list as string));
  return found;
}

/** A workbench's pages, by the list it draws them from: each entry's `id` and `name`, in its order. */
export function pageNames(list: string): RelatedPage[] {
  return [...list.matchAll(/\{\s*id:\s*"([^"]+)"[^{}]*?\bname:\s*"([^"]+)"/g)].map(([, id, name]) => ({ id: id as string, name: name as string }));
}

/** The folder a module's path is in, under `src/`: `held-for-review` for `…/src/held-for-review/held-for-review.tsx`. */
const folderOf = (path: string) => /\/src\/([^/]+)\/[^/]+$/.exec(path)?.[1];

const byName = (a: RelatedPage, b: RelatedPage) => a.name.localeCompare(b.name);

/**
 * Each pattern's primitives, by the pattern's folder: the `@loupe/ui` pages its modules import
 * from, each once, by name. A pattern's module that imports none adds none, and a name of no page's
 * folder (a hook, a type's companion) adds none either.
 */
export function builtWith(patternModules: Readonly<Record<string, string>>, folders: ReadonlyMap<string, string>, uiPages: readonly RelatedPage[]): Record<string, RelatedPage[]> {
  const pages = new Map(uiPages.map((page) => [page.id, page]));
  const found: Record<string, Map<string, RelatedPage>> = {};
  for (const [path, source] of Object.entries(patternModules)) {
    const pattern = folderOf(path);
    if (!pattern) continue;
    for (const name of uiImports(source)) {
      const page = pages.get(folders.get(name) ?? "");
      if (page) (found[pattern] ??= new Map()).set(page.id, page);
    }
  }
  return Object.fromEntries(Object.entries(found).map(([pattern, used]) => [pattern, [...used.values()].sort(byName)]));
}

/** The other way round: each primitive's patterns, by the primitive's folder, the patterns that have a page alone, by name. */
export function usedIn(built: Readonly<Record<string, readonly RelatedPage[]>>, patternPages: readonly RelatedPage[]): Record<string, RelatedPage[]> {
  const found: Record<string, RelatedPage[]> = {};
  for (const pattern of patternPages) {
    for (const primitive of built[pattern.id] ?? []) (found[primitive.id] ??= []).push(pattern);
  }
  for (const list of Object.values(found)) list.sort(byName);
  return found;
}

const text = (files: Record<string, string>) => Object.values(files)[0] ?? "";
const UI_INDEX = text(import.meta.glob<string>("../src/index.ts", { query: "?raw", import: "default", eager: true }));
const UI_MODULES = import.meta.glob<string>(["../src/*/*.tsx", "!../src/*/*.test.tsx", "!../src/*/*.fixture.tsx"], { query: "?raw", import: "default", eager: true });
const UI_PAGES = pageNames(text(import.meta.glob<string>("./primitives.ts", { query: "?raw", import: "default", eager: true })));
const PATTERN_MODULES = import.meta.glob<string>(["../../patterns/src/*/*.{ts,tsx}", "!../../patterns/src/*/*.test.{ts,tsx}", "!../../patterns/src/*/*.fixture.{ts,tsx}"], {
  query: "?raw",
  import: "default",
  eager: true,
});
const PATTERN_PAGES = pageNames(text(import.meta.glob<string>("../../patterns/workbench/patterns.ts", { query: "?raw", import: "default", eager: true })));

const BUILT_WITH = builtWith(PATTERN_MODULES, foldersByName(UI_INDEX, UI_MODULES), UI_PAGES);

/** What `@loupe/patterns`' workbench gives its pages: each pattern's primitives, in `@loupe/ui`'s. */
export const PATTERNS_RELATED: Related = { in: TITLES.ui, words: "Built with", pages: BUILT_WITH };
/** What `@loupe/ui`'s workbench gives its pages: each primitive's patterns, in `@loupe/patterns`'. */
export const UI_RELATED: Related = { in: TITLES.patterns, words: "Used in", pages: usedIn(BUILT_WITH, PATTERN_PAGES) };
