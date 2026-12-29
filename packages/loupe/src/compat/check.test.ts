import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { run } from "../cli.js";
import { checkCompatibility } from "./check.js";
import { STATEMENT } from "./statement.js";
import { cvaRepo, type Files, makeRepo, noWorkspaceRepo, rootDesignSystem, shadcnTemplateRepo, snapshot, supportedRepo, jsonSavedWithBom, installable, sourcesSavedWithBom } from "./repo.fixture.js";
import { unsealable } from "../../test/any-system.mjs";

const LEDGER = "packages/loupe/loupe.ledger.json";

async function check(root: string, answers: string[] = [], argv: string[] = [], node = "22.22.2") {
  const out: string[] = [];
  const err: string[] = [];
  const questions: string[] = [];
  const code = await run(["check", ...argv], {
    out: (line) => out.push(line),
    err: (line) => err.push(line),
    ask: async (question) => {
      questions.push(question);
      return answers.shift() ?? "";
    },
    cwd: root,
    nodeVersion: node,
  });
  return { code, text: [...out, ...err].join("\n"), questions };
}

describe("loupe check on a supported repo", () => {
  it("shows every item as supported and asks nothing", async () => {
    const root = makeRepo();
    const { code, text, questions } = await check(root);
    expect(code).toBe(0);
    expect(questions).toEqual([]);
    expect(text).toContain("Compatibility check — apps/web");
    expect(text).toMatch(/✓ Next\.js 16\.3\.6, App Router, Turbopack dev +supported/);
    expect(text).toContain("React 19.3.0-canary-cbb046ab-20260731 (bundled by Next)");
    expect(text).toMatch(/✓ pnpm workspace +supported/);
    expect(text).toMatch(/✓ Design system @repo\/design-system \(shadcn on Base UI\) +supported/);
    expect(text).toMatch(/✓ TypeScript +supported/);
    expect(text).toMatch(/✓ Dev server runs on Node 22\.22\.2 +supported/);
    expect(text).toContain("Result: works here.");
    expect(text).not.toContain(STATEMENT);
  });

  it("says the same of a repo whose JSON files are saved with a byte order mark", async () => {
    const plain = await check(makeRepo());
    const marked = await check(makeRepo({}, jsonSavedWithBom(supportedRepo)));
    expect(marked.code).toBe(0);
    expect(marked.text).toMatch(/✓ Design system @repo\/design-system \(shadcn on Base UI\) +supported/);
    expect(marked).toEqual(plain);
  });

  it("says the same of a repo whose workspace file, Next config and root layout are saved with a byte order mark", async () => {
    const plain = await check(makeRepo({}, installable));
    const root = makeRepo({}, sourcesSavedWithBom(installable));
    const before = snapshot(root);
    const marked = await check(root);
    expect(marked.code).toBe(0);
    expect(marked).toEqual(plain);
    expect(snapshot(root)).toEqual(before);
  });

  it("supports a dev server on Bun", async () => {
    const root = makeRepo({
      "apps/web/package.json": {
        name: "web",
        scripts: { dev: "bun --bun next dev -p 3000 --turbopack" },
        dependencies: { next: "16.3.6", "@repo/design-system": "workspace:*" },
      },
    });
    const { code, text } = await check(root);
    expect(code).toBe(0);
    expect(text).toMatch(/✓ Dev server runs on Bun +supported/);
  });

  it("follows the dev script to the script that runs next dev", async () => {
    const root = makeRepo({
      "apps/web/package.json": {
        name: "web",
        scripts: {
          dev: 'concurrently "npm:next-dev" "npm:stripe"',
          "next-dev": "next dev --webpack",
          stripe: "stripe listen",
        },
        dependencies: { next: "16.3.6", "@repo/design-system": "workspace:*" },
      },
    });
    const { code, text } = await check(root, ["yes"]);
    expect(code).toBe(0);
    expect(text).toMatch(/! Dev server uses webpack/);
  });
});

