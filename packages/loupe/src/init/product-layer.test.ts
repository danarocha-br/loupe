import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { adapterModule, plan } from "../generate/plan.js";
import type { ModuleMeta } from "../meta/types.js";
import { IN_PACKAGE } from "../layer-place.js";
import { appFolderFiles, INSTALLED_LATE, MISSING_LOUPE, productLayerFiles } from "./product-layer.js";
import { touchPoints } from "./touch-points/list.js";

const files = productLayerFiles({
  version: "0.1.1",
  designSystem: "@repo/design-system",
  workspaceProtocol: "workspace:*",
  react: "19.2.4",
  next: "16.3.6",
});
const pkg = JSON.parse(files.get("package.json") ?? "");

const temps: string[] = [];
afterAll(() => {
  for (const dir of temps) rmSync(dir, { recursive: true, force: true });
});

/** "broken" lacks a dependency of its own, and "unbuilt" the file it exports. */
type Stub = "installed" | "missing" | "broken" | "unbuilt";

/** An app that links the layer, as a package manager leaves it; `loupe` is what it finds of Loupe. */
function app(loupe: Stub): string {
  const root = mkdtempSync(path.join(tmpdir(), "loupe-layer-"));
  temps.push(root);
  const write = (file: string, text: string) => {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    writeFileSync(path.join(root, file), text);
  };
  for (const [file, text] of files) write(`packages/loupe/${file}`, text);
  write("apps/web/package.json", "{}");
  mkdirSync(path.join(root, "node_modules/@repo"), { recursive: true });
  symlinkSync(path.join(root, "packages/loupe"), path.join(root, "node_modules/@repo/loupe"));
  if (loupe !== "missing") {
    write("node_modules/@danarocha/loupe/package.json", JSON.stringify({ exports: { "./next": "./next.cjs", "./package.json": "./package.json" } }));
  }
  if (loupe === "installed" || loupe === "broken") {
    write(
      "node_modules/@danarocha/loupe/next.cjs",
      loupe === "broken"
        ? 'require("a-dependency-that-is-gone");'
        : "exports.withLoupe = (config, options) => async (phase, context) => ({ loupe: true, config, options, phase, context });",
    );
  }
  return path.join(root, "apps/web");
}

/** Runs `code` as the app's config would, with `withLoupe` in scope, and returns what it logged as JSON. */
function run(cwd: string, code: string, as: "commonjs" | "module" = "commonjs") {
  const imported = as === "module" ? 'import { withLoupe } from "@repo/loupe/next";' : 'const { withLoupe } = require("@repo/loupe/next");';
  const body = `${imported}\n(async () => { ${code} })().catch((e) => { console.error(e); process.exit(1); });`;
  // `pnpm exec` sets NODE_PATH, which would find this repo's own Loupe once it is built.
  const { NODE_PATH: _, ...env } = process.env;
  const { status, stdout, stderr } = spawnSync(process.execPath, [`--input-type=${as}`, "-e", body], { cwd, env, encoding: "utf8" });
  return { status, stderr, value: status === 0 && stdout !== "" ? JSON.parse(stdout) : undefined };
}

const DEV = "phase-development-server";
const literal = (text: string) => text.replace(/[\\^$.*+?()[\]{}|]/g, "\\$&");
/** A path ending in `file`, written with the system's separators. */
const ending = (file: string) => expect.stringMatching(new RegExp(`${literal(path.join(path.sep, file))}$`));
/** An absolute path ending in `file`. */
const absolute = (file: string) =>
  expect.stringMatching(new RegExp(`^${literal(path.parse(tmpdir()).root)}.*${literal(path.join(path.sep, file))}$`));
const OTHERS = ["phase-production-build", "phase-production-server", "phase-export", "phase-test", "phase-info"];

