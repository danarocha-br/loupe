import { tmpdir } from "node:os";
import { describe, expect, it } from "vitest";
import { declaredRange, devCommand, findRepoRoot, findWorkspace, readJson, readWorkspace, repoRootOrHere, workspacePackages } from "./repo.js";
import { makeRepo, withBom } from "./repo.fixture.js";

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
    expect(repoRootOrHere(`${root}/app`)).toBe(`${root}/app`);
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
      expect(repoRootOrHere(`${root}/${from}`), from).toBe(`${root}/shop`);
      expect(findRepoRoot(`${root}/${from}`), from).toBe(`${root}/shop`);
    }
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

describe("the range a package.json declares", () => {
  it("is in dependencies before devDependencies, and only a string names one", () => {
    expect(declaredRange({ dependencies: { next: "^16" }, devDependencies: { next: "^15" } }, "next")).toBe("^16");
    expect(declaredRange({ devDependencies: { next: "^15" } }, "next")).toBe("^15");
    expect(declaredRange({ dependencies: { react: "^19" } }, "next")).toBeUndefined();
    expect(declaredRange({ dependencies: { next: { range: "^16" } as unknown as string } }, "next")).toBeUndefined();
  });
});
