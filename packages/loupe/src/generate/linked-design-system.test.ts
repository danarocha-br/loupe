// A design-system package whose own folder is a link. The dev loader and the Toolbar's meta lookup see an import by
// the real path it resolves to, so adapt-list.json records the design system there, and `generate`, `init`, `loupe
// check` and `doctor` agree on it.

import { mkdirSync, readdirSync, readFileSync, readlinkSync, realpathSync, symlinkSync, writeFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ADAPT_LIST_FORMAT_VERSION, parseAdaptList } from "../adapt-list.js";
import { checkCompatibility } from "../compat/check.js";
import {
  cli,
  commit,
  type Files,
  git,
  installable,
  link,
  makeRepo,
  rootAppRepo,
  shadcnTemplateRepo,
} from "../compat/repo.fixture.js";
import { detectSetup, realFolderOf, sameFolder } from "../compat/setup.js";
import { createMetaLookup } from "../instance-meta.js";
import { runLoader } from "../loader-runtime.js";
import { stableJson } from "../meta/write.js";
import { runGenerate } from "./command.js";
import { stampJson } from "./header.js";
import { posix } from "../../test/any-system.mjs";

const REAL = "libs/ui-real";
const ROOTS = { out: "packages/loupe", designSystem: "packages/ui", app: "apps/web", specifier: "@repo/loupe" };

/** `base`'s files under `from/`, moved under `to/`: the old path is deleted from the repo made over `base`. */
function moved(base: Files, from: string, to: string): Files {
  const out: Files = {};
  for (const [file, content] of Object.entries(base)) {
    if (!file.startsWith(`${from}/`)) continue;
    out[file] = null;
    out[`${to}/${file.slice(from.length + 1)}`] = content;
  }
  return out;
}

/** `packages/*` doesn't match a link, so a workspace that has one names it. */
const WORKSPACE = 'packages:\n  - "apps/*"\n  - "packages/*"\n  - "packages/ui"\n';

/** shadcn's template with `packages/ui` moved to `libs/ui-real`, which `packages/ui` links to. */
function linkedRepo(extra: Files = {}): { root: string; real: string } {
  const root = makeRepo({ ...moved(shadcnTemplateRepo, "packages/ui", REAL), "pnpm-workspace.yaml": WORKSPACE, ...extra }, shadcnTemplateRepo);
  linkTo(path.join("..", REAL), path.join(root, "packages/ui"));
  return { root, real: realpathSync(root) };
}

const run = (root: string, options: Partial<Parameters<typeof runGenerate>[0]> = {}) =>
  runGenerate({ ...ROOTS, check: false, verbose: false, ...options }, root);
const listFile = (root: string) => path.join(root, "packages/loupe/adapt-list.json");
const listOf = (root: string) => parseAdaptList(readFileSync(listFile(root), "utf8"), listFile(root));
/** What the loader and the meta lookup are given: the real root, as Next's is. */
const readers = (real: string) => ({ root: real, adaptList: path.join(real, "packages/loupe/adapt-list.json") });
/** Makes `at` a link to `to`, in a folder that may not be there yet. */
function linkTo(to: string, at: string): void {
  mkdirSync(path.dirname(at), { recursive: true });
  symlinkSync(to, at);
}

/** Every file under `dir` with its bytes, and every link with where it leads, none followed: to show nothing changed. */
function tree(dir: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const entry of readdirSync(dir, { recursive: true, withFileTypes: true })) {
    const file = path.join(entry.parentPath, entry.name);
    const name = path.relative(dir, file);
    if (name.split(path.sep).includes(".git")) continue;
    if (entry.isSymbolicLink()) out[name] = `-> ${readlinkSync(file)}`;
    else if (entry.isFile()) out[name] = readFileSync(file, "utf8");
  }
  return out;
}

/** Every file under `dir`, relative to it. */
const filesUnder = (dir: string) =>
  readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => posix(path.relative(dir, path.join(entry.parentPath, entry.name))))
    .sort();

