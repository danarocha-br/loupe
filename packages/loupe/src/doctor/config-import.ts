// How the app's Next config is loaded, and whether its import of the Product layer resolves that way (ADR 0016).
// Node resolves a package's file differently for an ES module, where it adds no extension, than for `require`.

import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, realpathSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { readJson } from "../compat/repo.js";

export type ConfigImport = {
  how: "an ES module" | "CommonJS";
  resolves: boolean;
  /** The file the config is a link to, absolute, when that is why it doesn't resolve: it would from the link's folder. */
  linkedTo?: string;
};

/** `file`: the app's Next config, absolute, beside the app's package.json. `entry`: what it imports `withLoupe` from. */
export function configImport(file: string, entry: string): ConfigImport {
  const loaded = resolvedFromFile(file);
  const module = loadedAsModule(loaded);
  const how = module ? "an ES module" : "CommonJS";
  if (resolvesFrom(path.dirname(loaded), entry, module)) return { how, resolves: true };
  const linked = loaded !== file && resolvesFrom(path.dirname(file), entry, module);
  return { how, resolves: false, ...(linked ? { linkedTo: loaded } : {}) };
}

/**
 * The file whose folder a config's imports are resolved from, which matters where the config is a link. Next compiles a
 * `next.config.ts` itself and runs it as a file of the app's folder. The others it leaves to Node, which goes by the
 * real file: its folder, its extension and the package.json over it. Seen on Next.js 16.3 and 16.5 (PER-548).
 */
export function resolvedFromFile(file: string): string {
  return path.extname(file) === ".ts" ? file : realpathSync(file);
}

/**
 * Next compiles a `next.config.ts` to CommonJS by default, whatever the package says, and leaves the others to Node:
 * `.mts` and `.mjs` are ES modules, a link's `.cjs` is CommonJS, and a `.js` is what the package's `type` says, or what its own syntax does where it
 * says nothing.
 */
function loadedAsModule(file: string): boolean {
  const extension = path.extname(file);
  if (extension !== ".js") return extension !== ".ts" && extension !== ".cjs";
  const type = packageOver(path.dirname(file))?.type;
  if (type === "module" || type === "commonjs") return type === "module";
  return ts.isExternalModule(ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest));
}

/** The nearest package.json from `dir` up, which is the app's own unless the config is a link. */
function packageOver(dir: string): { type?: unknown } | undefined {
  const file = path.join(dir, "package.json");
  if (existsSync(file)) return readJson<{ type?: unknown }>(file);
  const up = path.dirname(dir);
  return up === dir ? undefined : packageOver(up);
}

/** Asks Node itself, in a process of its own: its answers in this one are cached, and only for `require`. */
function resolvesFrom(dir: string, entry: string, module: boolean): boolean {
  const name = JSON.stringify(entry);
  const code = `process.stdout.write(${module ? `import.meta.resolve(${name})` : `require.resolve(${name})`})`;
  // pnpm's own bins set NODE_PATH, which `require` would search and the app's config doesn't.
  const { NODE_PATH: _path, NODE_OPTIONS: _options, ...env } = process.env;
  const run = spawnSync(process.execPath, [`--input-type=${module ? "module" : "commonjs"}`, "-e", code], { cwd: dir, env, encoding: "utf8" });
  if (run.status !== 0) return false;
  // `import.meta.resolve` names the file without looking for it.
  return existsSync(module ? fileURLToPath(run.stdout) : run.stdout);
}
