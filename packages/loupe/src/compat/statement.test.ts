// Holds the README's support table and STATEMENT to the grades. Each cell, and STATEMENT, is written
// here in phrases, and every phrase comes with the repos grade() must put where it says.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { folderTaken, IN_PACKAGE, placeAt } from "../layer-place.js";
import { grade } from "./grade.js";
import {
  cvaRepo,
  type Files,
  installable,
  makeRepo,
  noDesignSystemRepo,
  ownComponentsRepo,
  radixRepo,
  rootAppRepo,
  rootDesignSystem,
  shadcnTemplateRepo,
  singleApp,
} from "./repo.fixture.js";
import { detectSetup } from "./setup.js";
import { type Grade, type Item, STATEMENT } from "./statement.js";
import { readLf } from "../../test/any-system.mjs";

/**
 * A repo (`installable` unless said) with `files` written over it, checked on Node `node`. One refused before any part
 * is graded says how that refusal starts, in `refused`.
 */
type Repo = { base?: Files; files?: Files; node?: string; refused?: string };

type Claim = [says: string, repo: Repo, ...more: Repo[]];

const next = (version: string): Repo => ({ files: { "apps/web/node_modules/next/package.json": { version } } });
const web = (change: { dev?: string; dependencies?: Record<string, string> }): Files => ({
  "apps/web/package.json": {
    name: "web",
    scripts: { dev: change.dev ?? "next dev" },
    dependencies: { next: "16.3.6", "@repo/design-system": "workspace:*", ...change.dependencies },
  },
});
const dev = (script: string): Repo => ({ files: web({ dev: script }) });
const npmWorkspace: Files = {
  "pnpm-workspace.yaml": null,
  "pnpm-lock.yaml": null,
  "package-lock.json": "{}\n",
  "package.json": { name: "root", workspaces: ["apps/*", "packages/*"] },
};
/** A repo with no workspace, whose one app is at the top. */
const single = (...of: Parameters<typeof singleApp>): Files => ({ ...singleApp(...of), ".git/HEAD": "" });
/** One whose app is in `dir` instead, and what is said of it. */
const below = (dir: string): Files => ({
  ...Object.fromEntries(Object.entries(singleApp("npm")).map(([file, content]) => [`${dir}/${file}`, content])),
  ".git/HEAD": "",
});
const NOT_AT_ROOT = "No workspace, and the app is not at the root.";
const button = "export function Button() {}\n";
const noButton: Files = { "packages/design-system/components/ui/button.tsx": null };
/** An app whose design system comes from npm, not from the workspace. */
const fromNpm: Repo = {
  base: noDesignSystemRepo,
  files: {
    "apps/web/package.json": { name: "web", scripts: { dev: "next dev" }, dependencies: { next: "16.3.6", "@acme/ui": "^1.0.0" } },
    "node_modules/@acme/ui/package.json": { name: "@acme/ui" },
    "node_modules/@acme/ui/components.json": {},
  },
};

type Row = { part: string; key: Item["key"] } & Record<Grade, Claim[]>;