describe("the Product layer's package.json", () => {
  it("has Loupe as a devDependency at the exact version, and only next as a peer", () => {
    expect(pkg.devDependencies).toEqual({ "@danarocha/loupe": "0.1.1" });
    expect(pkg.peerDependencies).toEqual({ next: "16.3.6" });
    expect(pkg.dependencies).toEqual({ "@repo/design-system": "workspace:*", react: "19.2.4" });
  });

  it("exports a file the layer has for every entry but the Adapters', which generate writes", () => {
    const targets = Object.entries(pkg.exports as Record<string, string | { types: string; default: string }>)
      .filter(([entry]) => !entry.includes("*"))
      .flatMap(([, target]) => (typeof target === "string" ? [target] : [target.types, target.default]));
    expect(targets.length).toBeGreaterThan(0);
    for (const target of targets) expect(files.has(target.slice(2)), target).toBe(true);
  });

  /** The file the map gives `specifier`, as Node picks it: the longest key that matches. */
  const exported = (specifier: string): string | undefined => {
    const entry = `.${specifier.slice("@repo/loupe".length)}`;
    const [key] = Object.keys(pkg.exports)
      .filter((k) => k === entry || (k.includes("*") && entry.startsWith(k.split("*")[0] ?? "") && entry.endsWith(k.split("*")[1] ?? "")))
      .sort((a, b) => b.length - a.length);
    if (key === undefined) return undefined;
    const target = pkg.exports[key];
    const matched = entry.slice(key.indexOf("*"), entry.length - (key.length - key.indexOf("*") - 1));
    return (target.default ?? target).replace("*", matched);
  };

  it("covers what the app and next.js import from the layer", () => {
    const context = { place: IN_PACKAGE, app: { dir: "apps/web", nextConfig: null, rootLayout: null }, formatterConfig: null, version: "0.1.1", workspaceProtocol: "*" };
    const byHand = touchPoints(context).flatMap((t) => t.applyByHand(undefined)).join("\n");
    const imports = [...`${byHand}\n${files.get("next.js")}`.matchAll(/"(@repo\/loupe\/[^"]+)"/g)].map(([, s]) => s as string);
    expect(new Set(imports)).toEqual(new Set(["@repo/loupe/next", "@repo/loupe/mount", "@repo/loupe/mount-off"]));
    for (const specifier of imports) expect(files.has(exported(specifier)?.slice(2) ?? ""), specifier).toBe(true);
  });

  it("covers every Adapter adapt-list.json names, whose component is in a .tsx file or a .ts one", () => {
    const module = (source: string): ModuleMeta => ({
      source,
      client: true,
      exports: { Chip: { kind: "component", shape: "function", props: { tone: { editable: true } } } },
    }) as unknown as ModuleMeta;
    const { files: generated } = plan({
      modules: ["packages/ds/src/a.tsx", "packages/ds/src/b.ts", "packages/ds/src/deep/c.ts", "apps/web/components/d.tsx"].map(module),
      designSystem: { root: "packages/ds", components: "packages/ds/src", packageName: "@repo/ds" },
      app: { root: "apps/web" },
      outDir: "packages/loupe",
      specifier: "@repo/loupe",
    } as unknown as Parameters<typeof plan>[0]);
    const { modules } = JSON.parse(generated.get("adapt-list.json") ?? "") as { modules: Record<string, { adapter: string }> };
    const adapters = Object.values(modules).map((m) => m.adapter);
    expect(adapters).toHaveLength(4);
    for (const adapter of adapters) expect(generated.has(exported(adapter)?.slice(2) ?? ""), adapter).toBe(true);
    // And an Adapter imports nothing from the layer itself.
    expect(adapterModule(module("packages/ds/src/a.tsx"), ["Chip"], "@repo/ds/a")).not.toContain("@repo/loupe");
  });
});