describe("loupe check refusing", () => {
  it.each([
    ["15.5.0", /✗ Next\.js 15\.5\.0 +not supported/],
    ["17.0.0", /✗ Next\.js 17\.0\.0 +not supported/],
  ])("refuses Next.js %s", async (version, line) => {
    const root = makeRepo({ "apps/web/node_modules/next/package.json": { version } });
    const { code, text } = await check(root);
    expect(code).toBe(1);
    expect(text).toMatch(line);
    expect(text).toContain("Nothing was written.");
  });

  it("refuses an app with only the Pages Router", async () => {
    const root = makeRepo({ "apps/web/app/page.tsx": null, "apps/web/pages/index.tsx": "" });
    const { code, text } = await check(root, [], ["--app", "apps/web"]);
    expect(code).toBe(1);
    expect(text).toMatch(/✗ Pages Router only +not supported/);
  });

  describe("the workspace and its package manager", () => {
    const root = (fields: object = {}) => ({ name: "root", workspaces: ["apps/*", "packages/*"], ...fields });
    const npmWorkspace = { "pnpm-workspace.yaml": null, "package.json": root(), "package-lock.json": "{}" };

    it("takes an npm workspace as not tested yet, asking for a yes", async () => {
      const { code, text, questions } = await check(makeRepo(npmWorkspace), ["no"]);
      expect(code).toBe(1);
      expect(text).toMatch(/! npm workspace +not tested yet/);
      expect(questions).toEqual(["Continue? (yes/no)"]);
    });

    it("refuses an npm workspace that doesn't cover packages/*, naming where npm lists them", async () => {
      const { code, text } = await check(makeRepo({ ...npmWorkspace, "package.json": root({ workspaces: ["apps/*", "packages/design-system"] }) }));
      expect(code).toBe(1);
      expect(text).toMatch(/✗ npm workspace without packages\/\* +not supported/);
      expect(text).toContain("Fix: add `packages/*` to `workspaces` in the root package.json.");
    });

    it("refuses an npm workspace whose ! pattern leaves out the Product layer, and not one that leaves out another package", async () => {
      const refused = await check(makeRepo({ ...npmWorkspace, "package.json": root({ workspaces: { packages: ["./apps/*", "./packages/*", "!./packages/lou*"] } }) }));
      expect(refused.code).toBe(1);
      expect(refused.text).toMatch(/✗ npm workspace that leaves out packages\/loupe +not supported/);
      const other = await check(makeRepo({ ...npmWorkspace, "package.json": root({ workspaces: ["apps/*", "packages/*", "!packages/old"] }) }), ["no"]);
      expect(other.text).toMatch(/! npm workspace +not tested yet/);
    });

    it.each([
      ["yarn.lock", { "yarn.lock": "" }, "yarn repo"],
      ["bun, by the field", { "package.json": { ...(noWorkspaceRepo["package.json"] as object), packageManager: "bun@1.3.0" } }, "bun repo"],
      ["no lockfile", {}, "No lockfile"],
    ])("names the package manager of a single app too: %s", async (_, files, label) => {
      const { code, text } = await check(makeRepo(files, noWorkspaceRepo));
      expect(code).toBe(1);
      expect(text).toContain(`✗ ${label} `);
      expect(text).not.toContain("Loupe needs a pnpm or npm workspace");
    });

    it("refuses an install whose workspace is gone, whose Product layer nothing links", async () => {
      const { code, text } = await check(makeRepo({ "package-lock.json": "{}", [LEDGER]: "{}" }, noWorkspaceRepo));
      expect(code).toBe(1);
      expect(text).toMatch(/✗ No workspace +not supported/);
      expect(text).toContain("Loupe needs a pnpm or npm workspace: its Product layer is a workspace package.");
    });

    // Every repo with no Package manager, or whose workspace its Package manager doesn't read (ADR 0015).
    it.each<[what: string, files: Files, label: string, ...says: string[]]>([
      [
        "a lockfile that disagrees with pnpm-workspace.yaml",
        { "package-lock.json": "{}" },
        "Several package managers",
        "The repo root has pnpm-workspace.yaml (pnpm) and package-lock.json (npm), so Loupe can't tell which package manager installs it.",
        "Fix: delete what the repo doesn't use, or name the one it uses in packageManager in the root package.json.",
      ],
      [
        "three signs",
        { "pnpm-lock.yaml": "", "yarn.lock": "" },
        "Several package managers",
        "The repo root has pnpm-lock.yaml (pnpm), pnpm-workspace.yaml (pnpm) and yarn.lock (yarn),",
      ],
      [
        "no lockfile",
        { ...npmWorkspace, "package-lock.json": null },
        "No lockfile",
        "The repo root has no lockfile, so Loupe can't tell which package manager installs it.",
        "Fix: install the repo with pnpm or npm, or name the one it uses in packageManager in the root package.json.",
      ],
      [
        "yarn, by its lockfile",
        { ...npmWorkspace, "package-lock.json": null, "yarn.lock": "" },
        "yarn repo",
        "Loupe installs with pnpm or npm, and this repo uses yarn (yarn.lock).",
      ],
      [
        "bun, by its lockfile",
        { ...npmWorkspace, "package-lock.json": null, "bun.lock": "" },
        "bun repo",
        "Loupe installs with pnpm or npm, and this repo uses bun (bun.lock).",
      ],
      [
        "yarn, by the field, in a pnpm workspace",
        { "package.json": { name: "root", packageManager: "yarn@4.9.1" } },
        "yarn repo",
        "this repo uses yarn (packageManager in the root package.json).",
      ],
      [
        "a field that names none Loupe knows",
        { "package.json": { name: "root", packageManager: "deno@2.5.0" } },
        "Unknown package manager",
        "Loupe installs with pnpm or npm, and packageManager in the root package.json says deno@2.5.0.",
      ],
      [
        "workspaces in package.json under pnpm",
        { ...npmWorkspace, "package-lock.json": null, "pnpm-lock.yaml": "" },
        "npm workspace in a repo that uses pnpm",
        "The packages are listed in `workspaces` in the root package.json, and pnpm reads them from pnpm-workspace.yaml alone.",
        "Fix: list the packages, `packages/*` among them, in pnpm-workspace.yaml.",
      ],
      [
        "pnpm-workspace.yaml under npm",
        { "package.json": { name: "root", packageManager: "npm@11.6.0" } },
        "pnpm workspace in a repo that uses npm",
        "Fix: list the packages, `packages/*` among them, in `workspaces` in the root package.json.",
      ],
    ])("refuses %s, and says what to fix", async (_, files, label, ...says) => {
      const repo = makeRepo(files);
      const before = snapshot(repo);
      const { code, text, questions } = await check(repo);
      expect(code).toBe(1);
      expect(text).toContain(`✗ ${label} `);
      for (const line of says) expect(text).toContain(line);
      expect(questions).toEqual([]);
      expect(snapshot(repo)).toEqual(before);
    });

    it("goes by the field where a stray lockfile disagrees", async () => {
      const { code, text } = await check(makeRepo({ "package.json": { name: "root", packageManager: "pnpm@10.18.3" }, "package-lock.json": "{}" }));
      expect(code, text).toBe(0);
      const npm = await check(makeRepo({ ...npmWorkspace, "pnpm-workspace.yaml": "packages:\n  - other/*\n", "package.json": root({ packageManager: "npm@11.6.0" }) }), ["no"]);
      expect(npm.text).toMatch(/! npm workspace +not tested yet/);
    });
  });

  it("refuses a pnpm workspace that does not cover packages/*", async () => {
    const root = makeRepo({
      "pnpm-workspace.yaml": "packages:\n  - apps/*\n  - libs/*\n",
      "packages/design-system/package.json": null,
      "libs/design-system/package.json": {
        name: "@repo/design-system",
        dependencies: { "@base-ui/react": "^1.6.0" },
      },
      "packages/design-system/components.json": null,
      "libs/design-system/components.json": { aliases: { ui: "@repo/design-system/components/ui" } },
      "packages/design-system/tsconfig.json": null,
      "libs/design-system/tsconfig.json": {},
      "packages/design-system/components/ui/button.tsx": null,
      "libs/design-system/components/ui/button.tsx": "export function Button() {}\n",
    });
    const { code, text } = await check(root);
    expect(code).toBe(1);
    expect(text).toMatch(/✗ pnpm workspace without packages\/\* +not supported/);
    expect(text).toContain("Fix: add `packages/*` to pnpm-workspace.yaml.");
  });

  // pnpm counts the root as a package, but `generate` reads no design system there: refused before init writes.
  it.each(["components", "src/components"])("refuses a design system at the workspace root, its components in %s", async (folder) => {
    const root = makeRepo(rootDesignSystem(folder));
    const { code, text } = await check(root, ["yes"]);
    expect(code).toBe(1);
    expect(text).toMatch(/✗ Design system @repo\/design-system is the workspace root +not supported/);
    expect(text).toContain("Nothing was written.");
  });

  // `generate --design-system` by hand reads `.ts` components, as 0.0.7 did; the check still grades only `.tsx`.
  it("refuses a design system whose components are .ts alone", async () => {
    const root = makeRepo({
      "packages/design-system/components/ui/button.tsx": null,
      "packages/design-system/components/ui/button.ts": 'import { createElement } from "react";\nexport function Button(props: { size?: "sm" | "lg" }) {\n  return createElement("button", { "data-size": props.size });\n}\n',
    });
    const { code, text } = await check(root);
    expect(code).toBe(1);
    expect(text).toMatch(/✗ Design system @repo\/design-system has no \.tsx source +not supported/);
  });

  it("refuses an app without a tsconfig", async () => {
    const root = makeRepo({ "apps/web/tsconfig.json": null });
    const { code, text } = await check(root);
    expect(code).toBe(1);
    expect(text).toMatch(/✗ No tsconfig\.json in apps\/web +not supported/);
  });

  const button = "export function Button() {}\n";
  it.each([
    [
      "a shadcn design system with no .tsx where its alias points",
      { "packages/design-system/components/ui/button.tsx": null },
      supportedRepo,
      /✗ Design system @repo\/design-system has no \.tsx source +not supported/,
      "Loupe reads the components' source; it found no component .tsx file in packages/design-system (stories, tests and specs aren't read) where its components.json's `ui` alias points, nor in components or src/components.",
    ],
    [
      "a cva design system with its .tsx elsewhere",
      {
        "packages/design-system/components.json": null,
        "packages/design-system/components/ui/button.tsx": null,
        "packages/design-system/src/button.tsx": button,
      },
      cvaRepo,
      /✗ Design system @repo\/design-system has no \.tsx source +not supported/,
      "Loupe reads the components' source; packages/design-system has no component .tsx file in components or src/components (stories, tests and specs aren't read).",
    ],
    [
      "a shadcn design system whose components folder holds only stories",
      {
        "packages/design-system/components/ui/button.tsx": null,
        "packages/design-system/components/ui/button.stories.tsx": button,
      },
      supportedRepo,
      /✗ Design system @repo\/design-system has no \.tsx source +not supported/,
      "Loupe reads the components' source; it found no component .tsx file in packages/design-system (stories, tests and specs aren't read) where its components.json's `ui` alias points, nor in components or src/components.",
    ],
    [
      "a design system without a tsconfig.json, before it says where its components are",
      { "packages/ui/tsconfig.json": null },
      shadcnTemplateRepo,
      /✗ Design system @workspace\/ui has no tsconfig\.json +not supported/,
      "Loupe needs TypeScript: it reads prop types through packages/ui/tsconfig.json.",
    ],
    [
      "a design system without a tsconfig.json",
      { "packages/design-system/tsconfig.json": null },
      supportedRepo,
      /✗ Design system @repo\/design-system has no tsconfig\.json +not supported/,
      "Loupe needs TypeScript: it reads prop types through packages/design-system/tsconfig.json.",
    ],
  ])("refuses %s", async (_name, files, base, line, detail) => {
    const root = makeRepo(files, base);
    const before = snapshot(root);
    const { code, text, questions } = await check(root, ["yes"]);
    expect(code).toBe(1);
    expect(text).toMatch(line);
    expect(text).toContain(`    ${detail}`);
    expect(questions).toEqual([]);
    expect(snapshot(root)).toEqual(before);
  });

  it("refuses when the app depends on no workspace design system", async () => {
    const root = makeRepo({
      "apps/web/package.json": {
        name: "web",
        scripts: { dev: "next dev" },
        dependencies: { next: "16.3.6" },
      },
    });
    const { code, text } = await check(root);
    expect(code).toBe(1);
    expect(text).toMatch(/✗ No workspace design system +not supported/);
    // Nothing it depends on holds `.tsx`, so no package is named and there is no fix to offer.
    expect(text).toContain("apps/web has neither.");
    expect(text).not.toContain("It depends on");
    expect(text).not.toContain("Fix:");
  });

  it.each([
    [["@repo/emails", "@repo/kit"], "@repo/emails and @repo/kit", "neither counts"],
    [["@repo/charts", "@repo/emails", "@repo/kit"], "@repo/charts, @repo/emails and @repo/kit", "none of them counts"],
  ])("names each package with .tsx that doesn't count: %s", async (names, said, counts) => {
    const packages = names.flatMap((name): [string, unknown][] => {
      const dir = `packages/${name.slice("@repo/".length)}`;
      return [
        [`${dir}/package.json`, { name }],
        [`${dir}/src/card.tsx`, "export function Card() {\n  return null;\n}\n"],
        // Every one but `@repo/kit` has a tsconfig.json.
        [`${dir}/tsconfig.json`, name === "@repo/kit" ? null : {}],
      ];
    });
    const root = makeRepo({
      ...Object.fromEntries(packages),
      // A package with no `.tsx`, which could be no design system, goes unnamed.
      "packages/utils/package.json": { name: "@repo/utils" },
      "apps/web/package.json": {
        name: "web",
        scripts: { dev: "next dev" },
        dependencies: { next: "16.3.6", "@repo/utils": "workspace:*", ...Object.fromEntries(names.map((name) => [name, "workspace:*"])) },
      },
    } as Files);
    const { text } = await check(root);
    expect(text).toContain(`It depends on ${said}, which hold .tsx files but have no components.json and no class-variance-authority dependency, so ${counts}.`);
    expect(text).toContain(
      "Fix: add a components.json to the one that is your design system, or class-variance-authority to its dependencies, and put its components in its components or src/components folder. If that moves them, update its `exports` and any import the move breaks. packages/kit has no tsconfig.json, which Loupe needs too.",
    );
    expect(text).not.toContain("@repo/utils");
  });

  // The list only feeds a sentence, so a package the check can't walk is left out of it (root reads any folder).
  it.skipIf(unsealable)("still refuses, leaving out a dependency with a folder it can't read", async () => {
    const card = "export function Card() {\n  return null;\n}\n";
    const root = makeRepo({
      "packages/emails/package.json": { name: "@repo/emails" },
      "packages/emails/src/card.tsx": card,
      "packages/kit/package.json": { name: "@repo/kit" },
      "packages/kit/src/private/card.tsx": card,
      "apps/web/package.json": {
        name: "web",
        scripts: { dev: "next dev" },
        dependencies: { next: "16.3.6", "@repo/emails": "workspace:*", "@repo/kit": "workspace:*" },
      },
    });
    const sealed = join(root, "packages/kit/src/private");
    chmodSync(sealed, 0o000);
    try {
      const { code, text } = await check(root);
      expect(code, text).toBe(1);
      expect(text).toMatch(/✗ No workspace design system +not supported/);
      expect(text).toContain("It depends on @repo/emails, which holds .tsx files");
      expect(text).not.toContain("@repo/kit");
    } finally {
      chmodSync(sealed, 0o755);
    }
  });
});

