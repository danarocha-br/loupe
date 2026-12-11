// `pnpm props`: the props of every component in `@loupe/ui` and `@loupe/patterns`, read by
// Loupe's own generator (`loupe meta`, `packages/loupe/src/meta/`) and written as data, one
// file per package: `packages/ui/workbench/props.json`, `packages/patterns/workbench/props.json`.
// The workbenches read them as data alone: `@loupe/ui` never imports Loupe, which depends on it.
// Each package's `workbench/props.test.ts` fails when a file is out of date, without running
// the generator (`@loupe/ui/workbench/props`).
//
// It runs Loupe's build (`packages/loupe/dist`), so build Loupe first.

import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { importsOf, type PropsFile, typeSources } from "../packages/ui/workbench/props.ts";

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

/**
 * The modules a props file covers: those whose folder has a workbench page (a `.md`, as the
 * workbenches' `primitives.test.tsx` and `patterns.test.tsx` hold them), and those such a
 * module draws, imported from `src`, as the pill and the header draw `lens/`. What no page
 * draws, such as `surface/`, the box every board draws in, has no props to inspect.
 */
function covered(dir: string, sources: readonly string[]): Set<string> {
  const pages = sources.filter((source) => readdirSync(path.join(dir, path.dirname(source))).some((name) => name.endsWith(".md")));
  const seen = new Set<string>();
  const visit = (source: string) => {
    if (seen.has(source)) return;
    seen.add(source);
    for (const target of importsOf(dir, source)) visit(target);
  };
  for (const page of pages) visit(page);
  return seen;
}

function propsFile(gen: Generator, pkg: string): PropsFile {
  const dir = path.join(root, pkg);
  const set = gen.collectSources(path.join(dir, "tsconfig.json"), ["src"]);
  const { modules } = gen.extract(set, "ts-morph");
  const file: PropsFile = { generator: "loupe meta", formatVersion: modules[0]?.formatVersion ?? 0, sources: set.files.map(set.relative), modules: {} };
  const drawn = covered(dir, file.sources);
  for (const meta of modules) {
    if (!drawn.has(meta.source)) continue;
    const components: PropsFile["modules"][string]["components"] = {};
    for (const [name, entry] of Object.entries(meta.exports)) {
      // A component is listed where it is declared: `index.ts` re-exports them all.
      if (entry.kind !== "component" || entry.shape === "re-export") continue;
      const { kind: _, ...component } = entry;
      components[name] = component as PropsFile["modules"][string]["components"][string];
    }
    if (Object.keys(components).length === 0) continue;
    const files = { ...set.hashes([...typeSources(dir, meta.source)].map((source) => path.join(dir, source))), ...meta.files };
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
