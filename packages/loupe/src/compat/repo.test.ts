import { tmpdir } from "node:os";
import path, { join } from "node:path";
import { describe, expect, it } from "vitest";
import { packageManagerFor } from "../package-manager/package-manager.js";
import { npm } from "../package-manager/npm.js";
import {
  declaredRange,
  detectPackageManager,
  devCommand,
  filesImporting,
  findRepoRoot,
  findWorkspace,
  type PackageManagerName,
  type PackageManagerSign,
  readJson,
  readWorkspace,
  repoRootAbove,
  repoRootOrHere,
  workspacePackages,
} from "./repo.js";
import {
  APP_LEDGER,
  cvaRepo,
  type Files,
  installable,
  makeRepo,
  mjsConfigRepo,
  noBiomeRepo,
  noWorkspaceRepo,
  noDesignSystemRepo,
  ownComponentsRepo,
  radixRepo,
  rootAppRepo,
  severalAppsRepo,
  shadcnTemplateRepo,
  srcLayoutRepo,
  supportedRepo,
  withBom,
} from "./repo.fixture.js";

describe("reading pnpm-workspace.yaml", () => {
  it("keeps going past comments and blank lines, and normalises patterns", () => {
    const root = makeRepo({
      "pnpm-workspace.yaml": "packages:\n# apps\n  - ./apps/*\n\n  - 'packages/*/'\n",
    });
    expect(readWorkspace(root)).toEqual({ kind: "pnpm", patterns: ["apps/*", "packages/*"] });
  });

  it("expands globs inside a segment and in the middle of a path", () => {
    const root = makeRepo({
      "pnpm-workspace.yaml": "packages:\n  - packages/design-*\n  - services/*/web\n",
      "services/shop/web/package.json": { name: "shop-web" },
      "services/shop/api/package.json": { name: "shop-api" },
    });
    const dirs = workspacePackages(root, readWorkspace(root)).map((p) => p.dir);
    expect(dirs).toEqual([".", "packages/design-system", "services/shop/web"]);
  });

  it("counts the root, which pnpm does whether or not packages lists it, and no other manager does", () => {
    const files = { "package.json": { name: "shop", workspaces: ["packages/*"] } };
    const pnpm = makeRepo({ ...files, "pnpm-workspace.yaml": "packages:\n  - packages/*\n" });
    expect(workspacePackages(pnpm, readWorkspace(pnpm)).map((p) => p.dir)).toEqual([".", "packages/design-system"]);
    const npm = makeRepo({ ...files, "packages/design-system/package.json": { name: "design-system" } }, {});
    expect(readWorkspace(npm).kind).toBe("npm");
    expect(workspacePackages(npm, readWorkspace(npm)).map((p) => p.dir)).toEqual(["packages/design-system"]);
  });
});

describe("finding next dev in the dev script", () => {
  it("follows a local script run through the package manager", () => {
    expect(devCommand({ dev: "pnpm dev:next", "dev:next": "next dev --turbopack" })).toEqual({
      script: "dev:next",
      runtime: "node",
      webpack: false,
    });
  });

  it("does not read --webpack-something as --webpack", () => {
    expect(devCommand({ dev: "next dev --webpack-stats" })?.webpack).toBe(false);
  });
});

describe("the root a command takes", () => {
  it("is findRepoRoot's, and the folder itself where that would throw", () => {
    const root = makeRepo({ "app/page.tsx": "", "package.json": { name: "shop" } }, {});
    expect(() => findRepoRoot(`${root}/app`)).toThrow(/No git repository above/);
    expect(repoRootOrHere(`${root}/app`)).toBe(path.join(root, "app"));
  });

  it("is where .git is for one app with no workspace, from any folder of it", () => {
    const root = makeRepo({ ".git/HEAD": "ref: refs/heads/main\n", "app/page.tsx": "", "package.json": { name: "shop" } }, {});
    expect(repoRootOrHere(`${root}/app`)).toBe(root);
  });

  it("is the pnpm root from an app whose own package.json declares workspaces", () => {
    const root = makeRepo(
      {
        "pnpm-workspace.yaml": "packages:\n  - apps/*\n",
        "apps/web/package.json": { name: "web", workspaces: ["local/*"] },
        "apps/web/app/page.tsx": "",
      },
      {},
    );
    for (const from of ["apps/web", "apps/web/app"]) expect(repoRootOrHere(`${root}/${from}`)).toBe(root);
  });
});

