// What `generate` writes into the Product layer, as a pure function of the
// prop metadata. Nothing here touches the disk, so the whole output,
// byte for byte, is testable from `ModuleMeta` alone.

import path from "node:path";
import { ADAPT_LIST_FORMAT_VERSION, type AdaptList, leadsOut, writtenAppRoot } from "../adapt-list.js";
import { compare } from "../meta/sources.js";
import type { ComponentExport, ComponentShape, ModuleMeta } from "../meta/types.js";
import { stableJson } from "../meta/write.js";
import { NPM_PACKAGE } from "../names.js";
import { stampJson, stampModule } from "./header.js";

/** Where Adapters import `createAdapter` from (the runtime). */
export const RUNTIME_SPECIFIER = `${NPM_PACKAGE}/runtime`;

/** Shapes `createAdapter` wraps; every other shape is skipped and reported. */
const SUPPORTED_SHAPES: ReadonlySet<ComponentShape> = new Set(["function", "forwardRef", "memo"]);

export type Side = "ds" | "app";

export type PlanInput = {
  /** Product layer directory, POSIX and relative to the repo root. */
  outDir: string;
  /** Import specifier of the Product layer, e.g. `@repo/loupe`; needed once anything is adapted. */
  specifier: string | undefined;
  designSystem: {
    /** Package root, relative to the repo root. */
    root: string;
    /** Its components folder, relative to the repo root: the root or a folder in it. Its modules are the ones read. */
    components: string;
    /** Set when `<name>/<path>` imports the package's files, i.e. the package has no `exports` map. */
    packageName?: string;
  };
  /** App root, relative to the repo root: `""` for an app at the root. */
  app: { root: string };
  /** Metadata whose `source` and `files` are relative to the repo root. */
  modules: readonly ModuleMeta[];
};

export type Coverage =
  | { outcome: "adapter" }
  | { outcome: "inspect-only"; reason: "server component" | "no Editable prop" }
  /** `type and value`: an Adapter's `export const X` cannot also carry the original's type `X`. */
  | { outcome: "skipped-by-shape"; reason: ComponentShape | "type and value" };

export type CoverageEntry = { source: string; name: string; side: Side; coverage: Coverage };

export type Plan = {
  /** Path relative to the Product layer → exact file bytes. */
  files: Map<string, string>;
  coverage: CoverageEntry[];
};

/**
 * Whether one exported component gets an Adapter, and if not, why.
 * Shape comes first: a shape `createAdapter` cannot wrap is reported as such
 * whatever its props. The Toolbar can call this on the same metadata to show the reason.
 */
export function coverageOf(module: ModuleMeta, entry: ComponentExport, side: Side): Coverage {
  if (!SUPPORTED_SHAPES.has(entry.shape)) return { outcome: "skipped-by-shape", reason: entry.shape };
  if (entry.alsoType) return { outcome: "skipped-by-shape", reason: "type and value" };
  // A product file without `'use client'` renders on the server: there is no client
  // import to swap. Design-system modules are swapped from client files.
  if (side === "app" && !module.client) return { outcome: "inspect-only", reason: "server component" };
  if (!Object.values(entry.props).some((prop) => prop.editable)) {
    return { outcome: "inspect-only", reason: "no Editable prop" };
  }
  return { outcome: "adapter" };
}

/**
 * Where a source module sits in the Product layer, `ds/<path under the components folder>` or
 * `app/<path under the app>`, as `meta/` and `adapters/` mirror it. `components` is the design
 * system's components folder, as `adapt-list.json` records it for its root, and `appRoot` is `""` for
 * an app at the repo root. Undefined for a module `generate` doesn't read, and for a source outside the repo, which
 * an app at the root would otherwise mirror out of `app/`. Paths are repo-relative POSIX. Which files an app at the
 * root owns is `isAppFile`'s to say: this maps them, it doesn't choose them.
 */
export function layerPathOf(source: string, components: string, appRoot: string): string | undefined {
  if (leadsOut(source)) return undefined;
  const ds = `${components}/`;
  if (source.startsWith(ds)) return `ds/${source.slice(ds.length)}`;
  const app = appRoot === "" ? "" : `${appRoot}/`;
  if (source.startsWith(app)) return `app/${source.slice(app.length)}`;
  return undefined;
}

export class MissingSpecifierError extends Error {
  override name = "MissingSpecifierError";
}