describe("a design-system package that is itself a link", () => {
  // The rule: the design system is recorded by its real path, relative to the repo, where the loader resolves it.
  it("is recorded by where the loader resolves its modules to, and the loader and the meta lookup find them", () => {
    const { root, real } = linkedRepo();
    expect(run(root).ok).toBe(true);
    const list = listOf(root);
    expect(list.formatVersion).toBe(ADAPT_LIST_FORMAT_VERSION);
    expect(list.designSystem).toEqual([REAL]);
    expect(list.components).toEqual({ [REAL]: `${REAL}/src/components` });
    expect(Object.keys(list.modules)).toEqual([`${REAL}/src/components/button.tsx`]);

    const page = path.join(real, "apps/web/app/page.tsx");
    const { code } = runLoader(readFileSync(page, "utf8"), page, readers(real));
    expect(code).toContain('from "@repo/loupe/adapters/ds/button"');

    const [meta] = createMetaLookup(readers(real))([{ path: "apps/web/app/page.tsx", component: "Button" }]);
    expect(meta).not.toBeNull();
  });

  it("is one design system whether it is named by its link or by where the link leads, and read back from the file", () => {
    const { root } = linkedRepo();
    expect(run(root).ok).toBe(true);
    const byLink = readFileSync(listFile(root), "utf8");
    expect(run(root, { designSystem: REAL }).ok).toBe(true);
    expect(readFileSync(listFile(root), "utf8")).toBe(byLink);
    // Neither flag, as `doctor` and the Toolbar's cards run it: the roots come from adapt-list.json.
    expect(runGenerate({ out: ROOTS.out, check: true, verbose: false }, root).ok).toBe(true);
  });

  it("is rewritten where an earlier Loupe recorded the link's own path", () => {
    const { root } = linkedRepo();
    const old = { formatVersion: 2, designSystem: ["packages/ui"], components: { "packages/ui": "packages/ui/src/components" }, app: ["apps/web"], modules: {} };
    mkdirSync(path.join(root, "packages/loupe"), { recursive: true });
    writeFileSync(listFile(root), stampJson(stableJson(old)));
    expect(runGenerate({ out: ROOTS.out, specifier: ROOTS.specifier, check: false, verbose: false }, root).ok).toBe(true);
    const list = listOf(root);
    expect(list.designSystem).toEqual([REAL]);
    expect(list.components).toEqual({ [REAL]: `${REAL}/src/components` });
    expect(Object.keys(list.modules)).toEqual([`${REAL}/src/components/button.tsx`]);
  });

  it("records a design system nothing links as the folder it is, and the link's files differ from those only by that path", () => {
    const plain = makeRepo({}, shadcnTemplateRepo);
    expect(run(plain).ok).toBe(true);
    const unlinked = listOf(plain);
    expect(unlinked.designSystem).toEqual(["packages/ui"]);
    expect(unlinked.components).toEqual({ "packages/ui": "packages/ui/src/components" });
    expect(Object.keys(unlinked.modules)).toEqual(["packages/ui/src/components/button.tsx"]);

    const { root } = linkedRepo();
    expect(run(root).ok).toBe(true);
    const files = filesUnder(path.join(plain, "packages/loupe"));
    expect(filesUnder(path.join(root, "packages/loupe"))).toEqual(files);
    for (const file of files.filter((name) => !name.startsWith("adapters/"))) {
      // A header hashes the bytes under it, which is the part that is compared.
      const body = (dir: string) =>
        readFileSync(path.join(dir, "packages/loupe", file), "utf8").split("\n").filter((line) => !line.includes("@generated")).join("\n");
      expect(body(root).replaceAll(REAL, "packages/ui")).toBe(body(plain));
    }
    // An Adapter imports its original by a path from the layer, which is the real one's.
    const adapter = (dir: string) => readFileSync(path.join(dir, "packages/loupe/adapters/ds/button.tsx"), "utf8");
    expect(adapter(plain)).toContain('from "../../../ui/src/components/button"');
    expect(adapter(root)).toContain('from "../../../../libs/ui-real/src/components/button"');
  });

  // The link is `packages/ui`; the components folder inside the package is a link too.
  it("reads a components folder that is a link inside it, by the real path of both", () => {
    const button = shadcnTemplateRepo["packages/ui/src/components/button.tsx"] as string;
    const { root, real } = linkedRepo({
      [`${REAL}/src/components/button.tsx`]: null,
      [`${REAL}/src/primitives/button.tsx`]: button,
      "apps/web/app/page.tsx": '"use client";\nimport { Button } from "@workspace/ui/primitives/button";\n',
    });
    symlinkSync("src/primitives", path.join(root, REAL, "primitives"));
    // As `init` passes it: the Setup's folder, spelled through both links.
    expect(run(root, { components: "packages/ui/primitives" }).ok).toBe(true);
    const list = listOf(root);
    expect(list.designSystem).toEqual([REAL]);
    expect(list.components).toEqual({ [REAL]: `${REAL}/src/primitives` });
    expect(Object.keys(list.modules)).toEqual([`${REAL}/src/primitives/button.tsx`]);

    const page = path.join(real, "apps/web/app/page.tsx");
    expect(runLoader(readFileSync(page, "utf8"), page, readers(real)).code).toContain('from "@repo/loupe/adapters/ds/button"');
    expect(runGenerate({ out: ROOTS.out, check: true, verbose: false }, root).ok).toBe(true);
  });

  it("reads a components folder told through the link when the design system is named by where it leads", () => {
    const { root } = linkedRepo();
    expect(run(root, { designSystem: REAL, components: "packages/ui/src/components" }).ok).toBe(true);
    expect(listOf(root).components).toEqual({ [REAL]: `${REAL}/src/components` });
    expect(run(root, { components: "packages/ui/src/components" }).ok).toBe(true);
    expect(listOf(root).components).toEqual({ [REAL]: `${REAL}/src/components` });
  });

  it("is refused where the link leads out of the repo, and nothing is read or written", () => {
    const outside = makeRepo(moved(shadcnTemplateRepo, "packages/ui", REAL), {});
    const root = makeRepo({ ...moved(shadcnTemplateRepo, "packages/ui", REAL), "pnpm-workspace.yaml": WORKSPACE }, shadcnTemplateRepo);
    linkTo(path.join(outside, REAL), path.join(root, "packages/ui"));
    const [before, outsideBefore] = [tree(root), tree(outside)];
    for (const check of [false, true]) {
      expect(() => run(root, { check })).toThrow(`--design-system packages/ui is a link that leads out of the repo at ${root}`);
    }
    expect(tree(root)).toEqual(before);
    expect(tree(outside)).toEqual(outsideBefore);
  });

  it("is refused where a link on the way leads it out of the repo", () => {
    const outside = makeRepo(moved(shadcnTemplateRepo, "packages/ui", "ui"), {});
    const root = makeRepo({ ...moved(shadcnTemplateRepo, "packages/ui", REAL), "pnpm-workspace.yaml": WORKSPACE }, shadcnTemplateRepo);
    symlinkSync(outside, path.join(root, "vendor"));
    linkTo("../vendor/ui", path.join(root, "packages/ui"));
    expect(() => run(root)).toThrow("is a link that leads out of the repo");
    expect(() => run(root, { designSystem: "vendor/ui" })).toThrow("is a link that leads out of the repo");
  });

  it("is refused where the link leads to the repo's root", () => {
    const root = makeRepo({ ...moved(shadcnTemplateRepo, "packages/ui", REAL), "pnpm-workspace.yaml": WORKSPACE }, shadcnTemplateRepo);
    linkTo("..", path.join(root, "packages/ui"));
    expect(() => run(root)).toThrow("is a link to the repo root");
  });

});

