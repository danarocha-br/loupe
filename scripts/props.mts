// `pnpm props`: the props of every component in `@loupe/ui` and `@loupe/patterns`, read by
// Loupe's own generator (`loupe meta`, `packages/loupe/src/meta/`) and written as data, one
// file per package: `packages/ui/workbench/props.json`, `packages/patterns/workbench/props.json`.
// The workbenches read them as data alone: `@loupe/ui` never imports Loupe, which depends on it.
// Each package's `workbench/props.test.ts` fails when a file is out of date, without running
// the generator (`@loupe/ui/workbench/props`).
//
// It runs Loupe's build (`packages/loupe/dist`), so build Loupe first.

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import type * as TypeScript from "typescript";
import type { PropsFile } from "../packages/ui/workbench/props.ts";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const loupe = path.join(root, "packages/loupe");
const PACKAGES = ["packages/ui", "packages/patterns"];

// The generator's own types, as `dist/meta/*.d.ts` writes them.
type PropMeta = Record<string, unknown>;
type ComponentExport = { kind: "component"; shape: string; generic?: true; props: Record<string, PropMeta> };
type ModuleMeta = {
  formatVersion: number;
  source: string;
  files: Record<string, string>;
  exports: Record<string, ComponentExport | { kind: "other" | "type" }>;
};
type SourceSet = { files: string[]; relative: (absolute: string) => string; hashes: (absolute: Iterable<string>) => Record<string, string> };
type Generator = {
  collectSources: (tsconfig: string, include: readonly string[]) => SourceSet;
  extract: (sources: SourceSet, engine: "ts-morph") => { modules: ModuleMeta[] };
  stableJson: (value: unknown) => string;
};

async function generator(): Promise<Generator> {
  const dist = path.join(loupe, "dist/meta");
  if (!existsSync(path.join(dist, "command.js"))) {
    console.error("pnpm props runs Loupe's generator from its build, and packages/loupe/dist has none.");
    console.error("Build Loupe first: pnpm --filter @danarocha/loupe build");
    process.exit(2);
  }
  const load = (file: string) => import(pathToFileURL(path.join(dist, file)).href);
  const [command, sources, write] = await Promise.all([load("command.js"), load("sources.js"), load("write.js")]);
  return { collectSources: sources.collectSources, extract: command.extract, stableJson: write.stableJson };
}

const ts = createRequire(path.join(loupe, "package.json"))("typescript") as typeof TypeScript;

/**
 * The repo files a module takes types from, by `import type`, `import { type X }` or
 * `export type … from`, followed from file to file inside `src`: where its props' types are
 * declared (`view.ts`, for every pattern). The generator hashes only the module itself, and a
 * union widened in `view.ts` changes the props as much as an edit to the module does.
 *
 * What it leaves out: a type imported without `type` (no tsconfig sets `verbatimModuleSyntax`),
 * a type read through a value (`typeof`), and a type from another package, such as a pattern's
 * from `@loupe/ui`; `@loupe/ui`'s own test sees that file change, and this command writes both
 * packages' files. A component added to a module of `src` that had none is left out too: a
 * component has a folder of its own (AGENTS.md), so it comes as a new module, which the test sees.
 */
function typeSources(file: string, src: string, seen = new Set<string>()): Set<string> {
  if (seen.has(file)) return seen;
  seen.add(file);
  const code = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, false);
  for (const statement of code.statements) {
    let specifier: TypeScript.Expression | undefined;
    if (ts.isImportDeclaration(statement)) {
      const clause = statement.importClause;
      const bindings = clause?.namedBindings;
      const typed = clause?.isTypeOnly || (bindings && ts.isNamedImports(bindings) && bindings.elements.some((e) => e.isTypeOnly));
      if (typed) specifier = statement.moduleSpecifier;
    } else if (ts.isExportDeclaration(statement) && statement.moduleSpecifier) {
      const clause = statement.exportClause;
      const typed = statement.isTypeOnly || (clause && ts.isNamedExports(clause) && clause.elements.some((e) => e.isTypeOnly));
      if (typed) specifier = statement.moduleSpecifier;
    }
    if (!specifier || !ts.isStringLiteral(specifier) || !specifier.text.startsWith(".")) continue;
    const target = resolve(path.resolve(path.dirname(file), specifier.text));
    if (target && target.startsWith(src + path.sep)) typeSources(target, src, seen);
  }
  return seen;
}

/** `./x.js` → `./x.ts`, `./x.tsx` or `./x/index.ts(x)`, as NodeNext resolves it from TypeScript. */
function resolve(target: string): string | undefined {
  const bare = target.replace(/\.(c|m)?jsx?$/, "");
  return [`${bare}.ts`, `${bare}.tsx`, path.join(bare, "index.ts"), path.join(bare, "index.tsx")].find((file) => existsSync(file));
}

function propsFile(gen: Generator, pkg: string): PropsFile {
  const dir = path.join(root, pkg);
  const src = path.join(dir, "src");
  const set = gen.collectSources(path.join(dir, "tsconfig.json"), ["src"]);
  const { modules } = gen.extract(set, "ts-morph");
  const file: PropsFile = { generator: "loupe meta", formatVersion: modules[0]?.formatVersion ?? 0, sources: set.files.map(set.relative), modules: {} };
  for (const meta of modules) {
    const components: PropsFile["modules"][string]["components"] = {};
    for (const [name, entry] of Object.entries(meta.exports)) {
      // A component is listed where it is declared: `index.ts` re-exports them all.
      if (entry.kind !== "component" || entry.shape === "re-export") continue;
      const { kind: _, ...component } = entry;
      components[name] = component as PropsFile["modules"][string]["components"][string];
    }
    if (Object.keys(components).length === 0) continue;
    const files = { ...set.hashes(typeSources(path.join(dir, meta.source), src)), ...meta.files };
    file.modules[meta.source] = { files, components };
  }
  return file;
}

const gen = await generator();
for (const pkg of PACKAGES) {
  const started = performance.now();
  const data = propsFile(gen, pkg);
  const out = path.join(root, pkg, "workbench/props.json");
  const bytes = gen.stableJson(data);
  const current = existsSync(out) ? readFileSync(out, "utf8") : undefined;
  if (current !== bytes) writeFileSync(out, bytes);
  const modules = Object.values(data.modules);
  const components = modules.reduce((count, module) => count + Object.keys(module.components).length, 0);
  const seconds = ((performance.now() - started) / 1000).toFixed(1);
  console.log(`${path.relative(root, out)}: ${modules.length} modules · ${components} components · ${current === bytes ? "unchanged" : "written"} · ${seconds} s`);
}