describe("loupe check with untested items", () => {
  const node24 = "24.1.0";

  it("asks once for every untested item and remembers the yes", async () => {
    const root = makeRepo({ "apps/web/.babelrc": "{}" });
    const first = await check(root, ["yes"], [], node24);
    expect(first.code).toBe(0);
    expect(first.questions).toHaveLength(1);
    expect(first.text).toMatch(/! Dev server runs on Node 24\.1\.0 +not tested yet/);
    expect(first.text).toMatch(/! Babel config \(apps\/web\/\.babelrc\) +not tested yet/);
    expect(first.text).toContain("Result: works here, with 2 untested items.");

    const ledger = JSON.parse(readFileSync(join(root, LEDGER), "utf8"));
    expect(ledger.formatVersion).toBe(1);
    expect(ledger.untestedAccepted).toEqual([
      expect.objectContaining({ app: "apps/web", item: "bundler", seen: ".babelrc" }),
      expect.objectContaining({ app: "apps/web", item: "runtime", seen: "Node 24.1.0" }),
    ]);

    const rerun = await check(root, [], [], node24);
    expect(rerun.code).toBe(0);
    expect(rerun.questions).toEqual([]);
    expect(rerun.text).toMatch(/! Dev server runs on Node 24\.1\.0 +accepted, not tested/);
    expect(readFileSync(join(root, LEDGER), "utf8")).toBe(JSON.stringify(ledger, null, 2) + "\n");
  });

  it("asks again when the version seen has changed", async () => {
    const root = makeRepo();
    await check(root, ["yes"], [], node24);
    const later = await check(root, ["yes"], [], "24.2.0");
    expect(later.questions).toHaveLength(1);
  });

  it("asks again when a Babel config or the React Compiler joins an accepted webpack setup", async () => {
    const webpack = {
      "apps/web/package.json": {
        name: "web",
        scripts: { dev: "next dev --webpack" },
        dependencies: { next: "16.3.6", "@repo/design-system": "workspace:*" },
      },
    };
    const root = makeRepo(webpack);
    const first = await check(root, ["yes"]);
    expect(first.questions).toHaveLength(1);
    expect(first.text).toMatch(/! Dev server uses webpack \(`next dev --webpack`\) +not tested yet/);
    expect((await check(root)).questions).toEqual([]);

    writeFileSync(join(root, "apps/web/.babelrc"), "{}\n");
    const withBabel = await check(root, ["yes"]);
    expect(withBabel.questions).toHaveLength(1);
    expect(withBabel.text).toMatch(/! Dev server uses webpack \(`next dev --webpack`\) and Babel config \(apps\/web\/\.babelrc\) +not tested yet/);

    writeFileSync(join(root, "apps/web/next.config.ts"), "export default { reactCompiler: true };\n");
    const withCompiler = await check(root, ["yes"]);
    expect(withCompiler.questions).toHaveLength(1);
    expect(withCompiler.text).toContain("and React Compiler");
  });

  it("writes nothing on a no", async () => {
    const root = makeRepo();
    const before = snapshot(root);
    const { code, text } = await check(root, ["no"], [], node24);
    expect(code).toBe(1);
    expect(text).toContain("Nothing was written.");
    expect(existsSync(join(root, LEDGER))).toBe(false);
    expect(snapshot(root)).toEqual(before);
  });

  it("keeps fields it does not own when it records a yes", async () => {
    const root = makeRepo({ [LEDGER]: { formatVersion: 1, app: "apps/web", touchPoints: [] } });
    await check(root, ["yes"], [], node24);
    const ledger = JSON.parse(readFileSync(join(root, LEDGER), "utf8"));
    expect(ledger).toMatchObject({ app: "apps/web", touchPoints: [] });
    expect(ledger.untestedAccepted).toHaveLength(1);
  });

  it.each([
    ["Next.js 16.1", { "apps/web/node_modules/next/package.json": { version: "16.1.0" } }, /! Next\.js 16\.1\.0 +not tested yet/],
    ["App + Pages Router", { "apps/web/pages/index.tsx": "" }, /! App Router and Pages Router +not tested yet/],
    [
      "webpack in dev",
      { "apps/web/package.json": { name: "web", scripts: { dev: "next dev --webpack -p 3000" }, dependencies: { next: "16.3.6", "@repo/design-system": "workspace:*" } } },
      /! Dev server uses webpack \(`next dev --webpack`\) +not tested yet/,
    ],
    ["React Compiler", { "apps/web/next.config.ts": "export default { reactCompiler: true };\n" }, /! React Compiler +not tested yet/],
    [
      "shadcn on Radix",
      { "packages/design-system/package.json": { name: "@repo/design-system", dependencies: { "radix-ui": "^1.4.0" } } },
      /! Design system @repo\/design-system \(shadcn on Radix\) +not tested yet/,
    ],
  ])("treats %s as untested", async (_name, files, line) => {
    const root = makeRepo(files);
    const { code, text, questions } = await check(root, ["yes"]);
    expect(code).toBe(0);
    expect(questions).toHaveLength(1);
    expect(text).toMatch(line);
  });

  // `generate` reads the components folder the Setup found, but no install has been proven on any but `components`.
  const proven = "Loupe has only been proven reading the components from a design system's components folder;";
  it.each([
    [
      "components in src/components, as in shadcn's monorepo template",
      shadcnTemplateRepo,
      {},
      /! Design system @workspace\/ui \(shadcn on Base UI, components in src\/components\) +not tested yet/,
      `${proven} here it reads packages/ui/src/components.`,
      "@workspace/ui components src/components",
    ],
    [
      "an alias that leads to the package root",
      supportedRepo,
      {
        "packages/design-system/components.json": { aliases: { ui: "@repo/design-system" } },
        "packages/design-system/components/ui/button.tsx": null,
        "packages/design-system/button.tsx": "export function Button() {}\n",
      },
      /! Design system @repo\/design-system \(shadcn on Base UI, components in the package root\) +not tested yet/,
      `${proven} here it reads packages/design-system.`,
      "@repo/design-system components .",
    ],
    [
      "a cva design system with its components in src/components",
      cvaRepo,
      {
        "packages/design-system/components/ui/button.tsx": null,
        "packages/design-system/src/components/button.tsx": "export function Button() {}\n",
      },
      /! Design system @repo\/design-system \(cva, no components\.json, components in src\/components\) +not tested yet/,
      `Without a shadcn components.json, Loupe can only guess where the components live. ${proven} here it reads packages/design-system/src/components.`,
      "@repo/design-system cva components src/components",
    ],
  ])("treats a design system with %s as untested, and records the folder it accepted", async (_name, base, files, line, detail, seen) => {
    const root = makeRepo(files, base);
    const { code, text, questions } = await check(root, ["yes"]);
    expect(code).toBe(0);
    expect(questions).toHaveLength(1);
    expect(text).toMatch(line);
    expect(text).toContain(`    ${detail}`);
    const ledger = JSON.parse(readFileSync(join(root, LEDGER), "utf8"));
    expect(ledger.untestedAccepted).toEqual([expect.objectContaining({ item: "designSystem", seen })]);
  });

  it("asks again when the components folder moves", async () => {
    const root = makeRepo({}, shadcnTemplateRepo);
    await check(root, ["yes"]);
    expect((await check(root)).questions).toEqual([]);
    const ui = JSON.parse(readFileSync(join(root, "packages/ui/components.json"), "utf8"));
    writeFileSync(join(root, "packages/ui/components.json"), JSON.stringify({ ...ui, aliases: { ...ui.aliases, ui: "@workspace/ui/widgets" } }));
    mkdirSync(join(root, "packages/ui/src/widgets"));
    writeFileSync(join(root, "packages/ui/src/widgets/card.tsx"), "export function Card() {}\n");
    const moved = await check(root, ["yes"]);
    expect(moved.questions).toHaveLength(1);
    expect(moved.text).toMatch(/components in src\/widgets\) +not tested yet/);
  });

  it("keeps a shadcn alias under components/, such as components/shadcn, reading the components folder", async () => {
    const root = makeRepo({
      "packages/design-system/components.json": { aliases: { ui: "@repo/design-system/components/shadcn" } },
      "packages/design-system/components/ui/button.tsx": null,
      "packages/design-system/components/shadcn/button.tsx": "export function Button() {}\n",
    });
    const { code, text, questions } = await check(root);
    expect(code).toBe(0);
    expect(questions).toEqual([]);
    expect(text).toMatch(/✓ Design system @repo\/design-system \(shadcn on Base UI\) +supported/);
  });
});

