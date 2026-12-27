// An app's own components as its design system (ADR 0015): where they are found and refused, and an install on them,
// in a pnpm workspace, in an npm one, and in a single app with no workspace (ADR 0017).

import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { runGenerate } from "../generate/command.js";
import { createMetaLookup } from "../instance-meta.js";
import { resultJson } from "../json.fixture.js";
import { readLayerStatus } from "../layer-status.js";
import { runLoader } from "../loader-runtime.js";
import {
  APP_LEDGER,
  cli,
  commit,
  committedRepo,
  type Files,
  git,
  installable,
  LEDGER,
  link,
  linkSingle,
  makeRepo,
  ownComponents,
  ownComponentsRepo,
  rootAppRepo,
  SINGLE_YES,
  shadcnTemplateRepo,
  singleApp,
  snapshot,
} from "./repo.fixture.js";
import { detectSetup, type SetupDesignSystem } from "./setup.js";
import { linkHoisted, turborepo, turborepoStarterRepo } from "./turborepo.fixture.js";

const UI = "apps/web/components/ui";
const YES = ["--accept-untested", "designSystem"];
const aliases = (named: object): Files => ({ "apps/web/components.json": { aliases: named } });
const paths = (to: Record<string, string[]>): Files => ({
  "apps/web/tsconfig.json": { compilerOptions: { jsx: "preserve", strict: true, paths: to } },
});
const button = ownComponentsRepo[`${UI}/button.tsx`] ?? null;
const read = (root: string, file: string) => readFileSync(join(root, file), "utf8");
const json = (root: string, file: string) => JSON.parse(read(root, file));

const outsides: string[] = [];
afterAll(() => {
  for (const dir of outsides) rmSync(dir, { recursive: true, force: true });
});
/** A folder out of any repo, holding a button. */
function outside(): string {
  const dir = mkdtempSync(join(tmpdir(), "loupe-outside-"));
  outsides.push(dir);
  writeFileSync(join(dir, "button.tsx"), String(button));
  return dir;
}
/** Makes `at` in `root` a link to `to`, in place of what is there. */
function linkAt(root: string, at: string, to: string): void {
  rmSync(join(root, at), { recursive: true, force: true });
  mkdirSync(dirname(join(root, at)), { recursive: true });
  symlinkSync(to, join(root, at));
}

function designSystemOf(files: Files = {}, base: Files = ownComponentsRepo): SetupDesignSystem | null {
  return foundIn(makeRepo(files, base));
}
function foundIn(root: string): SetupDesignSystem | null {
  const found = detectSetup(root);
  if (!("setup" in found)) throw new Error(found.refused);
  return found.setup.designSystem;
}

/** An app at the root of the workspace, on its own components: `rootAppRepo` with no design-system package. */
const rootOwnRepo: Files = {
  ...rootAppRepo,
  ...ownComponents(""),
  "package.json": ownComponentsRepo["apps/web/package.json"] ?? null,
  "tsconfig.json": ownComponentsRepo["apps/web/tsconfig.json"] ?? null,
};