const ROWS: Row[] = [
  {
    part: "Next.js, in the app",
    key: "next",
    supported: [["16.3.x", next("16.3.0"), next("16.3.9")]],
    untested: [["other 16.x", next("16.0.0"), next("16.4.0")]],
    unsupported: [
      ["below 16.0,", next("15.9.0")],
      [" and 17 or later", next("17.0.0")],
    ],
  },
  {
    part: "Router",
    key: "router",
    supported: [["App Router", {}]],
    untested: [["App Router and Pages Router together (Pages routes aren't covered)", { files: { "apps/web/pages/index.tsx": "" } }]],
    unsupported: [
      [
        "Pages Router only",
        { files: { "apps/web/app/page.tsx": null, "apps/web/app/layout.tsx": null, "apps/web/pages/index.tsx": "" } },
      ],
    ],
  },
  {
    part: "Dev bundler",
    key: "bundler",
    supported: [["Turbopack, Next 16's default", {}, dev("next dev --turbopack")]],
    untested: [
      [
        "`next dev --webpack` (`withLoupe` adds the loader as a webpack rule, proven on this repo's test app only);",
        dev("next dev --webpack"),
      ],
      [" a Babel config,", { files: { "apps/web/.babelrc": "{}\n" } }],
      [" or the React Compiler;", { files: { "apps/web/next.config.ts": "export default { reactCompiler: true };\n" } }],
      [" a `dev` script without `next dev`", dev("node server.js")],
    ],
    unsupported: [],
  },
  {
    part: "Dev server runtime",
    key: "runtime",
    supported: [
      ["Node 22,", { node: "22.0.0" }],
      [" or Bun (`bun --bun next dev`)", { ...dev("bun --bun next dev"), node: "24.1.0" }],
    ],
    untested: [["other Node versions", { node: "20.19.0" }, { node: "24.1.0" }]],
    unsupported: [],
  },
  {
    part: "Workspace",
    key: "workspace",
    supported: [
      ["a pnpm workspace whose `pnpm-workspace.yaml` covers `packages/*`;", {}],
      [
        " a single app at the top of a repo with no workspace, under npm or pnpm",
        { base: single("npm") },
        { base: single("npm", true) },
        { base: single("pnpm") },
      ],
    ],
    untested: [
      ["the app at a pnpm workspace's root, its `package.json` the root's;", { base: rootAppRepo }],
      [" an npm workspace whose `workspaces` cover `packages/*`", { files: npmWorkspace }],
    ],
    unsupported: [
      [
        "a pnpm or npm workspace without `packages/*`;",
        { files: { "pnpm-workspace.yaml": "packages:\n  - apps/*\n" } },
        { files: { ...npmWorkspace, "package.json": { name: "root", workspaces: ["apps/*", "packages/design-system"] } } },
      ],
      [
        " one listed where the repo's own package manager doesn't read it;",
        { files: { ...npmWorkspace, "package-lock.json": null, "pnpm-lock.yaml": "" } },
        { files: { "package.json": { name: "root", packageManager: "npm@11.6.0" } } },
      ],
      [
        " yarn or bun;",
        { files: { ...npmWorkspace, "package-lock.json": null, "yarn.lock": "" } },
        { files: { ...npmWorkspace, "package-lock.json": null, "bun.lock": "" } },
        { base: single("npm"), files: { "package-lock.json": null, "yarn.lock": "" } },
      ],
      [" an app in a subfolder of a repo with no workspace;", { base: below("web"), refused: NOT_AT_ROOT }, { base: below("apps/web"), refused: NOT_AT_ROOT }],
      [" a single app that has something else named `loupe` at its root;", { base: single("npm"), files: { "loupe/page.tsx": "" } }],
      [
        " a repo that doesn't say which package manager it uses (no lockfile, or two that disagree, and no `packageManager` field)",
        { files: { ...npmWorkspace, "package-lock.json": null } },
        { files: { "package-lock.json": "{}" } },
      ],
    ],
  },
  {
    part: "Language",
    key: "typescript",
    supported: [["TypeScript (a `tsconfig.json` in the app)", {}]],
    untested: [],
    unsupported: [["no `tsconfig.json`", { files: { "apps/web/tsconfig.json": null } }]],
  },
  {
    part: "Design system",
    key: "designSystem",
    supported: [
      [
        "one workspace package the app depends on, with its `.tsx` components in its `components` folder, a `tsconfig.json` and a shadcn `components.json`, built on Base UI",
        {},
      ],
    ],
    untested: [
      ["shadcn on Radix (`asChild`),", { base: radixRepo }],
      [" or on neither Base UI nor Radix;", { files: { "packages/design-system/package.json": { name: "@repo/design-system" } } }],
      [" a `.tsx` workspace package using cva with no `components.json`;", { base: cvaRepo }],
      [
        " one with its components outside its `components` folder (as in shadcn's monorepo template);",
        { base: shadcnTemplateRepo },
        { base: cvaRepo, files: { ...noButton, "packages/design-system/src/components/button.tsx": button } },
      ],
      [" the app's own shadcn components, when it depends on no such package", { base: ownComponentsRepo }],
    ],
    unsupported: [
      ["none in the workspace or the app,", { base: noDesignSystemRepo }],
      [" or one installed from npm;", fromNpm],
      [" one at the workspace root;", { files: rootDesignSystem() }],
      [
        " one with no `.tsx` source,",
        { files: noButton },
        { base: cvaRepo, files: noButton },
        // `generate` reads no stories, tests or specs.
        { files: { ...noButton, "packages/design-system/components/ui/button.stories.tsx": button } },
      ],
      [" or with no `tsconfig.json`", { files: { "packages/design-system/tsconfig.json": null } }],
    ],
  },
];