// Loupe 0.0.7 read `components` whatever the alias said: where the alias leads to no source, the check reads it
// still, and says so in a detail that leaves `seen` alone, so a yes 0.0.7 recorded stays a yes.
describe("loupe check on a shadcn alias that leads nowhere", () => {
  const ds = "packages/design-system";
  const alias = (ui: string) => ({ [`${ds}/components.json`]: { aliases: { ui } } });
  const radix = { [`${ds}/package.json`]: { name: "@repo/design-system", dependencies: { "radix-ui": "^1.4.0" } } };
  const inSrc = {
    [`${ds}/components/ui/button.tsx`]: null,
    [`${ds}/src/components/ui/button.tsx`]: "export function Button() {}\n",
  };
  const stray = (folder: string) =>
    `Its components.json's \`ui\` alias, "~/components/ui", leads to no component source, so Loupe reads ${ds}/${folder}, as Loupe 0.0.7 did.`;

  it("reads components, supported, and says the alias led nowhere", async () => {
    const root = makeRepo(alias("~/components/ui"));
    const { code, text, questions } = await check(root);
    expect(code).toBe(0);
    expect(questions).toEqual([]);
    expect(text).toMatch(/✓ Design system @repo\/design-system \(shadcn on Base UI\) +supported\n {4}Its components\.json/);
    expect(text).toContain(`    ${stray("components")}`);
    expect(text).toContain("Result: works here.");
  });

  it.each([
    ["components", radix, "@repo/design-system/components/ui", "@repo/design-system radix"],
    ["src/components", inSrc, "@repo/design-system/src/components/ui", "@repo/design-system components src/components"],
  ])("keeps the yes recorded for the design system when it reads %s", async (folder, files, resolving, seen) => {
    const root = makeRepo({ ...files, ...alias(resolving) });
    expect((await check(root, ["yes"])).questions).toHaveLength(1);
    const accepted = JSON.parse(readFileSync(join(root, LEDGER), "utf8")).untestedAccepted;
    expect(accepted).toEqual([expect.objectContaining({ item: "designSystem", seen })]);
    expect((await check(root)).text).not.toContain("leads to no component source");

    writeFileSync(join(root, `${ds}/components.json`), JSON.stringify(alias("~/components/ui")[`${ds}/components.json`]));
    const { code, text, questions } = await check(root);
    expect(code).toBe(0);
    expect(questions).toEqual([]);
    expect(text).toContain(stray(folder));
    expect(JSON.parse(readFileSync(join(root, LEDGER), "utf8")).untestedAccepted).toEqual(accepted);
  });

  it("says nothing of an alias when there is none, or it leads to source", async () => {
    const none = await check(makeRepo({ [`${ds}/components.json`]: {} }));
    const named = await check(makeRepo(alias("@repo/design-system/components")));
    // The package's own name leads to its root, which holds the source, though components is read before it.
    const pkg = await check(makeRepo(alias("@repo/design-system")));
    for (const { code, text } of [none, named, pkg]) {
      expect(code).toBe(0);
      expect(text).toMatch(/✓ Design system @repo\/design-system \(shadcn on Base UI\) +supported/);
      expect(text).not.toContain("alias");
    }
  });

  it("prints the detail in doctor's report too", async () => {
    const root = makeRepo(alias("~/components/ui"));
    const out: string[] = [];
    const result = await checkCompatibility({
      cwd: root,
      mode: "report",
      nodeVersion: "22.22.2",
      io: { out: (l) => out.push(l), err: (l) => out.push(l), ask: async () => "" },
    });
    expect(result.ok).toBe(true);
    expect(out.join("\n")).toContain(`    ${stray("components")}`);
  });
});