describe("the root rule", () => {
  it("is the nearest workspace file, a pnpm-workspace.yaml first, else the top of the git repository", () => {
    const pnpm = makeRepo({ ".git/HEAD": "", "apps/web/package.json": { name: "web", workspaces: ["local/*"] } });
    expect(repoRootAbove(`${pnpm}/apps/web/app`)).toBe(pnpm);
    const npm = makeRepo({ ".git/HEAD": "", "tools/package.json": { workspaces: ["packages/*"] }, "tools/packages/a/x.ts": "" }, {});
    expect(repoRootAbove(`${npm}/tools/packages/a`)).toBe(path.join(npm, "tools"));
    const single = makeRepo({}, noWorkspaceRepo);
    expect(repoRootAbove(`${single}/app`)).toBe(single);
    expect(repoRootAbove(makeRepo({ "app/page.tsx": "" }, {}))).toBeUndefined();
  });
});

describe("which package manager a repo uses", () => {
  const WORKSPACE_FILE: PackageManagerSign = { file: "pnpm-workspace.yaml", name: "pnpm" };
  const PNPM_LOCK: PackageManagerSign = { file: "pnpm-lock.yaml", name: "pnpm" };
  const NPM_LOCK: PackageManagerSign = { file: "package-lock.json", name: "npm" };
  const SHRINKWRAP: PackageManagerSign = { file: "npm-shrinkwrap.json", name: "npm" };
  /** The root package.json of `repo`, with `packageManager` set. */
  const withField = (repo: Files, packageManager: unknown): Files => ({
    "package.json": { ...(repo["package.json"] as object), packageManager },
  });
  const npmWorkspaces: Files = { "package.json": { name: "root", private: true, workspaces: ["apps/*", "packages/*"] } };

  type Row = [what: string, repo: Files, files: Files, name: PackageManagerName | null, field: string | null, signs: PackageManagerSign[]];

  // The fixture repos as they are: `supportedRepo` has pnpm's workspace file alone, and those built on `installable`
  // its lockfile too.
  it.each<Row>([
    ["supportedRepo", supportedRepo, {}, "pnpm", null, [WORKSPACE_FILE]],
    ["installable", installable, {}, "pnpm", null, [PNPM_LOCK, WORKSPACE_FILE]],
    ["shadcnTemplateRepo, by its field", shadcnTemplateRepo, {}, "pnpm", "pnpm@11.25.0", [PNPM_LOCK, WORKSPACE_FILE]],
    ["cvaRepo", cvaRepo, {}, "pnpm", null, [PNPM_LOCK, WORKSPACE_FILE]],
    ["radixRepo", radixRepo, {}, "pnpm", null, [PNPM_LOCK, WORKSPACE_FILE]],
    ["mjsConfigRepo", mjsConfigRepo, {}, "pnpm", null, [PNPM_LOCK, WORKSPACE_FILE]],
    ["srcLayoutRepo", srcLayoutRepo, {}, "pnpm", null, [PNPM_LOCK, WORKSPACE_FILE]],
    ["noBiomeRepo", noBiomeRepo, {}, "pnpm", null, [PNPM_LOCK, WORKSPACE_FILE]],
    ["severalAppsRepo", severalAppsRepo, {}, "pnpm", null, [PNPM_LOCK, WORKSPACE_FILE]],
    ["rootAppRepo", rootAppRepo, {}, "pnpm", null, [PNPM_LOCK, WORKSPACE_FILE]],
    ["noDesignSystemRepo", noDesignSystemRepo, {}, "pnpm", null, [PNPM_LOCK, WORKSPACE_FILE]],
    ["ownComponentsRepo", ownComponentsRepo, {}, "pnpm", null, [PNPM_LOCK, WORKSPACE_FILE]],
    ["noWorkspaceRepo, which has no sign at all", noWorkspaceRepo, {}, null, null, []],
  ])("%s", (_, repo, files, name, field, signs) => {
    expect(detectPackageManager(makeRepo(files, repo))).toEqual({ name, field, signs });
  });

  // The rule (ADR 0015): the field wins; without it the signs decide, when they agree.
  it.each<Row>([
    ["a pnpm workspace with its lockfile", supportedRepo, { "pnpm-lock.yaml": "" }, "pnpm", null, [PNPM_LOCK, WORKSPACE_FILE]],
    ["the field over a lockfile that disagrees", supportedRepo, { ...withField(supportedRepo, "pnpm@10.18.3"), "package-lock.json": "{}" }, "pnpm", "pnpm@10.18.3", [WORKSPACE_FILE, NPM_LOCK]],
    ["the field written without a version", supportedRepo, withField(supportedRepo, "pnpm"), "pnpm", "pnpm", [WORKSPACE_FILE]],
    ["a field that isn't a string, read as none", supportedRepo, withField(supportedRepo, 10), "pnpm", null, [WORKSPACE_FILE]],
    ["an empty field, read as none", supportedRepo, withField(supportedRepo, ""), "pnpm", null, [WORKSPACE_FILE]],
    ["one app under pnpm", noWorkspaceRepo, { "pnpm-lock.yaml": "" }, "pnpm", null, [PNPM_LOCK]],
    ["one app under npm", noWorkspaceRepo, { "package-lock.json": "{}" }, "npm", null, [NPM_LOCK]],
    ["one app under npm, by its shrinkwrap", noWorkspaceRepo, { "npm-shrinkwrap.json": "{}" }, "npm", null, [SHRINKWRAP]],
    ["one app under npm, by both its lockfiles", noWorkspaceRepo, { "package-lock.json": "{}", "npm-shrinkwrap.json": "{}" }, "npm", null, [NPM_LOCK, SHRINKWRAP]],
    ["one app under yarn", noWorkspaceRepo, { "yarn.lock": "" }, "yarn", null, [{ file: "yarn.lock", name: "yarn" }]],
    ["one app under bun, by its text lockfile", noWorkspaceRepo, { "bun.lock": "" }, "bun", null, [{ file: "bun.lock", name: "bun" }]],
    ["one app under bun, by both its lockfiles", noWorkspaceRepo, { "bun.lock": "", "bun.lockb": "" }, "bun", null, [{ file: "bun.lock", name: "bun" }, { file: "bun.lockb", name: "bun" }]],
    ["one app by its field alone", noWorkspaceRepo, withField(noWorkspaceRepo, "npm@11.6.2"), "npm", "npm@11.6.2", []],
    ["npm workspaces with npm's lockfile", supportedRepo, { ...npmWorkspaces, "pnpm-workspace.yaml": null, "package-lock.json": "{}" }, "npm", null, [NPM_LOCK]],
  ])("is decided for %s", (_, repo, files, name, field, signs) => {
    expect(detectPackageManager(makeRepo(files, repo))).toEqual({ name, field, signs });
  });

  it.each<Row>([
    ["two lockfiles and no field", noWorkspaceRepo, { "package-lock.json": "{}", "yarn.lock": "" }, null, null, [NPM_LOCK, { file: "yarn.lock", name: "yarn" }]],
    ["a shrinkwrap beside a yarn.lock", noWorkspaceRepo, { "npm-shrinkwrap.json": "{}", "yarn.lock": "" }, null, null, [SHRINKWRAP, { file: "yarn.lock", name: "yarn" }]],
    ["workspaces in package.json and no lockfile", supportedRepo, { ...npmWorkspaces, "pnpm-workspace.yaml": null }, null, null, []],
    ["a field that names a package manager Loupe doesn't know", noWorkspaceRepo, { ...withField(noWorkspaceRepo, "deno@2.5.0"), "package-lock.json": "{}" }, null, "deno@2.5.0", [NPM_LOCK]],
  ])("is not decided for %s, and says what was seen", (_, repo, files, name, field, signs) => {
    expect(detectPackageManager(makeRepo(files, repo))).toEqual({ name, field, signs });
  });

  // A pnpm-workspace.yaml beside another sign, or under a field that names another: still read as a pnpm workspace, and
  // only npm's adapter comes back, for the field that names it. The check refuses each (ADR 0015).
  it.each<Row>([
    ["a pnpm workspace beside a stray package-lock.json", supportedRepo, { "package-lock.json": "{}" }, null, null, [WORKSPACE_FILE, NPM_LOCK]],
    ["a pnpm workspace beside a stray yarn.lock and bun.lock", supportedRepo, { "yarn.lock": "", "bun.lock": "" }, null, null, [WORKSPACE_FILE, { file: "yarn.lock", name: "yarn" }, { file: "bun.lock", name: "bun" }]],
    ["a pnpm workspace whose field names yarn", supportedRepo, withField(supportedRepo, "yarn@4.9.1"), "yarn", "yarn@4.9.1", [WORKSPACE_FILE]],
    ["a pnpm workspace whose field names npm", supportedRepo, withField(supportedRepo, "npm@11.6.2"), "npm", "npm@11.6.2", [WORKSPACE_FILE]],
    ["a pnpm workspace whose field names none Loupe knows", supportedRepo, withField(supportedRepo, "deno@2.5.0"), null, "deno@2.5.0", [WORKSPACE_FILE]],
  ])("is detected for %s, which no longer installs with pnpm", (_, repo, files, name, field, signs) => {
    const root = makeRepo(files, repo);
    const detected = detectPackageManager(root);
    expect(detected).toEqual({ name, field, signs });
    expect(readWorkspace(root).kind).toBe("pnpm");
    expect(packageManagerFor(detected)).toBe(name === "npm" ? npm : null);
  });
});

