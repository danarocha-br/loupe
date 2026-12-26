// How the app's Next config is loaded, and whether its import of the Product layer resolves that way (ADR 0016).
// Node resolves a package's file differently for an ES module, where it adds no extension, than for `require`.

import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { readJson } from "../compat/repo.js";
import { PRODUCT_LAYER } from "../names.js";

export const CONFIG_IMPORT = `${PRODUCT_LAYER.name}/next`;

export type ConfigImport = { how: "an ES module" | "CommonJS"; resolves: boolean };

/** `file`: the app's Next config, absolute, beside the app's package.json. */
export function configImport(file: string): ConfigImport {
  const module = loadedAsModule(file);
  return { how: module ? "an ES module" : "CommonJS", resolves: resolvesFrom(path.dirname(file), module) };
}

/**
 * Next compiles a `next.config.ts` to CommonJS by default, whatever the package says, and leaves the others to Node:
 * `.mts` and `.mjs` are ES modules, and a `.js` is what the package's `type` says, or what its own syntax does where it
 * says nothing.
 */
function loadedAsModule(file: string): boolean {
  const extension = path.extname(file);
  if (extension !== ".js") return extension !== ".ts";
  const type = readJson<{ type?: unknown }>(path.join(path.dirname(file), "package.json"))?.type;
  if (type === "module" || type === "commonjs") return type === "module";
  return ts.isExternalModule(ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest));
}

/** Asks Node itself, in a process of its own: its answers in this one are cached, and only for `require`. */
function resolvesFrom(dir: string, module: boolean): boolean {
  const name = JSON.stringify(CONFIG_IMPORT);
  const code = `process.stdout.write(${module ? `import.meta.resolve(${name})` : `require.resolve(${name})`})`;
  // pnpm's own bins set NODE_PATH, which `require` would search and the app's config doesn't.
  const { NODE_PATH: _path, NODE_OPTIONS: _options, ...env } = process.env;
  const run = spawnSync(process.execPath, [`--input-type=${module ? "module" : "commonjs"}`, "-e", code], { cwd: dir, env, encoding: "utf8" });
  if (run.status !== 0) return false;
  // `import.meta.resolve` names the file without looking for it.
  return existsSync(module ? fileURLToPath(run.stdout) : run.stdout);
}