describe("loupe check choosing", () => {
  const twoApps = {
    "apps/admin/package.json": {
      name: "admin",
      scripts: { dev: "next dev" },
      dependencies: { next: "16.3.6", "@repo/design-system": "workspace:*" },
    },
    "apps/admin/tsconfig.json": {},
    "apps/admin/app/page.tsx": "export default function Page() {}\n",
    "apps/admin/node_modules/next/package.json": { name: "next", version: "16.3.6" },
  };

  it("lists several App Router apps, marks the likeliest and asks", async () => {
    const root = makeRepo(twoApps);
    const { code, text, questions } = await check(root, ["2"]);
    expect(code).toBe(0);
    expect(text).toContain("  1. apps/admin");
    expect(text).toContain("  2. apps/web  (imports @repo/design-system most)");
    expect(questions[0]).toMatch(/Which app/);
    expect(text).toContain("Compatibility check — apps/web");
  });

  it("never guesses when no app is chosen", async () => {
    const root = makeRepo(twoApps);
    const { code, text } = await check(root, []);
    expect(code).toBe(1);
    expect(text).toContain("No app was chosen. Nothing was written.");
  });

  it("calls them Pages Router apps when none of them has the App Router", async () => {
    const root = makeRepo({
      "apps/web/app/page.tsx": null,
      "apps/web/pages/index.tsx": "",
      "apps/admin/package.json": { name: "admin", dependencies: { next: "16.3.6" } },
      "apps/admin/pages/index.tsx": "",
    });
    const { text, questions } = await check(root);
    expect(text).toContain("This workspace has several Pages Router apps. Loupe covers one per install:");
    expect(text).not.toContain("App Router");
    expect(questions[0]).toMatch(/Which app/);
  });

  it("takes the app from --app", async () => {
    const root = makeRepo(twoApps);
    const { code, text, questions } = await check(root, [], ["--app", "apps/admin"]);
    expect(code).toBe(0);
    expect(questions).toEqual([]);
    expect(text).toContain("Compatibility check — apps/admin");
  });

  it("asks which design system when two are candidates", async () => {
    const root = makeRepo({
      "apps/web/package.json": {
        name: "web",
        scripts: { dev: "next dev" },
        dependencies: { next: "16.3.6", "@repo/design-system": "workspace:*", "@repo/ui": "workspace:*" },
      },
      "packages/ui/package.json": { name: "@repo/ui", dependencies: { "@base-ui/react": "^1.6.0" } },
      "packages/ui/components.json": { aliases: { ui: "@repo/ui/components" } },
      "packages/ui/tsconfig.json": {},
      "packages/ui/components/card.tsx": "export function Card() {}\n",
    });
    const { code, text, questions } = await check(root, ["2"]);
    expect(code).toBe(0);
    expect(questions[0]).toMatch(/Which design system/);
    expect(text).toMatch(/✓ Design system @repo\/ui \(shadcn on Base UI\)/);
  });
});