// Visual Studio and Notepad save a UTF-8 file with one. Node, npm and pnpm read such a package.json; `JSON.parse` throws on it.
describe("a package.json saved with a byte order mark", () => {
  it("is read as it is without one, and one that isn't JSON still reads as missing", () => {
    const json = { name: "shop", packageManager: "pnpm@10.18.3", dependencies: { next: "16.3.6" } };
    const root = makeRepo({ "package.json": withBom(json), "plain/package.json": json, "broken/package.json": withBom("{ not json") }, {});
    expect(readJson(`${root}/package.json`)).toEqual(json);
    expect(readJson(`${root}/package.json`)).toEqual(readJson(`${root}/plain/package.json`));
    expect(readJson(`${root}/broken/package.json`)).toBeUndefined();
    expect(readJson(`${root}/none/package.json`)).toBeUndefined();
  });

  /** An npm workspace in `shop`, declared by a marked package.json, inside a larger git repository. */
  const shopInside = () =>
    makeRepo(
      {
        ".git/HEAD": "ref: refs/heads/main\n",
        "shop/package.json": withBom({ name: "shop", workspaces: ["apps/*"] }),
        "shop/apps/web/package.json": { name: "web" },
        "shop/apps/web/app/page.tsx": "",
      },
      {},
    );
  const folders = ["shop", "shop/apps/web", "shop/apps/web/app"];

  it("declares the workspace, from any folder of it", () => {
    const root = shopInside();
    for (const from of folders) expect(findWorkspace(`${root}/${from}`), from).toBe(`${root}/shop`);
  });

  // The root rule takes a pnpm workspace above first, so it only reaches this one where none sits above the temp folder.
  it.skipIf(findWorkspace(tmpdir()) !== undefined)("declares the root a command takes, not the git repository around it", () => {
    const root = shopInside();
    for (const from of folders) {
      expect(repoRootOrHere(`${root}/${from}`), from).toBe(path.join(root, "shop"));
      expect(findRepoRoot(`${root}/${from}`), from).toBe(path.join(root, "shop"));
    }
  });

  it("names the package manager, by its packageManager field over a lockfile that disagrees", () => {
    const json = { ...(noWorkspaceRepo["package.json"] as object), packageManager: "npm@11.6.2" };
    const marked = makeRepo({ "package.json": withBom(json), "yarn.lock": "" }, noWorkspaceRepo);
    expect(detectPackageManager(marked)).toEqual({ name: "npm", field: "npm@11.6.2", signs: [{ file: "yarn.lock", name: "yarn" }] });
    expect(detectPackageManager(marked)).toEqual(detectPackageManager(makeRepo({ "package.json": json, "yarn.lock": "" }, noWorkspaceRepo)));
  });

  it("names the workspace's packages, and is read as one of them", () => {
    const web = { name: "web", dependencies: { next: "16.3.6" } };
    const root = makeRepo(
      {
        "package.json": withBom({ name: "root", workspaces: { packages: ["./apps/*/"] } }),
        "apps/web/package.json": withBom(web),
        "apps/docs/package.json": { name: "docs" },
      },
      {},
    );
    const workspace = readWorkspace(root);
    expect(workspace).toEqual({ kind: "npm", patterns: ["apps/*"] });
    expect(workspacePackages(root, workspace).map((p) => [p.dir, p.json])).toEqual([
      ["apps/docs", { name: "docs" }],
      ["apps/web", web],
    ]);
  });
});