describe("the Product layer's next.js", () => {
  it("returns the app's config as it is in every phase but next dev, with Loupe missing or there", () => {
    for (const loupe of ["missing", "installed"] as const) {
      const cwd = app(loupe);
      const { value, stderr } = run(
        cwd,
        `const config = { a: 1 }; const out = [];
         for (const phase of ${JSON.stringify(OTHERS)}) {
           out.push((await withLoupe(config)(phase)) === config);
           out.push(await withLoupe((p, c) => ({ p, c }))(phase, "context"));
         }
         console.log(JSON.stringify([out, Object.keys(require.cache).some((f) => f.includes("danarocha"))]));`,
      );
      expect(value, stderr).toEqual([OTHERS.flatMap((p) => [true, { p, c: "context" }]), false]);
      expect(stderr).toBe("");
    }
  });

  it("hands the config to Loupe under next dev, with the layer's adapt-list.json", () => {
    const { value, stderr } = run(app("installed"), `console.log(JSON.stringify(await withLoupe({ a: 1 })("${DEV}", "context")))`);
    expect(value, stderr).toMatchObject({ loupe: true, config: { a: 1 }, phase: DEV, context: "context" });
    expect(value.options).toEqual({ adaptList: ending("packages/loupe/adapt-list.json") });
  });

  it("loads as an ES module too, by its name", () => {
    const { value, stderr } = run(app("missing"), `console.log(JSON.stringify(await withLoupe({ a: 1 })("phase-production-build")))`, "module");
    expect(value, stderr).toEqual({ a: 1 });
  });

  it("starts next dev without the Toolbar when Loupe is missing, and says so once", () => {
    const { value, stderr } = run(
      app("missing"),
      `const config = { a: 1, turbopack: { root: "/r", resolveAlias: { x: "y" } }, webpack: (c) => ({ ...c, own: true }) };
       const got = await withLoupe(() => config)("${DEV}");
       await withLoupe({})("${DEV}");
       const bundled = got.webpack({ resolve: { alias: { z: "z" } } }, {});
       const plain = (await withLoupe({ webpack: null })("${DEV}")).webpack({ resolve: {} }, {});
       console.log(JSON.stringify([got, bundled, plain]));`,
    );
    const [got, bundled, plain] = value;
    expect(stderr).toBe(`${MISSING_LOUPE}\n`);
    expect(got).toMatchObject({ a: 1, turbopack: { root: "/r", resolveAlias: { x: "y", "@danarocha/loupe/mount": "@repo/loupe/mount-off" } } });
    const off = ending("packages/loupe/mount-off.tsx");
    expect(bundled).toEqual({ own: true, resolve: { alias: { z: "z", "@danarocha/loupe/mount": off } } });
    expect(plain).toEqual({ resolve: { alias: { "@danarocha/loupe/mount": off } } });
  });

  // Next installs a missing TypeScript itself, and Loupe with it, between two loads of the config in one process.
  it("stays without the Toolbar when Loupe is installed after the first load, and says once to restart next dev", () => {
    const cwd = app("missing");
    const { value, stderr } = run(
      cwd,
      `const fs = require("node:fs");
       const load = async () => (await withLoupe({ a: 1 })("${DEV}")).turbopack.resolveAlias;
       const got = [await load()];
       const loupe = ${JSON.stringify(path.join(cwd, "../../node_modules/@danarocha/loupe"))};
       fs.mkdirSync(loupe, { recursive: true });
       fs.writeFileSync(loupe + "/next.cjs", "exports.withLoupe = () => async () => ({ loupe: true });");
       fs.writeFileSync(loupe + "/package.json", JSON.stringify({ exports: { "./next": "./next.cjs", "./package.json": "./package.json" } }));
       got.push(await load(), await load());
       console.log(JSON.stringify(got));`,
    );
    const off = { "@danarocha/loupe/mount": "@repo/loupe/mount-off" };
    expect(value, stderr).toEqual([off, off, off]);
    expect(stderr).toBe(`${MISSING_LOUPE}\n${INSTALLED_LATE}\n`);
    // The next process has it.
    expect(run(cwd, `console.log(JSON.stringify(await withLoupe({})("${DEV}")))`).value).toEqual({ loupe: true });
  });

  it("puts the empty mount ahead of the app's own aliases when its webpack hook returns an array of them", () => {
    const own = [{ name: "@app/data", alias: "/workspace/data.ts" }];
    const { value, stderr } = run(
      app("missing"),
      `const webpack = (c) => ({ ...c, resolve: { alias: ${JSON.stringify(own)} } });
       console.log(JSON.stringify((await withLoupe({ webpack })("${DEV}")).webpack({ resolve: {} }, {}).resolve.alias));`,
    );
    expect(value, stderr).toEqual([{ name: "@danarocha/loupe/mount", alias: ending("packages/loupe/mount-off.tsx") }, ...own]);
  });

  it.each([
    ["broken", "'a-dependency-that-is-gone'"],
    ["unbuilt", "next.cjs"],
  ] as const)("still throws under next dev when Loupe is there and %s", (loupe, missing) => {
    const { status, stderr } = run(app(loupe), `await withLoupe({})("${DEV}")`);
    expect(status).toBe(1);
    expect(stderr).toMatch(/Cannot find module/);
    expect(stderr).toContain(missing);
    expect(stderr).not.toContain(MISSING_LOUPE);
  });
});