describe("loupe check edge cases", () => {
  it("refuses a ledger that isn't the shape it expects, without a stack trace", async () => {
    const root = makeRepo({ [LEDGER]: "[]" });
    const { code, text } = await check(root, ["yes"], [], "24.1.0");
    expect(code).toBe(1);
    expect(text).toContain(`${LEDGER} isn't a Loupe ledger.`);
  });

  it("says so when it can't find the React that Next bundles", async () => {
    const root = makeRepo({
      "apps/web/node_modules/next/dist/compiled/react/cjs/react.development.js": null,
    });
    const { text } = await check(root);
    expect(text).toContain("React: couldn't find the copy Next bundles");
  });

  it("asks between a shadcn and a cva design system rather than picking one", async () => {
    const root = makeRepo({
      "apps/web/package.json": {
        name: "web",
        scripts: { dev: "next dev" },
        dependencies: { next: "16.3.6", "@repo/design-system": "workspace:*", "@repo/kit": "workspace:*" },
      },
      "packages/kit/package.json": { name: "@repo/kit", dependencies: { "class-variance-authority": "^0.7.1" } },
      "packages/kit/src/badge.tsx": "export function Badge() {}\n",
    });
    const { questions, text } = await check(root, ["1"]);
    expect(questions[0]).toMatch(/Which design system/);
    expect(text).toMatch(/✓ Design system @repo\/design-system \(shadcn on Base UI\)/);
  });

  it("knows the app when run from inside it", async () => {
    const root = makeRepo({
      "apps/admin/package.json": { name: "admin", scripts: { dev: "next dev" }, dependencies: { next: "16.3.6" } },
      "apps/admin/app/page.tsx": "",
    });
    const out: string[] = [];
    const code = await run(["check"], {
      out: (l) => out.push(l),
      err: (l) => out.push(l),
      ask: async () => { throw new Error("asked"); },
      cwd: join(root, "apps/web/app"),
      nodeVersion: "22.22.2",
    });
    expect(code).toBe(0);
    expect(out.join("\n")).toContain("Compatibility check — apps/web");
  });

  it("names the missing value when --app ends the arguments", async () => {
    const { code, text } = await check(makeRepo(), [], ["--app"]);
    expect(code).toBe(1);
    expect(text).toContain("--app needs a directory");
  });
});