/** STATEMENT, in phrases, each with the grade it claims: what it names is supported, but for what it says isn't tested yet. */
const STATED: [says: string, claims: Grade, key: Item["key"], repo: Repo, ...more: Repo[]][] = [
  ["Loupe 0.x supports: Next.js 16.3", "supported", "next", {}],
  [" with the App Router", "supported", "router", {}],
  [" and Turbopack in development,", "supported", "bundler", {}],
  [" on Node 22 or Bun;", "supported", "runtime", {}, { ...dev("bun --bun next dev"), node: "24.1.0" }],
  [" a pnpm workspace", "supported", "workspace", {}],
  [" (an npm one is not tested yet)", "untested", "workspace", { files: npmWorkspace }],
  [" or a single app with no workspace;", "supported", "workspace", { base: single("npm") }, { base: single("pnpm", true) }],
  [" TypeScript;", "supported", "typescript", {}],
  [" one design system kept as a workspace package with its source (shadcn on Base UI;", "supported", "designSystem", {}],
  [" an app's own components are not tested yet).", "untested", "designSystem", { base: ownComponentsRepo }],
];

function gradeOf({ base = installable, files = {}, node = "22.22.2", refused }: Repo, key: Item["key"]): Grade | undefined {
  const root = makeRepo(files, base);
  const found = detectSetup(root);
  if (!("setup" in found)) {
    if (refused !== undefined && found.refused.startsWith(refused)) return "unsupported";
    throw new Error(found.refused);
  }
  return grade({ setup: found.setup, layer: { place: placeAt(root), taken: folderTaken(root) }, nodeVersion: node, mode: "full" }).items.find((i) => i.key === key)?.grade;
}

const readme = (path: string) => readLf(new URL(path, import.meta.url));

/** The README's section on support: from its heading to the next. */
const section = readme("../../../../README.md").split("\n## Is your setup supported?\n")[1]?.split("\n## ")[0] ?? "";

/** The quoted statement, its lines joined. */
const quoted = (markdown: string) =>
  markdown
    .split("\n")
    .filter((line) => line.startsWith("> "))
    .map((line) => line.slice(2))
    .join(" ");

const COLUMNS = ["supported", "untested", "unsupported"] as const;

describe("the README's support table", () => {
  it("says, row by row, what the phrases here say", () => {
    // The lines that stay a table: one that stops at a paragraph drops the rows below it.
    const table = section.slice(section.indexOf("| Part of the setup |")).split("\n\n")[0] ?? "";
    const rows = table
      .split("\n")
      .slice(2)
      .map((line) => line.split("|").slice(1, -1).map((cell) => cell.trim()));
    expect(rows).toEqual(
      ROWS.map((row) => [row.part, ...COLUMNS.map((column) => row[column].map(([says]) => says).join(""))]),
    );
  });

  it("has a row for every part the check grades", () => {
    const found = detectSetup(makeRepo({}, installable));
    if (!("setup" in found)) throw new Error(found.refused);
    const graded = grade({ setup: found.setup, layer: { place: IN_PACKAGE, taken: false }, nodeVersion: "22.22.2", mode: "full" }).items.map((i) => i.key);
    expect(ROWS.map((r) => r.key).sort()).toEqual(graded.sort());
  });

  const claims = ROWS.flatMap((row) =>
    COLUMNS.flatMap((column) =>
      row[column].map(([says, ...repos]) => ({ part: row.part, key: row.key, column, says: says.trim(), repos })),
    ),
  );

  it.each(claims)("$part: grades $column where it says \"$says\"", ({ key, column, repos }) => {
    expect(repos.map((repo) => gradeOf(repo, key))).toEqual(repos.map(() => column));
  });
});

describe("STATEMENT", () => {
  it("is the one both READMEs quote", () => {
    expect(quoted(section)).toBe(STATEMENT);
    expect(quoted(readme("../../README.md").split("\n## Compatibility\n")[1]?.split("\n## ")[0] ?? "")).toBe(STATEMENT);
  });

  it("says what the phrases here say", () => {
    expect(STATED.map(([says]) => says).join("")).toBe(STATEMENT);
  });

  it.each(STATED)("names in \"%s\" what is graded %s", (_says, claims, key, ...repos) => {
    expect(repos.map((repo) => gradeOf(repo, key))).toEqual(repos.map(() => claims));
  });
});