export function plan(input: PlanInput): Plan {
  const files = new Map<string, string>();
  const coverage: CoverageEntry[] = [];
  const adaptList: AdaptList = {
    formatVersion: ADAPT_LIST_FORMAT_VERSION,
    designSystem: [input.designSystem.root],
    components: { [input.designSystem.root]: input.designSystem.components },
    app: [writtenAppRoot(input.app.root)],
    modules: {},
  };
  for (const module of [...input.modules].sort((a, b) => compare(a.source, b.source))) {
    const mirrored = layerPathOf(module.source, input.designSystem.components, input.app.root);
    if (!mirrored) throw new Error(`${module.source} is under neither the design system's components folder nor the app`);
    const side = mirrored.slice(0, mirrored.indexOf("/")) as Side;

    files.set(`meta/${mirrored}.json`, stampJson(stableJson(module)));

    const adapted: string[] = [];
    for (const name of Object.keys(module.exports).sort(compare)) {
      const entry = module.exports[name];
      if (entry?.kind !== "component") continue;
      const result = coverageOf(module, entry, side);
      coverage.push({ source: module.source, name, side, coverage: result });
      if (result.outcome === "adapter") adapted.push(name);
    }
    if (adapted.length === 0) continue;

    if (input.specifier === undefined) throw new MissingSpecifierError();
    const adapterFile = `adapters/${mirrored}`;
    const original = originalSpecifier(input, side, module.source, adapterFile);
    files.set(adapterFile, stampModule(adapterModule(module, adapted, original)));
    adaptList.modules[module.source] = {
      // `.ts` stays in the name: the Product layer's `exports` gives a name without one the `.tsx` file.
      adapter: `${input.specifier}/${adapterFile.replace(/\.tsx$/, "")}`,
      adapted,
    };
  }

  files.set("adapt-list.json", stampJson(stableJson(adaptList)));
  return { files, coverage };
}

/**
 * One Adapter module: `'use client'`, explicit named re-exports of everything the
 * original exports (never `export *`), and `createAdapter` for the adapted names.
 */
export function adapterModule(module: ModuleMeta, adapted: readonly string[], original: string): string {
  const adaptedSet = new Set(adapted);
  const names = Object.keys(module.exports).sort(compare);
  const values = names.filter((name) => !adaptedSet.has(name) && module.exports[name]?.kind !== "type");
  const types = names.filter((name) => module.exports[name]?.kind === "type");
  const local = (name: string) => `${name}$original`;
  const from = JSON.stringify(original);

  const lines = [
    `"use client";`,
    "",
    `import { createAdapter } from ${JSON.stringify(RUNTIME_SPECIFIER)};`,
    `import { ${adapted.map((name) => `${name} as ${local(name)}`).join(", ")} } from ${from};`,
    "",
  ];
  if (values.length > 0) lines.push(`export { ${values.join(", ")} } from ${from};`);
  if (types.length > 0) lines.push(`export type { ${types.join(", ")} } from ${from};`);
  if (values.length > 0 || types.length > 0) lines.push("");
  for (const name of adapted) {
    const entry = module.exports[name];
    // The component's prop metadata: the Toolbar's Coverage, and its State props,
    // which the runtime reads off the `state` flags.
    const props = entry?.kind === "component" ? compactJson(entry.props) : "{}";
    lines.push(`export const ${name} = createAdapter(${JSON.stringify(name)}, ${local(name)}, { props: ${props} });`);
  }
  return `${lines.join("\n")}\n`;
}

/** One line of JSON with sorted keys, so the output stays byte-deterministic. */
function compactJson(value: unknown): string {
  return JSON.stringify(JSON.parse(stableJson(value)));
}

/**
 * How an Adapter imports its original. Design-system files by package name when the
 * package exposes its files directly; product files always by relative path.
 */
function originalSpecifier(input: PlanInput, side: Side, source: string, adapterFile: string): string {
  const { packageName, root } = input.designSystem;
  if (side === "ds" && packageName) return `${packageName}/${withoutExtension(source.slice(root.length + 1))}`;
  const from = path.posix.dirname(path.posix.join(input.outDir, adapterFile));
  const relative = path.posix.relative(from, withoutExtension(source));
  return relative.startsWith(".") ? relative : `./${relative}`;
}

function withoutExtension(file: string): string {
  return file.replace(/\.(tsx|ts)$/, "");
}