describe("version recheck for generate", () => {
  it("never asks which app; it needs one", async () => {
    const root = makeRepo({
      "apps/admin/package.json": { name: "admin", scripts: { dev: "next dev" }, dependencies: { next: "16.3.6" } },
      "apps/admin/app/page.tsx": "",
    });
    const out: string[] = [];
    const result = await checkCompatibility({
      cwd: root,
      mode: "versions",
      nodeVersion: "22.22.2",
      io: { out: (l) => out.push(l), err: (l) => out.push(l), ask: async () => { throw new Error("asked"); } },
    });
    expect(result.ok).toBe(false);
    expect(out.join("\n")).toContain("Several App Router apps; pass the app to check.");
  });

  it("warns on an untested version and continues without asking", async () => {
    const root = makeRepo({ "apps/web/node_modules/next/package.json": { version: "16.2.0" } });
    const out: string[] = [];
    const result = await checkCompatibility({
      cwd: root,
      app: "apps/web",
      mode: "versions",
      nodeVersion: "22.22.2",
      io: { out: (l) => out.push(l), err: (l) => out.push(l), ask: async () => { throw new Error("asked"); } },
    });
    expect(result.ok).toBe(true);
    expect(out.join("\n")).toMatch(/! Next\.js 16\.2\.0 +not tested yet/);
    expect(out.join("\n")).not.toContain("pnpm workspace");
  });

  it("fails on an unsupported version", async () => {
    const root = makeRepo({ "apps/web/node_modules/next/package.json": { version: "17.0.0" } });
    const out: string[] = [];
    const result = await checkCompatibility({
      cwd: root,
      app: "apps/web",
      mode: "versions",
      nodeVersion: "22.22.2",
      io: { out: (l) => out.push(l), err: (l) => out.push(l), ask: async () => "" },
    });
    expect(result.ok).toBe(false);
    expect(out.join("\n")).toContain("Nothing was written.");
  });
});