// The root app owns only its own package's files, and a design system behind a link is a package of its own.
describe("a design-system package that is a link, under an app at the workspace root", () => {
  it("leaves an app at the workspace root its own package's files alone", () => {
    const realDs = "libs/design-system-real";
    const root = makeRepo(
      {
        ...moved(rootAppRepo, "packages/design-system", realDs),
        "app/page.tsx":
          '"use client";\nimport { Button } from "../packages/design-system/components/ui/button";\nimport { RowMenu } from "../components/row-menu";\n',
      },
      rootAppRepo,
    );
    linkTo(path.join("..", realDs), path.join(root, "packages/design-system"));
    const options = { out: "packages/loupe", designSystem: "packages/design-system", app: ".", specifier: "@repo/loupe", check: false, verbose: false };
    expect(runGenerate(options, root).ok).toBe(true);
    const list = listOf(root);
    expect(list.app).toEqual([""]);
    expect(list.designSystem).toEqual([realDs]);
    expect(Object.keys(list.modules)).toEqual(["components/row-menu.tsx", `${realDs}/components/ui/button.tsx`]);
    // The design system is mirrored under ds/ alone, never under the app's.
    const meta = filesUnder(path.join(root, "packages/loupe/meta"));
    expect(meta.filter((file) => file.startsWith("app/libs") || file.startsWith("app/packages"))).toEqual([]);
    expect(meta).toContain("ds/ui/button.tsx.json");
    expect(runGenerate({ out: options.out, check: true, verbose: false }, root).ok).toBe(true);

    const real = realpathSync(root);
    const page = path.join(real, "app/page.tsx");
    const { code } = runLoader(readFileSync(page, "utf8"), page, readers(real));
    expect(code).toContain('from "@repo/loupe/adapters/ds/ui/button"');
    expect(code).toContain('from "@repo/loupe/adapters/app/components/row-menu"');
  });
});

