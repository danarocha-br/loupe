import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, afterEach, describe, expect, it, vi } from "vitest";
import { IN_PACKAGE } from "../layer-place.js";
import { configImport as importOf } from "./config-import.js";

const configImport = (file: string) => importOf(file, IN_PACKAGE.nextEntry);

const temps: string[] = [];
afterAll(() => {
  for (const dir of temps) rmSync(dir, { recursive: true, force: true });
});

afterEach(() => vi.unstubAllEnvs());

const ESM = 'import { withLoupe } from "@repo/loupe/next";\nexport default withLoupe({});\n';
const CJS = 'const { withLoupe } = require("@repo/loupe/next");\nmodule.exports = withLoupe({});\n';
const EXPORTS = { "./next": { types: "./next.d.ts", default: "./next.js" } };

/** An app with `config` beside its package.json, and a Product layer as its node_modules has it. */
function app(config: string, type: string | undefined, text: string, layer: object = { exports: EXPORTS }, files = ["next.js"]): string {
  const root = mkdtempSync(path.join(tmpdir(), "loupe-config-"));
  temps.push(root);
  const own = path.join(root, "node_modules/@repo/loupe");
  mkdirSync(own, { recursive: true });
  writeFileSync(path.join(own, "package.json"), JSON.stringify(layer));
  for (const file of files) writeFileSync(path.join(own, file), "");
  writeFileSync(path.join(root, "package.json"), JSON.stringify({ name: "web", type }));
  writeFileSync(path.join(root, config), text);
  return path.join(root, config);
}

describe("the Next config's import of the Product layer", () => {
  // Without `exports`, only `require` finds next.js: it adds the extension.
  it.each([
    ["next.config.ts", undefined, ESM, "CommonJS", true],
    ["next.config.ts", "module", ESM, "CommonJS", true],
    ["next.config.mts", undefined, ESM, "an ES module", false],
    ["next.config.mjs", undefined, ESM, "an ES module", false],
    ["next.config.js", "module", ESM, "an ES module", false],
    ["next.config.js", "commonjs", CJS, "CommonJS", true],
    ["next.config.js", undefined, CJS, "CommonJS", true],
    ["next.config.js", undefined, ESM, "an ES module", false],
  ] as const)("%s with type %s is loaded as Next loads it", (config, type, text, how, resolvesWithout) => {
    expect(configImport(app(config, type, text))).toEqual({ how, resolves: true });
    expect(configImport(app(config, type, text, {}))).toEqual({ how, resolves: resolvesWithout });
  });

  it("doesn't resolve to a file that isn't there, or through a map without the entry", () => {
    for (const config of ["next.config.ts", "next.config.mjs"]) {
      expect(configImport(app(config, undefined, ESM, { exports: EXPORTS }, [])).resolves, config).toBe(false);
      expect(configImport(app(config, undefined, ESM, { exports: { "./mount": "./mount.tsx" } })).resolves, config).toBe(false);
    }
  });

  it("isn't helped by the NODE_PATH pnpm's bins set, which the app's config doesn't have", () => {
    const config = app("next.config.ts", undefined, ESM);
    const elsewhere = path.join(path.dirname(config), "node_modules");
    const without = app("next.config.ts", undefined, ESM, {}, []);
    vi.stubEnv("NODE_PATH", elsewhere);
    expect(configImport(without).resolves).toBe(false);
  });
});