describe("report mode for doctor", () => {
  const never = async (): Promise<string> => {
    throw new Error("asked");
  };
  const twoDesignSystems = {
    "apps/web/package.json": {
      name: "web",
      scripts: { dev: "next dev" },
      dependencies: { next: "16.3.6", "@repo/design-system": "workspace:*", "@repo/ui": "workspace:*" },
    },
    "packages/ui/package.json": { name: "@repo/ui", dependencies: { "@base-ui/react": "^1.6.0" } },
    "packages/ui/components.json": { aliases: { ui: "@repo/ui/components" } },
    "packages/ui/tsconfig.json": {},
    "packages/ui/components/card.tsx": "export function Card() {}\n",
  };

  it("grades every item, takes the named design system and never asks", async () => {
    const root = makeRepo(twoDesignSystems);
    const out: string[] = [];
    const result = await checkCompatibility({
      cwd: root,
      app: "apps/web",
      designSystem: "packages/ui",
      mode: "report",
      nodeVersion: "22.22.2",
      io: { out: (l) => out.push(l), err: (l) => out.push(l), ask: never },
    });
    expect(result.ok).toBe(true);
    expect(out.join("\n")).toMatch(/✓ Design system @repo\/ui \(shadcn on Base UI\)/);
    expect(out.join("\n")).toMatch(/✓ pnpm workspace/);
  });

  it("refuses rather than asks without a design system named, and writes nothing on an untested item", async () => {
    const out: string[] = [];
    const several = await checkCompatibility({
      cwd: makeRepo(twoDesignSystems),
      app: "apps/web",
      mode: "report",
      nodeVersion: "22.22.2",
      io: { out: (l) => out.push(l), err: (l) => out.push(l), ask: never },
    });
    expect(several.ok).toBe(false);
    expect(out.join("\n")).toContain("Several design systems; pass the one to check.");
    expect(out.join("\n")).not.toContain("Nothing was written.");

    const root = makeRepo({ "apps/web/.babelrc": "{}\n" });
    const before = snapshot(root);
    const untested = await checkCompatibility({
      cwd: root,
      app: "apps/web",
      mode: "report",
      nodeVersion: "22.22.2",
      io: { out: (l) => out.push(l), err: (l) => out.push(l), ask: never },
    });
    expect(untested.ok).toBe(false);
    expect(out.join("\n")).toContain("1 not accepted yet");
    expect(snapshot(root)).toEqual(before);
  });
});