// pnpm reads such a file. With `packages:` on its first line, the mark would hide the key, and no package would be listed.
describe("a pnpm-workspace.yaml saved with a byte order mark", () => {
  const yaml = "packages:\n  - apps/*\n  - packages/*\n";

  it.each([
    ["LF", yaml],
    ["CRLF", yaml.replaceAll("\n", "\r\n")],
  ])("lists the packages it lists without one, with %s line endings", (_, text) => {
    const marked = makeRepo({ "pnpm-workspace.yaml": withBom(text) });
    expect(readWorkspace(marked)).toEqual({ kind: "pnpm", patterns: ["apps/*", "packages/*"] });
    expect(workspacePackages(marked, readWorkspace(marked)).map((p) => p.dir)).toContain("apps/web");
  });
});

describe("the files that import a design system", () => {
  const importing = 'import { Button } from "@repo/design-system";\n';
  const files = {
    "app/page.tsx": importing,
    "components/row.tsx": importing,
    "apps/web/package.json": { name: "web" },
    "apps/web/app/page.tsx": importing,
    "features/billing/package.json": {},
    "features/billing/total.tsx": importing,
    ".storybook/preview.tsx": importing,
  };

  it("are the app's own for an app at the workspace root: none of another package's, nor a dot folder's", () => {
    const abs = makeRepo(files, {});
    expect(filesImporting({ dir: ".", abs, json: {} }, ["@repo/design-system"])).toBe(2);
  });

  it("are every file inside an app below the root", () => {
    const abs = join(makeRepo({ "apps/web/nested/package.json": {}, "apps/web/nested/a.tsx": importing }, files), "apps/web");
    expect(filesImporting({ dir: "apps/web", abs, json: {} }, ["@repo/design-system"])).toBe(2);
  });
});