describe("the Setup of a design system that is a link", () => {
  it("names a folder by where it really is, whichever way it is spelled", () => {
    const { root } = linkedRepo();
    expect(realFolderOf(root, "packages/ui")).toBe(REAL);
    expect(realFolderOf(root, REAL)).toBe(REAL);
    expect(realFolderOf(root, "packages/nowhere")).toBe("packages/nowhere");
    expect(sameFolder(root, "packages/ui", REAL)).toBe(true);
    expect(sameFolder(root, path.join(root, "packages/ui"), "libs/ui-real/")).toBe(true);
    expect(sameFolder(root, "packages/ui", "apps/web")).toBe(false);
    symlinkSync("..", path.join(root, "packages/up"));
    expect(realFolderOf(root, "packages/up")).toBe(".");
  });

  it("is the package as the workspace lists it, and either name picks it when the app depends on several", () => {
    const { root } = linkedRepo({
      "packages/other/package.json": { name: "@workspace/other", dependencies: { "class-variance-authority": "^0.7.1" } },
      "packages/other/components.json": {},
      "packages/other/tsconfig.json": {},
      "packages/other/components/card.tsx": "export function Card() {\n  return null;\n}\n",
      "apps/web/package.json": {
        ...(shadcnTemplateRepo["apps/web/package.json"] as object),
        dependencies: { "@workspace/ui": "workspace:*", "@workspace/other": "workspace:*", next: "16.3.6", react: "19.3.1" },
      },
    });
    expect(detectSetup(root, { app: "apps/web" })).toMatchObject({ refused: "Several design systems; pass the one to check." });
    for (const named of ["packages/ui", REAL]) {
      expect(detectSetup(root, { app: "apps/web", designSystem: named })).toMatchObject({ setup: { designSystem: { dir: "packages/ui" } } });
    }
  });

  it("refuses a design system a link leads out of the repo, reading nothing of it", () => {
    const outside = makeRepo(moved(shadcnTemplateRepo, "packages/ui", REAL), {});
    const root = makeRepo({ ...moved(shadcnTemplateRepo, "packages/ui", REAL), "pnpm-workspace.yaml": WORKSPACE }, shadcnTemplateRepo);
    linkTo(path.join(outside, REAL), path.join(root, "packages/ui"));
    expect(detectSetup(root, { app: "apps/web" })).toMatchObject({
      refused: "packages/ui is a link that leads out of the repo, and Loupe reads only inside it: it can't be the design system.",
    });
  });
});

describe("loupe init, check and doctor on a design system that is a link", () => {
  const workspace = "packages:\n  - apps/*\n  - packages/*\n  - packages/design-system\n";

  /** `installable` with its design system moved to `libs/design-system`, which `packages/design-system` links to. */
  function installableLinked(to: (root: string) => string): string {
    const root = makeRepo({ ...moved(installable, "packages/design-system", "libs/design-system"), "pnpm-workspace.yaml": workspace }, installable);
    linkTo(to(root), path.join(root, "packages/design-system"));
    git(root, "init", "-q", "-b", "main");
    commit(root, "start");
    return root;
  }

  it("init records the design system where it really is, and the check and doctor read it back", async () => {
    const root = installableLinked(() => "../libs/design-system");
    const init = await cli(root, ["init"]);
    expect(init.text).toContain("Result: works here.");
    expect(init.code).toBe(0);
    const list = listOf(root);
    expect(list.designSystem).toEqual(["libs/design-system"]);
    expect(list.components).toEqual({ "libs/design-system": "libs/design-system/components" });
    expect(Object.keys(list.modules)).toEqual(["libs/design-system/components/ui/button.tsx"]);
    // The Setup is still the package as the workspace lists it.
    expect(detectSetup(root)).toMatchObject({ setup: { designSystem: { dir: "packages/design-system" } } });

    link(root);
    commit(root, "init");
    expect(runGenerate({ out: "packages/loupe", check: true, verbose: false }, root).ok).toBe(true);
    const before = tree(root);
    const doctor = await cli(root, ["doctor"]);
    expect(doctor.text).toContain("Result: healthy. loupe doctor changed nothing.");
    expect(doctor.code).toBe(0);
    expect(tree(root)).toEqual(before);

    // `loupe check --design-system` takes the package by either name.
    for (const named of ["packages/design-system", "libs/design-system"]) {
      const lines: string[] = [];
      const check = await checkCompatibility({
        cwd: root,
        app: "apps/web",
        designSystem: named,
        mode: "full",
        asks: false,
        nodeVersion: "22.22.2",
        io: { out: (line) => lines.push(line), err: (line) => lines.push(line), ask: async () => "" },
      });
      expect(check.ok, lines.join("\n")).toBe(true);
    }
  });

  it("init writes nothing where the link leads out of the repo", async () => {
    const outside = makeRepo(moved(installable, "packages/design-system", "libs/design-system"), {});
    const root = installableLinked(() => path.join(outside, "libs/design-system"));
    const before = tree(root);
    const init = await cli(root, ["init"]);
    expect(init.code).not.toBe(0);
    expect(init.text).toContain("packages/design-system is a link that leads out of the repo");
    expect(tree(root)).toEqual(before);
    expect(git(root, "status", "--porcelain")).toBe("");
  });
});