describe("an app's own components folder", () => {
  it("is the design system of an app that depends on no package that is one: the ui folder alone, with no name", () => {
    expect(designSystemOf()).toEqual({
      dir: UI,
      name: null,
      kind: "shadcn",
      builtOn: "base-ui",
      tsconfig: "apps/web/tsconfig.json",
      components: UI,
      strayAlias: null,
    });
  });

  it("gives way to a package the app depends on", () => {
    const own = { ...ownComponents("apps/web"), ...paths({ "@/*": ["./*"] }) };
    expect(designSystemOf(own, installable)).toMatchObject({ dir: "packages/design-system", name: "@repo/design-system" });
    // shadcn's template gives the app a components.json too, which names the package.
    expect(designSystemOf({}, shadcnTemplateRepo)).toMatchObject({ dir: "packages/ui", name: "@workspace/ui" });
  });

  it.each<[string, Files, string]>([
    ["components, with no ui alias, as shadcn does", aliases({ components: "@/components" }), UI],
    ["a folder of another name", { ...aliases({ ui: "@/design/kit" }), "apps/web/design/kit/button.tsx": button }, "apps/web/design/kit"],
    ["src, through paths", { ...paths({ "@/*": ["./src/*"] }), "apps/web/src/components/ui/button.tsx": button }, "apps/web/src/components/ui"],
    ["the first of several paths that holds a component", paths({ "@/*": ["./src/*", "./*", "../../../shared/*"] }), UI],
    ["a fallback after a path that leads out of the repo", paths({ "@/*": ["../../../shared/*", "./*"] }), UI],
    ["a path, which no import alias is", aliases({ ui: "./components/ui" }), UI],
  ])("is read from %s", (_, files, dir) => {
    expect(designSystemOf(files)).toMatchObject({ dir, components: dir });
  });

  it("is the folder a link inside the app leads to, where the loader finds each component", () => {
    const root = makeRepo({ "apps/web/src/kit/button.tsx": button }, ownComponentsRepo);
    linkAt(root, UI, "../src/kit");
    expect(foundIn(root)).toMatchObject({ dir: "apps/web/src/kit", components: "apps/web/src/kit" });
  });

  it("is spelled as on the disk, whatever the alias's case", () => {
    const root = makeRepo(aliases({ ui: "./Components/UI" }), ownComponentsRepo);
    // On a file system that minds case, there is no such folder yet.
    const same = existsSync(join(root, "apps/web/Components/UI"));
    expect(foundIn(root)).toMatchObject(same ? { dir: UI, components: UI } : { dir: "apps/web/Components/UI", components: null });
  });

  it("is the app's at the root of a workspace too", () => {
    expect(designSystemOf({}, rootOwnRepo)).toMatchObject({ dir: "components/ui", name: null, tsconfig: "tsconfig.json" });
  });

  it.each<[string, Files]>([
    ["there is no components.json", { "apps/web/components.json": null }],
    ["components.json isn't JSON", { "apps/web/components.json": "{" }],
    ["components.json names no folder", aliases({})],
    ["an alias isn't text", aliases({ ui: 1, components: ["@/components"] })],
    ["an alias holds what no path does", aliases({ ui: "@/components/\0ui" })],
    ["an alias is longer than any path", aliases({ ui: `@/${"a/".repeat(100_000)}` })],
    ["the tsconfig sends the alias nowhere", { "apps/web/tsconfig.json": {} }],
    ["the folder is a package of its own", { [`${UI}/package.json`]: { name: "kit" } }],
    ["the folder is in node_modules", aliases({ ui: "@/node_modules/kit" })],
    ["the folder is a hidden one", aliases({ ui: "@/.cache/ui" })],
    ["the folder is the app's", aliases({ ui: "./" })],
    ["the folder holds the app's routes", { ...aliases({ ui: "@/src" }), "apps/web/app/page.tsx": null, "apps/web/app/layout.tsx": null, "apps/web/src/app/page.tsx": "" }],
    ["the folder is another package's, as in shadcn's template", { ...paths({ "@/*": ["../../packages/kit/*"] }), "packages/kit/package.json": { name: "kit" } }],
  ])("is none where %s", (_, files) => {
    expect(designSystemOf(files)).toBeNull();
  });

  it("is refused, by name, where the folder has a tsconfig.json of its own", () => {
    const found = detectSetup(makeRepo({ [`${UI}/tsconfig.json`]: {} }, ownComponentsRepo));
    expect(found).toMatchObject({
      refused: `${UI} has a tsconfig.json of its own, and Loupe reads an app's own components through the app's: it can't be the design system.`,
    });
  });

  it("has no components while the folder holds no .tsx that generate reads, or isn't there yet", () => {
    const none = { dir: UI, name: null, components: null };
    expect(designSystemOf({ [`${UI}/button.tsx`]: null })).toMatchObject(none);
    expect(designSystemOf({ [`${UI}/button.tsx`]: null, [`${UI}/button.test.tsx`]: button })).toMatchObject(none);
  });

  it.each<[string, string[]]>([
    ["of the app", ["./*", "../../shared/*"]],
    ["of the repo", ["./*", "../../../shared/*"]],
  ])("has no components in an empty ui folder when a later path leads out %s", (_, to) => {
    const root = makeRepo({ [`${UI}/button.tsx`]: null, ...paths({ "@/*": to }) }, ownComponentsRepo);
    mkdirSync(join(root, UI), { recursive: true });
    expect(foundIn(root)).toMatchObject({ dir: UI, name: null, components: null });
  });

  describe("that leads out", () => {
    const REPO = `apps/web/components.json names a components folder that leads out of the repo, and Loupe reads only inside it: it can't be the design system.`;
    const APP = `apps/web/components.json names a components folder that leads out of apps/web, and Loupe reads an app's own components only inside it: it can't be the design system.`;
    const refused = (root: string) => {
      const found = detectSetup(root);
      return "setup" in found ? found.setup.designSystem : found.refused;
    };

    it.each<[string, Files, string]>([
      ["of the repo, by .. in the alias", aliases({ ui: "@/../../../elsewhere/ui" }), REPO],
      ["of the repo, by .. in the components alias", aliases({ components: "@/../../../elsewhere" }), REPO],
      ["of the repo, by a relative path", aliases({ ui: "../../../elsewhere/ui" }), REPO],
      ["of the repo, by an absolute path", aliases({ ui: "/elsewhere/ui" }), REPO],
      ["of the repo, by the tsconfig's paths", paths({ "@/*": ["../../../elsewhere/*"] }), REPO],
      ["of the app, by .. in the alias", { ...aliases({ ui: "@/../../shared/ui" }), "shared/ui/button.tsx": button }, APP],
      ["of the app, by the tsconfig's paths", { ...paths({ "@/*": ["../../shared/*"] }), "shared/components/ui/button.tsx": button }, APP],
    ])("%s, is refused", (_, files, why) => {
      expect(refused(makeRepo(files, ownComponentsRepo))).toBe(why);
    });

    it("through a link, of the repo or of the app, is refused", () => {
      const out = makeRepo({}, ownComponentsRepo);
      linkAt(out, UI, outside());
      expect(refused(out)).toBe(REPO);
      // A folder above it is the link.
      const above = makeRepo({}, ownComponentsRepo);
      const far = outside();
      mkdirSync(join(far, "ui"));
      linkAt(above, "apps/web/components", far);
      expect(refused(above)).toBe(REPO);
      const shared = makeRepo({ "shared/ui/button.tsx": button }, ownComponentsRepo);
      linkAt(shared, UI, "../../../shared/ui");
      expect(refused(shared)).toBe(APP);
    });

    it("is refused where components.json is itself a link out, unread", () => {
      const root = makeRepo({}, ownComponentsRepo);
      const far = outside();
      renameSync(join(root, "apps/web/components.json"), join(far, "components.json"));
      linkAt(root, "apps/web/components.json", join(far, "components.json"));
      expect(refused(root)).toBe(
        "apps/web/components.json is a link that leads out of the repo, and Loupe reads only inside it: the app's own components can't be the design system.",
      );
    });

    it("stops the check, which says unsupported and writes nothing", async () => {
      const files = aliases({ ui: "@/../../../elsewhere/ui" });
      const [root, twin] = [committedRepo(files, ownComponentsRepo), committedRepo(files, ownComponentsRepo)];
      const before = snapshot(root);
      const { result, code, text } = await resultJson("init", root, YES, twin);
      expect(code).toBe(1);
      expect(result).toMatchObject({ outcome: "unsupported", details: { app: "apps/web", designSystem: null, written: [] } });
      expect(text).toContain(REPO);
      expect(snapshot(root)).toEqual(before);
    });
  });
});