describe("a single app's folder", () => {
  const folder = appFolderFiles();

  /** The app at the root, with the folder in it and `config` as its Next config; `loupe` is what it finds of Loupe. */
  function single(loupe: "installed" | "missing", config: string, text: string, type?: string): string {
    const root = mkdtempSync(path.join(tmpdir(), "loupe-folder-"));
    temps.push(root);
    const write = (file: string, content: string) => {
      mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
      writeFileSync(path.join(root, file), content);
    };
    write("package.json", JSON.stringify({ name: "shop", type }));
    write(config, text);
    for (const [file, content] of folder) write(`loupe/${file}`, content);
    if (loupe === "installed") {
      write("node_modules/@danarocha/loupe/package.json", JSON.stringify({ exports: { "./next": "./next.cjs", "./package.json": "./package.json" } }));
      write(
        "node_modules/@danarocha/loupe/next.cjs",
        "exports.withLoupe = (config, options) => async () => ({ ...config, options, turbopack: { ...config.turbopack, rules: { loupe: true } } });",
      );
    }
    return root;
  }

  /** The config file loaded as Next loads it, called at `phase`, then `code` run on what it gives, `got`. */
  function load(root: string, config: string, phase: string, code: string) {
    const body = `(async () => {
      const loaded = await import(${JSON.stringify(`./${config}`)});
      const got = await (loaded.default ?? loaded)(${JSON.stringify(phase)});
      ${code}
    })().catch((e) => { console.error(e); process.exit(1); });`;
    const { NODE_PATH: _, ...env } = process.env;
    const { status, stdout, stderr } = spawnSync(process.execPath, ["-e", body], { cwd: root, env, encoding: "utf8" });
    return { stderr, value: status === 0 && stdout !== "" ? JSON.parse(stdout) : undefined };
  }

  const OWN = '{ a: 1, turbopack: { root: "/r", resolveAlias: { x: "y" } }, webpack: (c) => ({ ...c, own: true }) }';
  const ESM = `import { withLoupe } from "./loupe/next.cjs";\nexport default withLoupe(${OWN});\n`;
  const CJS = `const { withLoupe } = require("./loupe/next.cjs");\nmodule.exports = withLoupe(${OWN});\n`;
  const FLAVOURS = [
    ["next.config.mjs", undefined, ESM],
    ["next.config.mjs", "module", ESM],
    ["next.config.js", "module", ESM],
    ["next.config.js", undefined, CJS],
    ["next.config.js", "commonjs", CJS],
  ] as const;

  it("holds three files, none a package.json, which the app's own linter leaves alone", () => {
    expect([...folder.keys()].sort()).toEqual(["mount-off.tsx", "next.cjs", "next.d.cts"]);
    expect(folder.get("next.cjs")).toMatch(/^\/\* eslint-disable \*\/\n/);
    expect([...folder.values()].join("")).not.toContain("@repo/loupe");
  });

  it("has the workspace package's next.js for a body, but for its two aliases", () => {
    const body = (text: string | undefined) => (text ?? "").slice((text ?? "").indexOf("const path"));
    const inFolder = body(folder.get("next.cjs"))
      .replace("return withAdapters(await loupe.withLoupe(config, { adaptList: path.join(__dirname, \"adapt-list.json\") })(phase, context));", "return loupe.withLoupe(config, { adaptList: path.join(__dirname, \"adapt-list.json\") })(phase, context);")
      .replace('"./loupe/mount-off.tsx"', '"@repo/loupe/mount-off"');
    const [shared, own] = inFolder.split("\n/** The config, with the name the app's call sites");
    expect(own).toContain("function withAdapters(app)");
    expect(shared?.trimEnd()).toBe(body(files.get("next.js")).trimEnd());
  });

  it.each(FLAVOURS)("loads from %s with type %s, and sets up the folder's alias in both bundlers under next dev", (config, type, text) => {
    const root = single("installed", config, text, type);
    const { value, stderr } = load(
      root,
      config,
      DEV,
      `const object = got.webpack({ resolve: { alias: { z: "z" } } }, {});
       const array = got.webpack({ resolve: { alias: [{ name: "z", alias: "z" }] } }, {});
       console.log(JSON.stringify([got, object, array]));`,
    );
    expect(value, stderr).toBeDefined();
    const [got, object, array] = value;
    const dir = absolute("loupe");
    expect(got).toMatchObject({ a: 1, options: { adaptList: ending("loupe/adapt-list.json") } });
    // Turbopack takes a target in the app only as a path from the app's folder.
    expect(got.turbopack).toEqual({ root: "/r", resolveAlias: { x: "y", "#loupe/*": "./loupe/*" }, rules: { loupe: true } });
    expect(object).toEqual({ own: true, resolve: { alias: { z: "z", "#loupe": dir } } });
    expect(array).toEqual({ own: true, resolve: { alias: [{ name: "#loupe", alias: dir }, { name: "z", alias: "z" }] } });
  });

  it.each(FLAVOURS)("starts next dev from %s with type %s with an empty mount when Loupe is missing", (config, type, text) => {
    const { value, stderr } = load(single("missing", config, text, type), config, DEV, "console.log(JSON.stringify([got, got.webpack({ resolve: {} }, {})]));");
    expect(stderr).toBe(`${MISSING_LOUPE}\n`);
    expect(value[0].turbopack).toEqual({ root: "/r", resolveAlias: { x: "y", "@danarocha/loupe/mount": "./loupe/mount-off.tsx" } });
    expect(value[1]).toEqual({ own: true, resolve: { alias: { "@danarocha/loupe/mount": absolute("loupe/mount-off.tsx") } } });
  });

  it("gives the app's config as it is in every other phase", () => {
    for (const phase of OTHERS) {
      const { value, stderr } = load(single("installed", "next.config.mjs", ESM), "next.config.mjs", phase, "console.log(JSON.stringify(got));");
      expect(value, stderr).toEqual({ a: 1, turbopack: { root: "/r", resolveAlias: { x: "y" } } });
    }
  });
});