describe("the range a package.json declares", () => {
  it("is in dependencies before devDependencies, and only a string names one", () => {
    expect(declaredRange({ dependencies: { next: "^16" }, devDependencies: { next: "^15" } }, "next")).toBe("^16");
    expect(declaredRange({ devDependencies: { next: "^15" } }, "next")).toBe("^15");
    expect(declaredRange({ dependencies: { react: "^19" } }, "next")).toBeUndefined();
    expect(declaredRange({ dependencies: { next: { range: "^16" } as unknown as string } }, "next")).toBeUndefined();
  });
});

// pnpm 11 writes the file into a single app with its settings alone (ADR 0017).
describe("a pnpm-workspace.yaml with no packages", () => {
  const SETTINGS = "allowBuilds:\n  unrs-resolver: false\n";

  it("is no workspace, and still a sign of pnpm", () => {
    const root = makeRepo({ "pnpm-workspace.yaml": SETTINGS, "package.json": { name: "shop" } }, {});
    expect(readWorkspace(root)).toEqual({ kind: "none" });
    expect(findWorkspace(root)).toBeUndefined();
    expect(detectPackageManager(root)).toMatchObject({ name: "pnpm" });
  });

  it.each(["packages:\n", "packages: []\n", "packages: [ ] # none yet\n", "packages: null\n", "packages: # none yet\n  # - apps/*\n\nallowBuilds:\n  - sharp\n"])("is one that lists none too: %j", (yaml) => {
    expect(readWorkspace(makeRepo({ "pnpm-workspace.yaml": yaml, "package.json": {} }, {}))).toEqual({ kind: "none" });
  });

  it.each(["packages: [apps/*]\n", 'packages:\n  ["apps/*"]\n', "packages:\n  &apps\n  - apps/*\n", "packages: # all\n\n  # the apps\n  - apps/*\n", '"packages":\r\n- apps/*\r\n'])("is not one that lists any, however: %j", (yaml) => {
    expect(readWorkspace(makeRepo({ "pnpm-workspace.yaml": yaml, "package.json": {} }, {})).kind).toBe("pnpm");
  });

  it("gives way to the package.json's workspaces, which npm reads", () => {
    const root = makeRepo({ "pnpm-workspace.yaml": SETTINGS, "package.json": { workspaces: ["packages/*"] } }, {});
    expect(readWorkspace(root)).toEqual({ kind: "npm", patterns: ["packages/*"] });
  });

  it("is passed over for a repo's root: a workspace above it comes first, then git", () => {
    const app = { "apps/web/pnpm-workspace.yaml": SETTINGS, "apps/web/package.json": {} };
    const workspace = makeRepo({ ...app, "pnpm-workspace.yaml": "packages:\n  - apps/*\n" }, {});
    expect(repoRootAbove(`${workspace}/apps/web`)).toBe(workspace);
    const plain = makeRepo({ ...app, ".git/HEAD": "" }, {});
    expect(repoRootAbove(`${plain}/apps/web`)).toBe(plain);
  });

  it("is the root where there is no git repository, unless Loupe is installed above it", () => {
    const root = makeRepo({ "pnpm-workspace.yaml": SETTINGS, "app/page.tsx": "" }, {});
    expect(repoRootAbove(`${root}/app`)).toBe(root);
    // As a container that copies an app without its .git has it, under npm.
    const copied = makeRepo({ [APP_LEDGER]: "{}", "app/page.tsx": "" }, {});
    expect(repoRootAbove(`${copied}/app`)).toBe(copied);
    expect(repoRootAbove(`${copied}/loupe`)).toBe(copied);
  });
});
