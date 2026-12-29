import { symlinkSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { checkCompatibility } from "./check.js";
import {
  cvaRepo,
  type Files,
  installable,
  makeRepo,
  mjsConfigRepo,
  noBiomeRepo,
  noDesignSystemRepo,
  noWorkspaceRepo,
  radixRepo,
  rootAppRepo,
  severalAppsRepo,
  shadcnTemplateRepo,
  snapshot,
  srcLayoutRepo,
  jsonSavedWithBom,
  sourcesSavedWithBom,
} from "./repo.fixture.js";
import { detectSetup, type Setup, setupFiles } from "./setup.js";

/** The Setup of a repo that needs no choice. */
function setupOf(repo: Files, files: Files = {}): Setup {
  const found = detectSetup(makeRepo(files, repo));
  if (!("setup" in found)) throw new Error(found.refused);
  return found.setup;
}

describe("the Setup of the repo Loupe supports today", () => {
  it("names the root, the workspace, the formatter config, the app and the design system", () => {
    const root = makeRepo({}, installable);
    expect(detectSetup(root)).toEqual({
      setup: {
        root,
        workspace: { kind: "pnpm", patterns: ["apps/*", "packages/*"] },
        packageManager: {
          name: "pnpm",
          field: null,
          signs: [
            { file: "pnpm-lock.yaml", name: "pnpm" },
            { file: "pnpm-workspace.yaml", name: "pnpm" },
          ],
        },
        formatterConfig: "biome.jsonc",
        app: {
          dir: "apps/web",
          next: { version: "16.3.6", react: "19.3.0-canary-cbb046ab-20260731" },
          routers: { app: true, pages: false },
          dev: { script: "dev", runtime: "node", webpack: false },
          babelConfig: null,
          reactCompiler: false,
          tsconfig: "apps/web/tsconfig.json",
          declares: { next: "16.3.6", react: "19.2.4" },
          workspaceProtocol: "workspace:*",
          nextConfig: "apps/web/next.config.ts",
          rootLayout: "apps/web/app/layout.tsx",
        },
        designSystem: {
          dir: "packages/design-system",
          name: "@repo/design-system",
          kind: "shadcn",
          builtOn: "base-ui",
          tsconfig: "packages/design-system/tsconfig.json",
          components: "packages/design-system/components",
          strayAlias: null,
        },
        uncounted: [],
      },
    });
  });

  it("is the same from any folder of the repo, and writes nothing", () => {
    const root = makeRepo({}, installable);
    const before = snapshot(root);
    expect(detectSetup(join(root, "apps/web/app"))).toEqual(detectSetup(root));
    expect(detectSetup(join(root, "packages/design-system"))).toEqual(detectSetup(root));
    expect(snapshot(root)).toEqual(before);
  });

  it("is plain data: it survives JSON", () => {
    const found = detectSetup(makeRepo({ "apps/web/next.config.ts": null, "biome.jsonc": null }, installable));
    expect(JSON.parse(JSON.stringify(found))).toStrictEqual(found);
  });

  it("names what the app's dev server runs with", () => {
    const { app } = setupOf(installable, {
      "apps/web/package.json": {
        name: "web",
        scripts: { dev: "pnpm dev:next", "dev:next": "bun --bun next dev --webpack" },
        dependencies: { "@repo/design-system": "workspace:*", next: "16.3.6" },
      },
      "apps/web/.babelrc": "{}\n",
      "apps/web/next.config.ts": "export default { reactCompiler: true };\n",
      "apps/web/pages/index.tsx": "",
    });
    expect(app).toMatchObject({
      dev: { script: "dev:next", runtime: "bun", webpack: true },
      babelConfig: "apps/web/.babelrc",
      reactCompiler: true,
      routers: { app: true, pages: true },
    });
  });

  it("has no Next.js version for an app that isn't installed, and no React for a Next.js that bundles none", () => {
    expect(setupOf(installable, { "apps/web/node_modules/next/package.json": null }).app.next).toBeNull();
    const noReact = { "apps/web/node_modules/next/dist/compiled/react/cjs/react.development.js": null };
    expect(setupOf(installable, noReact).app.next).toEqual({ version: "16.3.6", react: null });
  });
});

describe("the Setup of a repo whose JSON files are saved with a byte order mark", () => {
  // Every package.json, components.json and tsconfig.json, and the Biome config: Node, pnpm, shadcn and TypeScript read them so.
  const repos = { "the supported repo": installable, "shadcn's template": shadcnTemplateRepo, "one app with no workspace": noWorkspaceRepo };
  for (const [name, repo] of Object.entries(repos)) {
    it(`is the Setup of the same repo without one: ${name}`, () => {
      const plain = makeRepo({}, repo);
      const marked = makeRepo({}, jsonSavedWithBom(repo));
      const found = detectSetup(marked);
      expect("setup" in found && found.setup.app.declares.next).toBeTruthy();
      // The two roots as JSON writes them, so a Windows path's backslashes are found too.
      const inJson = (root: string) => JSON.stringify(root).slice(1, -1);
      expect(JSON.stringify(found).replaceAll(inJson(marked), inJson(plain))).toBe(JSON.stringify(detectSetup(plain)));
    });
  }

  it("names the package manager the root's packageManager field names", () => {
    const found = detectSetup(makeRepo({}, jsonSavedWithBom(shadcnTemplateRepo)));
    expect("setup" in found && found.setup.packageManager).toMatchObject({ name: "pnpm", field: "pnpm@11.25.0" });
  });
});

describe("the Setup of a repo whose workspace file, Next config and root layout are saved with a byte order mark", () => {
  const compiled = { ...installable, "apps/web/next.config.ts": "export default { reactCompiler: true };\n" };
  const repos = {
    "the supported repo": installable,
    "shadcn's template": shadcnTemplateRepo,
    "a next.config.mjs": mjsConfigRepo,
    "a layout under src/app": srcLayoutRepo,
    "the React Compiler": compiled,
  };
  for (const [name, repo] of Object.entries(repos)) {
    it(`is the Setup of the same repo without one: ${name}`, () => {
      const plain = makeRepo({}, repo);
      const marked = makeRepo({}, sourcesSavedWithBom(repo));
      const found = detectSetup(marked);
      expect("setup" in found && found.setup.app.nextConfig).toBeTruthy();
      expect("setup" in found && found.setup.app.rootLayout).toBeTruthy();
      expect("setup" in found && found.setup.app.reactCompiler).toBe(repo === compiled);
      const inJson = (root: string) => JSON.stringify(root).slice(1, -1);
      expect(JSON.stringify(found).replaceAll(inJson(marked), inJson(plain))).toBe(JSON.stringify(detectSetup(plain)));
    });
  }
});

describe("the Setup of other repos", () => {
  it("finds shadcn's monorepo template's components through the package's exports", () => {
    expect(setupOf(shadcnTemplateRepo).designSystem).toEqual({
      dir: "packages/ui",
      name: "@workspace/ui",
      kind: "shadcn",
      builtOn: "base-ui",
      tsconfig: "packages/ui/tsconfig.json",
      components: "packages/ui/src/components",
      strayAlias: null,
    });
  });

  it("finds a cva design system's components without a components.json", () => {
    expect(setupOf(cvaRepo).designSystem).toMatchObject({
      dir: "packages/design-system",
      kind: "cva",
      builtOn: "base-ui",
      components: "packages/design-system/components",
      strayAlias: null,
    });
  });

  it("says a shadcn design system is built on Radix", () => {
    expect(setupOf(radixRepo).designSystem).toMatchObject({ kind: "shadcn", builtOn: "radix" });
    const neither = { "packages/design-system/package.json": { name: "@repo/design-system" } };
    expect(setupOf(installable, neither).designSystem?.builtOn).toBe("neither");
  });

  it("names a next.config.mjs", () => {
    expect(setupOf(mjsConfigRepo).app.nextConfig).toBe("apps/web/next.config.mjs");
  });

  it("names a root layout under src/app", () => {
    expect(setupOf(srcLayoutRepo).app).toMatchObject({
      rootLayout: "apps/web/src/app/layout.tsx",
      routers: { app: true, pages: false },
    });
  });

  it("has no root layout when app is there without one, though src/app still holds the old one", () => {
    // Next.js ignores `src/app` once there is an `app` at the app's root.
    const moving = { "apps/web/app/layout.tsx": null, "apps/web/src/app/layout.tsx": "export default function Layout() {}\n" };
    expect(setupOf(installable, moving).app.rootLayout).toBeNull();
  });

  it("has no formatter config without a Biome file, and biome.json when that is the one", () => {
    expect(setupOf(noBiomeRepo).formatterConfig).toBeNull();
    expect(setupOf(noBiomeRepo, { "biome.json": "{}\n" }).formatterConfig).toBe("biome.json");
  });

  it("names none of the files an app doesn't have", () => {
    const bare = { "apps/web/next.config.ts": null, "apps/web/app/layout.tsx": null, "apps/web/tsconfig.json": null };
    expect(setupOf(installable, bare).app).toMatchObject({ nextConfig: null, rootLayout: null, tsconfig: null });
    expect(setupOf(installable, { "packages/design-system/tsconfig.json": null }).designSystem?.tsconfig).toBeNull();
  });

  it("takes one app with no workspace as the whole repo", () => {
    const root = makeRepo({}, noWorkspaceRepo);
    const found = detectSetup(join(root, "app"));
    expect(found).toMatchObject({
      setup: {
        root,
        workspace: { kind: "none", patterns: [] },
        app: { dir: ".", tsconfig: "tsconfig.json", nextConfig: "next.config.ts", rootLayout: "app/layout.tsx" },
        // Its own components: found as in a workspace, though the check refuses the repo for having none.
        designSystem: { dir: "components/ui", name: null, components: "components/ui" },
      },
    });
    expect(detectSetup(root, { app: "." })).toEqual(found);
  });

  it("has no design system for an app that depends on none and has no components of its own", () => {
    expect(setupOf(noDesignSystemRepo).designSystem).toBeNull();
  });

  it("says which package manager it detected, a fact beside the workspace's kind and not read from it", () => {
    expect(setupOf(shadcnTemplateRepo).packageManager).toMatchObject({ name: "pnpm", field: "pnpm@11.25.0" });
    const stray = setupOf(installable, { "package-lock.json": "{}" });
    expect(stray.workspace.kind).toBe("pnpm");
    expect(stray.packageManager).toEqual({
      name: null,
      field: null,
      signs: [
        { file: "pnpm-lock.yaml", name: "pnpm" },
        { file: "pnpm-workspace.yaml", name: "pnpm" },
        { file: "package-lock.json", name: "npm" },
      ],
    });
    // `workspaces` in package.json beside pnpm's lockfile: the workspace is read as npm's, the lockfile says pnpm.
    const npm = setupOf(installable, { "pnpm-workspace.yaml": null, "package.json": { name: "root", workspaces: ["apps/*", "packages/*"] } });
    expect(npm.workspace.kind).toBe("npm");
    expect(npm.packageManager.name).toBe("pnpm");
  });

  it("reads an npm, yarn or bun workspace from the root package.json", () => {
    const npm: Files = { "pnpm-workspace.yaml": null, "package.json": { name: "root", workspaces: ["apps/*", "packages/*"] } };
    expect(setupOf(installable, npm).workspace).toEqual({ kind: "npm", patterns: ["apps/*", "packages/*"] });
    expect(setupOf(installable, { ...npm, "yarn.lock": "" }).workspace.kind).toBe("yarn");
    expect(setupOf(installable, { ...npm, "bun.lock": "" }).workspace.kind).toBe("bun");
  });
});

describe("the root", () => {
  it("is the pnpm workspace, even from an app whose own package.json declares workspaces", () => {
    const root = makeRepo(
      {
        "apps/web/package.json": {
          name: "web",
          workspaces: ["tools/*"],
          scripts: { dev: "next dev" },
          dependencies: { "@repo/design-system": "workspace:*", next: "16.3.6" },
        },
      },
      installable,
    );
    expect(detectSetup(join(root, "apps/web"))).toMatchObject({ setup: { root, app: { dir: "apps/web" } } });
  });

  it("is the one the caller gives, read from the folder the command runs in", () => {
    const root = makeRepo({}, installable);
    expect(detectSetup(join(root, "apps/web"), { root: "../.." })).toEqual(detectSetup(root));
  });

  it("throws when there is none to find", () => {
    const dir = makeRepo({ "package.json": { name: "shop", dependencies: { next: "16.3.6" } }, "app/page.tsx": "" }, {});
    expect(() => detectSetup(dir)).toThrow(/No git repository above/);
  });
});

describe("what the app's package.json declares", () => {
  const app = (dependencies: Record<string, unknown>, devDependencies: Record<string, unknown> = {}) =>
    setupOf(installable, { "apps/web/package.json": { name: "web", dependencies, devDependencies } }).app;
  const ds = { "@repo/design-system": "workspace:^" };

  it("is the next and react ranges as written, from either list, else none", () => {
    expect(app({ ...ds, next: "catalog:" }, { react: "^19.0.0" }).declares).toEqual({ next: "catalog:", react: "^19.0.0" });
    expect(app({ ...ds, next: "16.3.6", react: 19 }).declares).toEqual({ next: "16.3.6", react: null });
  });

  it("is the workspace: range it uses most, the first in order on a tie, and none when it uses none", () => {
    const next = "16.3.6";
    expect(app({ ...ds, a: "workspace:*", b: "workspace:^", next }).workspaceProtocol).toBe("workspace:^");
    expect(app({ ...ds, a: "workspace:*", next }).workspaceProtocol).toBe("workspace:*");
    expect(app({ ...ds, next }).workspaceProtocol).toBe("workspace:^");
    expect(app({ "@repo/design-system": "*", next }).workspaceProtocol).toBeNull();
  });
});

describe("the Setup's files alone", () => {
  it("names the root's formatter config and, with an app, its files, however the folder is written", () => {
    const root = makeRepo({}, installable);
    const files = {
      formatterConfig: "biome.jsonc",
      app: { dir: "apps/web", nextConfig: "apps/web/next.config.ts", rootLayout: "apps/web/app/layout.tsx" },
    };
    for (const app of ["apps/web", "./apps/web/", join(root, "apps/web")]) expect(setupFiles(root, app)).toEqual(files);
    expect(setupFiles(root)).toEqual({ formatterConfig: "biome.jsonc" });
  });

  it("names them for a folder that is no longer a Next.js app, which detection refuses", () => {
    const root = makeRepo({ "apps/web/package.json": { name: "web" } }, installable);
    expect(detectSetup(root, { app: "apps/web" })).toMatchObject({ refused: expect.any(String) });
    expect(setupFiles(root, "apps/web").app).toEqual({
      dir: "apps/web",
      nextConfig: "apps/web/next.config.ts",
      rootLayout: "apps/web/app/layout.tsx",
    });
  });

  it("names a root app's files without a leading ./", () => {
    expect(setupFiles(makeRepo({}, rootAppRepo), ".").app).toEqual({
      dir: ".",
      nextConfig: "next.config.ts",
      rootLayout: "app/layout.tsx",
    });
  });
});

describe("a package.json that isn't the shape Loupe expects", () => {
  it("reads a dev script that isn't a string as no next dev", () => {
    for (const scripts of [{ dev: ["next dev"] }, { dev: 1 }, null]) {
      const pkg = { name: "web", scripts, dependencies: { "@repo/design-system": "workspace:*", next: "16.3.6" } };
      expect(setupOf(installable, { "apps/web/package.json": pkg }).app.dev).toBeNull();
    }
  });

  it("reads workspaces.packages that isn't a list as no packages", () => {
    const root = makeRepo(
      { "pnpm-workspace.yaml": null, "package.json": { name: "root", workspaces: { packages: "apps/*" } } },
      installable,
    );
    expect(detectSetup(root)).toEqual({ refused: "No Next.js app found in this workspace.", root });
  });
});

describe("several apps", () => {
  it("lists them with what each imports, and chooses none", () => {
    const root = makeRepo({}, severalAppsRepo);
    expect(detectSetup(root)).toEqual({
      refused: "Several App Router apps; pass the app to check.",
      root,
      several: {
        of: "app",
        router: "app",
        candidates: [
          { dir: "apps/admin", designSystems: ["@repo/design-system"], importing: 0 },
          { dir: "apps/web", designSystems: ["@repo/design-system"], importing: 1 },
        ],
      },
    });
  });

  it("lists them all the same when a source file of one can't be read", () => {
    const root = makeRepo({}, severalAppsRepo);
    symlinkSync("nowhere.tsx", join(root, "apps/web/app/generated.tsx"));
    expect(detectSetup(root)).toMatchObject({
      refused: "Several App Router apps; pass the app to check.",
      several: { candidates: [{ dir: "apps/admin" }, { dir: "apps/web", importing: 1 }] },
    });
  });

  it("takes the app the caller names, by a path from the root or an absolute one", () => {
    const root = makeRepo({}, severalAppsRepo);
    expect(detectSetup(root, { app: "apps/admin" })).toMatchObject({
      setup: { app: { dir: "apps/admin", tsconfig: "apps/admin/tsconfig.json", nextConfig: null, rootLayout: null } },
    });
    expect(detectSetup(root, { app: "apps/admin/" })).toMatchObject({ setup: { app: { dir: "apps/admin" } } });
    expect(detectSetup(root, { app: join(root, "apps/web") })).toMatchObject({ setup: { app: { dir: "apps/web" } } });
  });

  it("takes the app the command runs in", () => {
    const root = makeRepo({}, severalAppsRepo);
    expect(detectSetup(join(root, "apps/admin/app"))).toMatchObject({ setup: { app: { dir: "apps/admin" } } });
  });

  it("refuses a folder that is no Next.js app, with no candidates to choose among", () => {
    const root = makeRepo({}, severalAppsRepo);
    expect(detectSetup(root, { app: "packages/design-system" })).toEqual({
      refused: "packages/design-system is not a Next.js app in this workspace.",
      root,
      named: "app",
    });
  });

  it("leaves a Pages Router app out while there is an App Router one", () => {
    const pages = {
      "apps/docs/package.json": { name: "docs", dependencies: { next: "16.3.6" } },
      "apps/docs/pages/index.tsx": "",
    };
    expect(setupOf(installable, pages).app.dir).toBe("apps/web");
    expect(detectSetup(makeRepo(pages, installable), { app: "apps/docs" })).toMatchObject({
      setup: { app: { dir: "apps/docs", routers: { app: false, pages: true } } },
    });
  });

  it("says they are Pages Router apps when none has the App Router", () => {
    const pages = {
      "apps/web/app/page.tsx": null,
      "apps/web/app/layout.tsx": null,
      "apps/web/pages/index.tsx": "",
      "apps/docs/package.json": { name: "docs", dependencies: { next: "16.3.6" } },
      "apps/docs/pages/index.tsx": "",
    };
    expect(detectSetup(makeRepo(pages, installable))).toMatchObject({
      refused: "Several Pages Router apps; pass the app to check.",
      several: { of: "app", router: "pages", candidates: [{ dir: "apps/docs" }, { dir: "apps/web" }] },
    });
  });

  it("refuses a repo with no Next.js app", () => {
    const root = makeRepo({ "apps/web/package.json": { name: "web" } }, installable);
    expect(detectSetup(root)).toEqual({ refused: "No Next.js app found in this workspace.", root });
  });
});

describe("several design systems", () => {
  const two: Files = {
    "apps/web/package.json": {
      name: "web",
      scripts: { dev: "next dev" },
      dependencies: { "@repo/design-system": "workspace:*", "@repo/kit": "workspace:*", next: "16.3.6" },
    },
    "packages/kit/package.json": { name: "@repo/kit", dependencies: { "class-variance-authority": "^0.7.1" } },
    "packages/kit/src/components/badge.tsx": "export function Badge() {}\n",
  };

  it("lists them once the app is settled, and chooses none", () => {
    const root = makeRepo(two, installable);
    expect(detectSetup(root)).toEqual({
      refused: "Several design systems; pass the one to check.",
      root,
      app: "apps/web",
      several: {
        of: "designSystem",
        candidates: [
          { dir: "packages/design-system", name: "@repo/design-system" },
          { dir: "packages/kit", name: "@repo/kit" },
        ],
      },
    });
  });

  it("takes the one the caller names, however the folder is written", () => {
    const root = makeRepo(two, installable);
    for (const designSystem of ["packages/kit/", "./packages/kit", join(root, "packages/kit")]) {
      expect(detectSetup(root, { designSystem })).toMatchObject({ setup: { designSystem: { dir: "packages/kit" } } });
    }
    expect(detectSetup(root, { designSystem: "packages/kit" })).toMatchObject({
      setup: { designSystem: { dir: "packages/kit", name: "@repo/kit", kind: "cva", components: "packages/kit/src/components" } },
    });
  });

  it("refuses a folder that is none of them", () => {
    const root = makeRepo(two, installable);
    expect(detectSetup(root, { designSystem: "packages/ui" })).toEqual({
      refused: "packages/ui isn't a design system apps/web depends on.",
      root,
      app: "apps/web",
      named: "designSystem",
    });
  });

  it("leaves them out when the caller asks for the app alone", () => {
    const root = makeRepo(two, installable);
    expect(detectSetup(root, { appOnly: true })).toMatchObject({ setup: { app: { dir: "apps/web" }, designSystem: null } });
  });
});

describe("the components folder", () => {
  const ds = "packages/design-system";
  const components = (files: Files) => setupOf(installable, files).designSystem?.components;
  const moved = (to: string): Files => ({
    [`${ds}/components/ui/button.tsx`]: null,
    [`${ds}/${to}/button.tsx`]: "export function Button() {}\n",
  });

  // `generate` reads no stories, tests or specs, so a folder holding only those has no components for it.
  it.each(["button.stories.tsx", "button.test.tsx", "button.spec.tsx"])("is none for a folder that holds only %s", (file) => {
    const only: Files = {
      [`${ds}/components.json`]: {},
      [`${ds}/components/ui/button.tsx`]: null,
      [`${ds}/components/${file}`]: "export function Button() {}\n",
    };
    expect(components(only)).toBeNull();
  });

  it("goes on to the next folder when the first holds only stories", () => {
    expect(
      components({
        [`${ds}/components.json`]: {},
        [`${ds}/components/ui/button.tsx`]: null,
        [`${ds}/components/button.stories.tsx`]: "export function Button() {}\n",
        [`${ds}/src/components/button.tsx`]: "export function Button() {}\n",
      }),
    ).toBe(`${ds}/src/components`);
  });

  it("is the folder when a story sits beside a component", () => {
    expect(components({ [`${ds}/components/ui/button.stories.tsx`]: "export const story = {};\n" })).toBe(`${ds}/components`);
  });

  // `..ui` is a folder in the package; `..` alone would leave it.
  it("follows an alias to a folder whose name begins with two dots, inside the package", () => {
    const found = setupOf(installable, {
      ...moved("..ui"),
      [`${ds}/components.json`]: { aliases: { ui: "@/..ui" } },
    }).designSystem;
    expect(found).toMatchObject({ components: `${ds}/..ui`, strayAlias: null });
  });

  it("follows no alias that leads out of the package", () => {
    const found = setupOf(installable, {
      [`${ds}/components.json`]: { aliases: { ui: "@/../shared" } },
      "packages/shared/button.tsx": "export function Button() {}\n",
    }).designSystem;
    expect(found).toMatchObject({ components: `${ds}/components`, strayAlias: "@/../shared" });
  });

  it("follows the exports condition that leads to source", () => {
    expect(
      components({
        ...moved("src/components/ui"),
        [`${ds}/package.json`]: {
          name: "@repo/design-system",
          exports: { "./components/*": { types: "./dist/components/*.d.ts", default: "./src/components/*.tsx" } },
        },
        [`${ds}/dist/components/ui/button.d.ts`]: "export declare function Button(): void;\n",
      }),
    ).toBe(`${ds}/src/components`);
  });

  it("follows the longest exports pattern, as Node does", () => {
    expect(
      components({
        ...moved("primitives"),
        [`${ds}/components.json`]: { aliases: { ui: "@repo/design-system/ui" } },
        [`${ds}/package.json`]: {
          name: "@repo/design-system",
          exports: { "./*": "./src/*.tsx", "./ui/*": "./primitives/*.tsx" },
        },
      }),
    ).toBe(`${ds}/primitives`);
  });

  it("passes over a longer exports pattern whose ending the import hasn't", () => {
    expect(
      components({
        ...moved("src/components/ui"),
        [`${ds}/package.json`]: {
          name: "@repo/design-system",
          exports: { "./components/*.js": "./src/legacy/*.tsx", "./*": "./src/*.tsx" },
        },
      }),
    ).toBe(`${ds}/src/components`);
  });

  it("reads no exports pattern shorter than the one Node serves the import from", () => {
    // Out of components and src/components, which it falls back to.
    const exports = (served: string | null) => ({ "./components/*": served, "./*": "./lib/*.tsx" });
    const files = (served: string | null): Files => ({
      ...moved("lib/components/ui"),
      [`${ds}/package.json`]: { name: "@repo/design-system", exports: exports(served) },
    });
    // Node blocks the subpath, or serves it from a folder with no source: "./*" is never asked.
    expect(components(files(null))).toBeNull();
    expect(components(files("./dist/components/*.js"))).toBeNull();
  });

  it("reads an exports pattern that ends in an extension beside one that begins the same", () => {
    expect(
      components({
        ...moved("src/components/ui"),
        [`${ds}/package.json`]: {
          name: "@repo/design-system",
          exports: { "./components/*": "./dist/components/*.js", "./components/*.tsx": "./src/components/*.tsx" },
        },
      }),
    ).toBe(`${ds}/src/components`);
  });

  it("follows an exports pattern that ends in an extension when no other leads to source", () => {
    expect(
      components({
        ...moved("src/components/ui"),
        [`${ds}/package.json`]: {
          name: "@repo/design-system",
          exports: { "./components/*.js": "./src/components/*.tsx" },
        },
      }),
    ).toBe(`${ds}/src/components`);
  });

  it("follows an exports entry of the folder's own", () => {
    expect(
      components({
        ...moved("src"),
        [`${ds}/components.json`]: { aliases: { ui: "@repo/design-system" } },
        [`${ds}/package.json`]: { name: "@repo/design-system", exports: { ".": "./src/index.ts" } },
      }),
    ).toBe(`${ds}/src`);
  });

  it("follows the package's main entry, written as exports alone", () => {
    expect(
      components({
        ...moved("src"),
        [`${ds}/components.json`]: { aliases: { ui: "@repo/design-system" } },
        [`${ds}/package.json`]: { name: "@repo/design-system", exports: { types: "./dist/index.d.ts", default: "./src/index.ts" } },
      }),
    ).toBe(`${ds}/src`);
  });

  it("follows the package's tsconfig paths, comments and all", () => {
    expect(
      components({
        ...moved("src/components/ui"),
        [`${ds}/components.json`]: { aliases: { ui: "@/components/ui" } },
        [`${ds}/tsconfig.json`]: '{\n  // Source is under src.\n  "compilerOptions": { "paths": { "@/*": ["./src/*"] }, },\n}\n',
      }),
    ).toBe(`${ds}/src/components`);
  });

  // On Windows, TypeScript threw here where it was given the config's path with `\\`.
  it("reads the paths of a tsconfig with a syntax error, rather than failing on it", () => {
    expect(
      components({
        ...moved("src/components/ui"),
        [`${ds}/components.json`]: { aliases: { ui: "@/components/ui" } },
        [`${ds}/tsconfig.json`]: '{ "compilerOptions": { "paths": { "@/*": ["./src/*"] } } ',
      }),
    ).toBe(`${ds}/src/components`);
  });

  it("follows a paths entry for the alias itself, before any pattern", () => {
    const paths = (to: string) => ({ compilerOptions: { paths: { "@/components/ui": [to], "@/*": ["./*"] } } });
    const alias = { [`${ds}/components.json`]: { aliases: { ui: "@/components/ui" } } };
    // The entry names the folder, or a file in it.
    expect(components({ ...moved("src/primitives"), ...alias, [`${ds}/tsconfig.json`]: paths("./src/primitives") })).toBe(
      `${ds}/src/primitives`,
    );
    expect(
      components({
        ...moved("src/primitives"),
        ...alias,
        [`${ds}/src/primitives/index.ts`]: 'export * from "./button";\n',
        [`${ds}/tsconfig.json`]: paths("./src/primitives/index"),
      }),
    ).toBe(`${ds}/src/primitives`);
    // It comes before the pattern, where both lead to source.
    expect(
      components({
        ...alias,
        [`${ds}/src/primitives/button.tsx`]: "export function Button() {}\n",
        [`${ds}/tsconfig.json`]: paths("./src/primitives"),
      }),
    ).toBe(`${ds}/src/primitives`);
    // Or a file named as it is built: `index.js` for `index.ts`.
    expect(
      components({
        ...moved("src/primitives"),
        ...alias,
        [`${ds}/src/primitives/index.ts`]: 'export * from "./button";\n',
        [`${ds}/tsconfig.json`]: paths("./src/primitives/index.js"),
      }),
    ).toBe(`${ds}/src/primitives`);
  });

  it("goes on to the pattern its files match when the entry for the alias leads to no source", () => {
    expect(
      components({
        ...moved("src/components/ui"),
        [`${ds}/components.json`]: { aliases: { ui: "@/components/ui" } },
        [`${ds}/tsconfig.json`]: { compilerOptions: { paths: { "@/components/ui": ["./src/nowhere"], "@/*": ["./src/*"] } } },
      }),
    ).toBe(`${ds}/src/components`);
  });

  it("follows paths a tsconfig extends, from the config that declares them", () => {
    expect(
      components({
        ...moved("lib/ui"),
        [`${ds}/components.json`]: { aliases: { ui: "@ds/ui" } },
        [`${ds}/tsconfig.json`]: { extends: "../../tsconfig.base.json" },
        "tsconfig.base.json": { compilerOptions: { paths: { "@ds/*": ["./packages/design-system/lib/*"] } } },
      }),
    ).toBe(`${ds}/lib/ui`);
  });

  it("reads a bare alias from the tsconfig's baseUrl", () => {
    expect(
      components({
        ...moved("src/components/ui"),
        [`${ds}/components.json`]: { aliases: { ui: "components/ui" } },
        [`${ds}/tsconfig.json`]: { compilerOptions: { baseUrl: "./src" } },
      }),
    ).toBe(`${ds}/src/components`);
  });

  it("stops at a paths pattern that matches, as TypeScript does, without going on to baseUrl", () => {
    expect(
      components({
        ...moved("lib/components/ui"),
        [`${ds}/components.json`]: { aliases: { ui: "components/ui" } },
        [`${ds}/tsconfig.json`]: { compilerOptions: { baseUrl: "./lib", paths: { "components/*": ["./dist/*"] } } },
      }),
    ).toBeNull();
  });

  it("reads a relative alias, or an empty one, from no tsconfig", () => {
    const tsconfig = { compilerOptions: { baseUrl: ".", paths: { "*": ["./*"] } } };
    for (const ui of ["./lib/components/ui", "../design-system/lib/components/ui", ""]) {
      expect(
        components({ ...moved("lib/components/ui"), [`${ds}/components.json`]: { aliases: { ui } }, [`${ds}/tsconfig.json`]: tsconfig }),
      ).toBeNull();
    }
  });

  it("reads the alias as a path when a tsconfig's paths name no list of folders", () => {
    expect(
      components({
        [`${ds}/components.json`]: { aliases: { ui: "@/components/ui" } },
        [`${ds}/tsconfig.json`]: { compilerOptions: { paths: { "@/*": "./src/*" } } },
      }),
    ).toBe(`${ds}/components`);
  });

  it("reads the alias as a path when exports lead to no source", () => {
    expect(
      components({
        [`${ds}/package.json`]: {
          name: "@repo/design-system",
          exports: { "./components/*": "./dist/components/*.js" },
        },
        [`${ds}/dist/components/ui/button.js`]: "export function Button() {}\n",
      }),
    ).toBe(`${ds}/components`);
  });

  it("is the folder the alias names when that isn't components/ui", () => {
    expect(
      components({ ...moved("ui"), [`${ds}/components.json`]: { aliases: { ui: "@repo/design-system/ui" } } }),
    ).toBe(`${ds}/ui`);
  });

  // As Loupe 0.0.7 read it: an alias that leads to no source reads components, else src/components.
  it("falls back to components, else src/components, when the alias leads to no source", () => {
    expect(components({ [`${ds}/components.json`]: { aliases: { ui: "@repo/design-system/src/ui" } } })).toBe(`${ds}/components`);
    // `~` with no tsconfig `paths` for it.
    expect(components({ [`${ds}/components.json`]: { aliases: { ui: "~/components/ui" } } })).toBe(`${ds}/components`);
    expect(components({ ...moved("src/components/ui"), [`${ds}/components.json`]: { aliases: { ui: "~/components/ui" } } })).toBe(
      `${ds}/src/components`,
    );
    // components/ui holds none, but the folder above it does.
    expect(
      components({
        [`${ds}/components/ui/button.tsx`]: null,
        [`${ds}/components/theme-provider.tsx`]: "export function ThemeProvider() {}\n",
      }),
    ).toBe(`${ds}/components`);
  });

  it("names the alias it read past, and no other", () => {
    const strayOf = (files: Files) => setupOf(installable, files).designSystem?.strayAlias;
    expect(strayOf({ [`${ds}/components.json`]: { aliases: { ui: "~/components/ui" } } })).toBe("~/components/ui");
    // components/ui holds none; its components are in the folder above it.
    expect(strayOf({ ...moved("components"), [`${ds}/components.json`]: { aliases: { ui: "~/components/ui" } } })).toBe("~/components/ui");
    expect(strayOf({ [`${ds}/components.json`]: {} })).toBeNull();
    expect(strayOf({ [`${ds}/components.json`]: { aliases: { ui: "@repo/design-system/components/ui" } } })).toBeNull();
    // An alias naming the package leads to its root, source and all, though components is read before it.
    expect(strayOf({ [`${ds}/components.json`]: { aliases: { ui: "@repo/design-system" } } })).toBeNull();
    expect(strayOf({ ...moved("."), [`${ds}/components.json`]: { aliases: { ui: "@repo/design-system" } } })).toBeNull();
  });

  it("reads components before the package root an alias naming the package leads to", () => {
    const named = { [`${ds}/components.json`]: { aliases: { ui: "@repo/design-system" } } };
    expect(components(named)).toBe(`${ds}/components`);
    // Or its main entry's folder.
    const main = { [`${ds}/package.json`]: { name: "@repo/design-system", exports: { ".": "./src/index.ts" } } };
    expect(components({ ...named, ...main, [`${ds}/src/provider.tsx`]: "export function Provider() {}\n" })).toBe(`${ds}/components`);
    // And the root where its components are nowhere else.
    expect(components({ ...named, ...moved(".") })).toBe(ds);
  });

  it("is none when the alias leads to no source, nor do components or src/components", () => {
    expect(components({ ...moved("lib/ui"), [`${ds}/components.json`]: { aliases: { ui: "@repo/design-system/src/ui" } } })).toBeNull();
  });

  it("is none when the alias leads out of the design system", () => {
    expect(
      components({
        [`${ds}/components/ui/button.tsx`]: null,
        [`${ds}/components.json`]: { aliases: { ui: "@shared/ui" } },
        [`${ds}/tsconfig.json`]: { compilerOptions: { paths: { "@shared/*": ["../shared/*"] } } },
        "packages/shared/ui/button.tsx": "export function Button() {}\n",
      }),
    ).toBeNull();
  });

  it("is none for a link that leads out of the design system, and the folder for one that stays in it", () => {
    const alias = { [`${ds}/components.json`]: { aliases: { ui: "@repo/design-system/ui" } } };
    const out = makeRepo(
      { ...alias, [`${ds}/components/ui/button.tsx`]: null, "packages/shared/ui/button.tsx": "export function Button() {}\n" },
      installable,
    );
    symlinkSync(join(out, "packages/shared/ui"), join(out, ds, "ui"), "dir");
    expect(detectSetup(out)).toMatchObject({ setup: { designSystem: { components: null } } });

    const within = makeRepo(alias, installable);
    symlinkSync(join(within, ds, "components/ui"), join(within, ds, "ui"), "dir");
    expect(detectSetup(within)).toMatchObject({ setup: { designSystem: { components: `${ds}/ui` } } });
  });

  it("is components, else src/components, with no alias to follow", () => {
    expect(components({ [`${ds}/components.json`]: {} })).toBe(`${ds}/components`);
    expect(components({ [`${ds}/components.json`]: { aliases: { ui: null } } })).toBe(`${ds}/components`);
    expect(setupOf(cvaRepo, moved("src/components/ui")).designSystem?.components).toBe(`${ds}/src/components`);
  });

  it("is none for a cva design system whose .tsx are in neither", () => {
    expect(setupOf(cvaRepo, moved("src")).designSystem).toMatchObject({ kind: "cva", components: null });
  });
});

describe("the compatibility check", () => {
  const quiet = { out: () => {}, err: () => {}, ask: async () => "" };

  it("returns the Setup it graded", async () => {
    const root = makeRepo({}, installable);
    const result = await checkCompatibility({ cwd: root, mode: "full", nodeVersion: "22.22.2", io: quiet });
    expect(result).toEqual({
      ok: true,
      root,
      app: "apps/web",
      designSystem: "packages/design-system",
      setup: (detectSetup(root) as { setup: Setup }).setup,
      graded: expect.objectContaining({ items: expect.any(Array), acceptedBefore: new Set() }),
    });
  });

  it("returns it with a refusal too, and with the app a person chose", async () => {
    const refused = await checkCompatibility({ cwd: makeRepo({}, noWorkspaceRepo), mode: "full", nodeVersion: "22.22.2", io: quiet });
    expect(refused).toMatchObject({ ok: false, setup: { app: { dir: "." }, workspace: { kind: "none" } } });

    const io = { ...quiet, ask: async () => "1" };
    const chosen = await checkCompatibility({ cwd: makeRepo({}, severalAppsRepo), mode: "full", nodeVersion: "22.22.2", io });
    expect(chosen).toMatchObject({ ok: true, app: "apps/admin", setup: { app: { dir: "apps/admin" } } });
  });

  it("returns none when no app is settled, and no design system from the version recheck", async () => {
    const root = makeRepo({}, severalAppsRepo);
    const unsettled = await checkCompatibility({ cwd: root, mode: "report", nodeVersion: "22.22.2", io: quiet });
    expect(unsettled).toEqual({ ok: false, root, app: undefined, stopped: { by: "question", question: expect.objectContaining({ of: "app" }) } });

    const versions = await checkCompatibility({ cwd: root, app: "apps/web", mode: "versions", nodeVersion: "22.22.2", io: quiet });
    expect(versions).toMatchObject({ ok: true, setup: { app: { dir: "apps/web" }, designSystem: null } });
  });

  it("takes the app at the root by name, as it records it", async () => {
    const root = makeRepo({}, rootAppRepo);
    for (const app of [".", root]) {
      const result = await checkCompatibility({ cwd: root, app, mode: "report", nodeVersion: "22.22.2", io: quiet });
      // Graded, not refused: an app at the root is not tested yet, and `report` leaves the yes to `init`.
      expect(result).toMatchObject({ ok: false, app: ".", setup: { app: { dir: "." } } });
    }
  });

  it("still refuses the root by name when no app is there", async () => {
    const errors: string[] = [];
    const io = { ...quiet, err: (line: string) => errors.push(line) };
    const root = makeRepo({}, installable);
    const result = await checkCompatibility({ cwd: root, app: ".", mode: "report", nodeVersion: "22.22.2", io });
    expect(errors).toEqual([". is not a Next.js app in this workspace."]);
    expect(result).toEqual({ ok: false, root, app: undefined, stopped: { by: "bad-flag" } });
  });
});
