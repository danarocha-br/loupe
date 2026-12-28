import { mkdirSync, mkdtempSync, realpathSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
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

  /** The config moved to a folder beside the app's, with a link left in its place, as a config shared by several apps is. */
  function linked(file: string, type?: string): { link: string; real: string } {
    const shared = mkdtempSync(path.join(tmpdir(), "loupe-shared-"));
    temps.push(shared);
    const real = path.join(realpathSync(shared), path.basename(file));
    renameSync(file, real);
    symlinkSync(real, file);
    writeFileSync(path.join(shared, "package.json"), JSON.stringify({ name: "shared", type }));
    return { link: file, real };
  }

  // Next runs the TypeScript it compiles as a file of the app's folder, and Node loads the others as the real file.
  it("is looked for from the link's folder for a next.config.ts, and from the real file's for the others", () => {
    expect(configImport(linked(app("next.config.ts", undefined, ESM)).link)).toEqual({ how: "CommonJS", resolves: true });
    for (const [config, type, text, how] of [
      ["next.config.mts", undefined, ESM, "an ES module"],
      ["next.config.mjs", undefined, ESM, "an ES module"],
      ["next.config.js", "module", ESM, "an ES module"],
      ["next.config.js", undefined, CJS, "CommonJS"],
    ] as const) {
      const { link, real } = linked(app(config, type, text), type);
      expect(configImport(link), config).toEqual({ how, resolves: false, linkedTo: real });
    }
  });

  it("resolves through a link to a file under the app, and doesn't blame a link for a layer that isn't there", () => {
    for (const files of [["next.js"], []]) {
      const config = app("next.config.mjs", undefined, ESM, { exports: EXPORTS }, files);
      const real = path.join(path.dirname(config), "config/next.mjs");
      mkdirSync(path.dirname(real));
      renameSync(config, real);
      symlinkSync("config/next.mjs", config);
      expect(configImport(config)).toEqual({ how: "an ES module", resolves: files.length > 0 });
    }
  });

  it("reads a linked .js by the type of the package its real file is in", () => {
    const { link, real } = linked(app("next.config.js", "commonjs", ESM), "module");
    expect(configImport(link)).toEqual({ how: "an ES module", resolves: false, linkedTo: real });
    const deep = app("next.config.js", "commonjs", ESM);
    mkdirSync(path.join(path.dirname(real), "configs"));
    const inside = path.join(path.dirname(real), "configs/next.config.js");
    renameSync(deep, inside);
    symlinkSync(inside, deep);
    expect(configImport(deep).how).toBe("an ES module");
  });
});