describe("loupe check on it", () => {
  const check = async (files: Files = {}, argv: string[] = []) => cli(makeRepo(files, ownComponentsRepo), ["check", ...argv]);

  it("grades it not tested yet, by its folder, and asks for one yes", async () => {
    const root = makeRepo({}, ownComponentsRepo);
    const { code, text, questions } = await cli(root, ["check"], { answers: ["yes"] });
    expect(code, text).toBe(0);
    expect(questions).toEqual(["Continue? (yes/no)"]);
    expect(text).toMatch(/! Design system apps\/web\/components\/ui \(shadcn on Base UI, the app's own components\) +not tested yet/);
    expect(text).toContain("Loupe has only been proven on a design system kept as a workspace package, not on an app's own components.");
    expect(json(root, LEDGER).untestedAccepted).toEqual([expect.objectContaining({ app: "apps/web", item: "designSystem", seen: `${UI} own` })]);
  });

  it("names Radix, and asks again once it moves there", async () => {
    const { text } = await check({
      "apps/web/package.json": { name: "web", scripts: { dev: "next dev" }, dependencies: { next: "16.3.6", react: "19.2.4", "radix-ui": "^1.4.0" } },
    });
    expect(text).toContain("(shadcn on Radix, the app's own components)");
    expect(text).toContain("`asChild`");
  });

  it("refuses a folder with no component, and says how to add one", async () => {
    const { code, text } = await check({ [`${UI}/button.tsx`]: null });
    expect(code).toBe(1);
    expect(text).toMatch(/✗ The app's own components in apps\/web\/components\/ui have no \.tsx source +not supported/);
    expect(text).toContain("Fix: add a component there, as `shadcn add button` does.");
  });

  it("takes --design-system for the folder, and for no other", async () => {
    expect((await check({}, ["--design-system", UI, ...YES])).code).toBe(0);
    const { code, text } = await check({}, ["--design-system", "apps/web/components", ...YES]);
    expect(code).toBe(1);
    expect(text).toContain("apps/web/components isn't a design system apps/web depends on.");
  });
});

/** Turborepo's npm starter, whose own `@repo/ui` is no design system Loupe reads, with `shadcn init` run in the app. */
const npmRepo: Files = {
  ...turborepoStarterRepo,
  ...ownComponents("apps/web"),
  "apps/web/tsconfig.json": {
    ...(turborepoStarterRepo["apps/web/tsconfig.json"] as object),
    compilerOptions: { plugins: [{ name: "next" }], strictNullChecks: true, paths: { "@/*": ["./*"] } },
  },
  "apps/web/next.config.js": null,
  "apps/web/next.config.ts": installable["apps/web/next.config.ts"] ?? null,
};

/** Where an install is and what it writes there: `code` is the folder of the app's own files, with its `/`. */
type Shape = { app: string; code: string; layer: string; specifier: string; ledger: string };
const IN_WEB: Shape = { app: "apps/web", code: "apps/web/", layer: "packages/loupe", specifier: "@repo/loupe", ledger: LEDGER };
const SINGLE: Shape = { app: ".", code: "", layer: "loupe", specifier: "#loupe", ledger: APP_LEDGER };

const INSTALLS: Record<string, Shape & { make: () => string; argv: string[]; link: (root: string) => void }> = {
  "pnpm's workspace": { ...IN_WEB, make: () => committedRepo({}, ownComponentsRepo), argv: YES, link: (root) => link(root) },
  "npm's workspace": {
    ...IN_WEB,
    make: () => turborepo({}, npmRepo),
    argv: ["--app", "apps/web", "--accept-untested", "workspace,designSystem"],
    link: (root) => linkHoisted(root),
  },
  "a single app under npm": { ...SINGLE, make: () => committedRepo({}, singleApp("npm")), argv: SINGLE_YES, link: (root) => linkSingle(root) },
  "a single app under npm, in src": {
    ...SINGLE,
    code: "src/",
    make: () => committedRepo({}, singleApp("npm", true)),
    argv: SINGLE_YES,
    link: (root) => linkSingle(root),
  },
  "a single app under pnpm": { ...SINGLE, make: () => committedRepo({}, singleApp("pnpm")), argv: SINGLE_YES, link: (root) => linkSingle(root) },
  "a single app under pnpm, in src": {
    ...SINGLE,
    code: "src/",
    make: () => committedRepo({}, singleApp("pnpm", true)),
    argv: SINGLE_YES,
    link: (root) => linkSingle(root),
  },
};

describe.each(Object.entries(INSTALLS))("an install on it, in %s", (_, { app, code, layer, specifier, ledger, make, argv, link: linked }) => {
  const ui = `${code}components/ui`;
  const bar = `${code}components/save-bar`;
  /** From an Adapter under `adapters/ds`, up out of the layer. */
  const up = "../".repeat(layer.split("/").length + 2);
  const ofApp = app === "." ? bar : "components/save-bar";

  /** Installed and committed, with what the package manager's install leaves. */
  async function installed(): Promise<{ root: string; start: string }> {
    const root = make();
    const start = git(root, "rev-parse", "HEAD").trim();
    const init = await cli(root, ["init", ...argv]);
    if (init.code !== 0) throw new Error(init.text);
    linked(root);
    commit(root, "init");
    return { root, start };
  }

  it("writes the Product layer, importing the components by path", async () => {
    const { root } = await installed();
    const list = json(root, `${layer}/adapt-list.json`);
    expect(list).toMatchObject({ formatVersion: 2, designSystem: [ui], components: { [ui]: ui }, app: [app] });
    expect(list.modules[`${ui}/button.tsx`]).toEqual({ adapter: `${specifier}/adapters/ds/button`, adapted: ["Button"] });
    expect(list.modules[`${bar}.tsx`]).toEqual({ adapter: `${specifier}/adapters/app/${ofApp}`, adapted: ["SaveBar"] });
    expect(read(root, `${layer}/adapters/ds/button.tsx`)).toContain(`from "${up}${ui}/button";`);
    // Of Loupe's own files the app owns none: a folder in it is no package.json away.
    expect(Object.keys(list.modules).filter((module) => module.startsWith(`${layer}/`))).toEqual([]);
    expect(existsSync(join(root, ledger))).toBe(true);
  });

  it("swaps the app's alias to its Adapter, and never an import inside the folder", async () => {
    const { root } = await installed();
    const real = realpathSync(root);
    const options = { root: real, adaptList: join(real, layer, "adapt-list.json") };
    const load = (file: string, source: string) => runLoader(source, join(real, file), options).code;
    const loaded = load(`${bar}.tsx`, read(root, `${bar}.tsx`));
    expect(loaded).toContain(`import { Button } from "${specifier}/adapters/ds/button"`);
    expect(loaded).toContain(`data-ds-anchor={"${bar}.tsx › SaveBar › Button[1]"}`);
    const inside = load(`${ui}/card.tsx`, '"use client"\nimport { Button } from "@/components/ui/button"\nexport const Card = () => <Button />\n');
    expect(inside).toContain('from "@/components/ui/button"');
    expect(inside).toContain("data-ds-anchor=");
    // Nor is anything in the layer touched: an Adapter would import itself.
    const adapter = read(root, `${layer}/adapters/ds/button.tsx`);
    expect(load(`${layer}/adapters/ds/button.tsx`, adapter)).toBe(adapter);
    // The Toolbar finds an Instance's props from its call site.
    const [found] = createMetaLookup(options)([{ path: `${code}app/page.tsx`, component: "Button" }]);
    expect(found).toHaveProperty("variant");
  });

  it("counts each component once, and is up to date on a plain generate", async () => {
    const { root } = await installed();
    const again = runGenerate({ check: true, verbose: true }, root);
    expect(again.ok).toBe(true);
    expect(again.lines.filter((line) => line.startsWith(`${ui}/button.tsx#Button`))).toEqual([`${ui}/button.tsx#Button: Adapter`]);
  });

  it("writes adapt-list.json again from its two roots alone, the same", async () => {
    const { root } = await installed();
    const before = snapshot(join(root, layer));
    rmSync(join(root, layer, "adapt-list.json"));
    expect(runGenerate({ designSystem: ui, app, check: false, verbose: false }, root).ok).toBe(true);
    expect(snapshot(join(root, layer))).toEqual(before);
  });

  it("tells the Toolbar of a component added to the folder, and of none in the layer", async () => {
    const { root } = await installed();
    writeFileSync(join(root, ui, "card.tsx"), "export function Card() {\n  return null;\n}\n");
    const status = readLayerStatus({ root, adaptList: join(root, layer, "adapt-list.json"), app: join(root, app) });
    expect(status.notGenerated).toEqual(["Card"]);
    expect(status.command).not.toContain("--out");
  });

  it("is healthy to doctor, which reports an Adapter whose component is gone", async () => {
    const { root } = await installed();
    const healthy = await cli(root, ["doctor"]);
    expect(healthy.code, healthy.text).toBe(0);
    expect(healthy.text).toContain("2 relative imports of Adapters resolve");
    expect(healthy.text).toMatch(new RegExp(`! Design system ${ui} .* accepted, not tested`));
    renameSync(join(root, ui, "button.tsx"), join(root, ui, "action.tsx"));
    const moved = await cli(root, ["doctor"]);
    expect(moved.code).toBe(1);
    expect(moved.text).toContain(`adapters/ds/button.tsx imports ${up}${ui}/button`);
  });

  it("is a no-op to a second init, and goes back to where it began with remove", async () => {
    const { root, start } = await installed();
    const again = await cli(root, ["init", ...argv]);
    expect(again.code, again.text).toBe(0);
    expect(git(root, "status", "--porcelain")).toBe("");
    const removed = await cli(root, ["remove"], { install: () => 0 });
    expect(removed.code, removed.text).toBe(0);
    commit(root, "remove");
    expect(git(root, "diff", "--stat", start)).toBe("");
    expect(existsSync(join(root, layer))).toBe(false);
  });
});

it("gives a workspace's Product layer the design system's dependencies, and no more", async () => {
  const { make, argv } = INSTALLS["pnpm's workspace"] as (typeof INSTALLS)[string];
  const root = make();
  expect((await cli(root, ["init", ...argv])).code).toBe(0);
  expect(Object.keys(json(root, "packages/loupe/package.json").dependencies)).toEqual(["react"]);
});

describe("loupe generate --design-system on an app's own folder, by hand", () => {
  const own = { designSystem: "components/ui", app: ".", specifier: "@repo/loupe", check: false, verbose: true };

  it("takes the root app's, with no package.json, and mirrors it under ds/ alone", () => {
    const root = makeRepo({}, rootOwnRepo);
    runGenerate(own, root);
    const { designSystem, app, modules } = json(root, "packages/loupe/adapt-list.json");
    expect({ designSystem, app }).toEqual({ designSystem: ["components/ui"], app: ["."] });
    expect(modules["components/ui/button.tsx"].adapter).toBe("@repo/loupe/adapters/ds/button");
    expect(modules["components/save-bar.tsx"].adapter).toBe("@repo/loupe/adapters/app/components/save-bar");
  });

  it("reads a package inside the folder too, as the Toolbar does", () => {
    const chip = { "components/ui/kit/package.json": { name: "kit" }, "components/ui/kit/chip.tsx": String(button).replaceAll("Button", "Chip") };
    const root = makeRepo(chip, rootOwnRepo);
    const { lines } = runGenerate(own, root);
    expect(lines.join("\n")).not.toContain("components/ui/kit/: not the app's");
    expect(json(root, "packages/loupe/adapt-list.json").modules["components/ui/kit/chip.tsx"].adapter).toBe("@repo/loupe/adapters/ds/kit/chip");
    expect(readLayerStatus({ root, adaptList: join(root, "packages/loupe/adapt-list.json"), app: root }).notGenerated).toEqual([]);
    expect(runGenerate({ check: true, verbose: false }, root).ok).toBe(true);
  });

  it("never puts the app's folder in a package's place, and writes nothing", async () => {
    const root = committedRepo({ [`${UI}/badge.tsx`]: button });
    expect((await cli(root, ["init"])).code).toBe(0);
    const before = snapshot(root);
    const named = () => runGenerate({ designSystem: UI, check: false, verbose: false }, root);
    expect(named).toThrow(`Found no components folder in ${UI}:`);
    // Nor does the app's components.json, while the app depends on the package.
    writeFileSync(join(root, "apps/web/components.json"), JSON.stringify({ aliases: { ui: "./components/ui" } }));
    expect(named).toThrow(`Found no components folder in ${UI}:`);
    rmSync(join(root, "apps/web/components.json"));
    expect(snapshot(root)).toEqual(before);
  });

  it("takes no other folder of the app's", () => {
    const root = makeRepo({}, ownComponentsRepo);
    const named = (designSystem: string) => () => runGenerate({ designSystem, app: "apps/web", check: false, verbose: false }, root);
    expect(named("apps/web/app")).toThrow("Found no components folder in apps/web/app:");
    expect(named("apps/web/components")).toThrow("Found no components folder in apps/web/components:");
  });
});

describe("loupe doctor on a newer Product layer", () => {
  it("says to upgrade Loupe, whatever the newer list's design system is", async () => {
    const root = committedRepo({}, ownComponentsRepo);
    expect((await cli(root, ["init", ...YES])).code).toBe(0);
    const list = { ...json(root, "packages/loupe/adapt-list.json"), formatVersion: 3, designSystem: [{ dir: UI }] };
    writeFileSync(join(root, "packages/loupe/adapt-list.json"), JSON.stringify(list));
    const { code, text } = await cli(root, ["doctor"]);
    expect(code).toBe(1);
    expect(text).toContain("Upgrade Loupe");
  });
});
