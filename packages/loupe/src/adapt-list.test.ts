import { mkdirSync, mkdtempSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { isAppFile, isInside, leadsOut, parseAdaptList } from "./adapt-list.js";
import { sourceFiles } from "./meta/sources.js";

const list = (fields: Record<string, unknown>) =>
  JSON.stringify({ app: ["apps/web"], designSystem: ["packages/ui"], modules: {}, ...fields });

describe("parseAdaptList", () => {
  it("reads a format 2 file's components folder", () => {
    const parsed = parseAdaptList(list({ formatVersion: 2, components: { "packages/ui": "packages/ui/src/components/" } }));
    expect(parsed).toMatchObject({ formatVersion: 2, components: { "packages/ui": "packages/ui/src/components" } });
  });

  it("reads a format 1 file, which names none, as <root>/components", () => {
    expect(parseAdaptList(list({ formatVersion: 1 }))).toMatchObject({
      formatVersion: 1,
      components: { "packages/ui": "packages/ui/components" },
    });
  });

  it("takes a design system that is its own components folder", () => {
    expect(parseAdaptList(list({ formatVersion: 2, components: { "packages/ui": "packages/ui" } })).components).toEqual({
      "packages/ui": "packages/ui",
    });
  });

  it.each([
    [{ formatVersion: 3 }, "formatVersion is 3, this Loupe reads 1 and 2"],
    [{ formatVersion: 2 }, "components must be an object"],
    [{ formatVersion: 2, components: [] }, "components must be an object"],
    [{ formatVersion: 2, components: { "packages/ui": 1 } }, 'components["packages/ui"] must be a path'],
    [{ formatVersion: 2, components: {} }, 'components must name the components folder of "packages/ui"'],
    [
      { formatVersion: 2, components: { "packages/ui": "packages/ui/c", "packages/x": "packages/x" } },
      'components["packages/x"] names no designSystem root',
    ],
    [{ formatVersion: 2, components: { "packages/ui": "packages/uikit/components" } }, 'components["packages/ui"] must be inside it'],
  ])("refuses %j", (fields, reason) => {
    expect(() => parseAdaptList(list(fields), "x/adapt-list.json")).toThrow(reason);
  });

  // Its containment is read from the letters, so they must be plain: `..` leads out, and `//` places no source.
  it.each(["packages/ui/../other/components", "packages/ui//src/components", "packages/ui/./components", "/packages/ui/components"])(
    "refuses the components folder %s",
    (folder) => {
      const fields = { formatVersion: 2, components: { "packages/ui": folder } };
      expect(() => parseAdaptList(list(fields))).toThrow('components["packages/ui"] must be a plain path');
    },
  );
});

describe("leadsOut", () => {
  it.each(["..", "../x", "../..", "/elsewhere"])("says %s leads out of the folder it was taken from", (relative) => {
    expect(leadsOut(relative)).toBe(true);
  });

  it.each(["", ".", "x", "..x", "..x/y", "x/..y"])("says %j stays inside", (relative) => {
    expect(leadsOut(relative)).toBe(false);
  });
});

describe("an app at the repo root", () => {
  it("is written . and read as the repo-relative root, as ./ is", () => {
    expect(parseAdaptList(list({ formatVersion: 2, components: { "packages/ui": "packages/ui/components" }, app: ["."] })).app).toEqual([""]);
    expect(parseAdaptList(list({ formatVersion: 1, app: ["./"] })).app).toEqual([""]);
    expect(parseAdaptList(list({ formatVersion: 1, app: ["./apps/web/"] })).app).toEqual(["apps/web"]);
  });

  // The root is spelled one way: an empty or odd path, by hand, is refused rather than read as the whole repo.
  it.each(["", "/", "//", "./.", "././", "/apps/web", "apps/../web", "../web"])("refuses the app %j", (app) => {
    expect(() => parseAdaptList(list({ formatVersion: 1, app: [app] }))).toThrow('must be a plain path inside the repo, or "." for its root');
  });

  it("holds every path, as the root does", () => {
    expect(isInside("packages/ui/button.tsx", "")).toBe(true);
  });

  it("is never a design system's root, which would hold every app", () => {
    for (const root of [".", "./", ""]) {
      expect(() => parseAdaptList(list({ formatVersion: 1, designSystem: [root] }))).toThrow(
        "designSystem must not name the repo root",
      );
    }
  });

  // Folders with a package.json of their own, as the disk would say.
  const packages = new Set(["packages/ui", "packages/loupe", "packages/utils", "apps/web/vendor/kit", "features/billing/invoices"]);
  const own = (path: string, root: string) => isAppFile(path, root, (dir) => packages.has(dir));

  it("owns its files outside any package below it, any node_modules and any dot folder", () => {
    expect(own("app/page.tsx", "")).toBe(true);
    expect(own("components/ui/menu.tsx", "")).toBe(true);
    expect(own("middleware.ts", "")).toBe(true);
    expect(own("packages/ui/components/button.tsx", "")).toBe(false);
    expect(own("packages/loupe/adapters/app/row.tsx", "")).toBe(false);
    expect(own("packages/utils/badge.tsx", "")).toBe(false);
    expect(own("node_modules/.pnpm/x@1/node_modules/x/index.js", "")).toBe(false);
    expect(own(".storybook/preview.tsx", "")).toBe(false);
    // Below the top level too: a rule that read only the first folder would take these.
    expect(own("features/node_modules/lib/index.tsx", "")).toBe(false);
    expect(own("features/.cache/x.tsx", "")).toBe(false);
    expect(own("features/billing/invoices/table.tsx", "")).toBe(false);
    expect(own("features/billing/summary.tsx", "")).toBe(true);
    // A folder named packages that holds no package is the app's.
    expect(own("packages/notes.tsx", "")).toBe(true);
  });

  it("leaves an app below the root owning every file inside it, as it always has", () => {
    expect(own("apps/web/app/page.tsx", "apps/web")).toBe(true);
    expect(own("apps/web/vendor/kit/button.tsx", "apps/web")).toBe(true);
    expect(own("apps/webx/page.tsx", "apps/web")).toBe(false);
    expect(own("packages/utils/badge.tsx", "apps/web")).toBe(false);
  });
});

// The rule lives twice: the loader asks `isAppFile` of one path, `generate` and the layer status walk with
// `sourceFiles`' `ownPackageOnly`. One tree, with every way out nested below the top level, holds them equal.
describe("the two readings of an app at the root", () => {
  it("own the same files", () => {
    const root = mkdtempSync(path.join(tmpdir(), "loupe-root-app-"));
    const own = ["app/page.tsx", "components/row.tsx", "features/billing/summary.tsx", "deep/a/b/own.tsx"];
    const others = [
      "packages/ui/components/button.tsx",
      "features/billing/invoices/table.tsx",
      "deep/a/b/c/d.tsx",
      "features/node_modules/lib/index.tsx",
      "features/.cache/x.tsx",
      ".storybook/preview.tsx",
    ];
    for (const file of [...own, ...others]) {
      mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
      writeFileSync(path.join(root, file), "export {};\n");
    }
    for (const dir of ["", "packages/ui", "features/billing/invoices", "deep/a/b/c"]) {
      writeFileSync(path.join(root, dir, "package.json"), "{}");
    }
    const every = (readdirSync(root, { recursive: true }) as string[])
      .map((file) => file.split(path.sep).join("/"))
      .filter((file) => file.endsWith(".tsx"));
    const isPackage = (dir: string) => readdirSync(path.join(root, dir)).includes("package.json");
    const byPath = every.filter((file) => isAppFile(file, "", isPackage)).sort();
    const byWalk = sourceFiles([root], [], { ownPackageOnly: true })
      .map((file) => path.relative(root, file).split(path.sep).join("/"))
      .sort();
    expect(byPath).toEqual([...own].sort());
    expect(byWalk).toEqual(byPath);
  });
});
