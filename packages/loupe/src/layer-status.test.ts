import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { ADAPT_LIST_FORMAT_VERSION } from "./adapt-list.js";
import { stampJson } from "./generate/header.js";
import { formatOf, generateCommand, readLayerStatus, writeAgainCommand } from "./layer-status.js";
import { hashFile } from "./meta/sources.js";
import { stableJson } from "./meta/write.js";
import { posix, posixShell, windows } from "../test/any-system.mjs";

/** A repo with one design-system module and the Product layer `generate` would write for it. */
function repo(layer = "packages/loupe") {
  const root = realpathSync(mkdtempSync(path.join(tmpdir(), "loupe-layer-")));
  const write = (relative: string, text: string) => {
    mkdirSync(path.dirname(path.join(root, relative)), { recursive: true });
    writeFileSync(path.join(root, relative), text);
  };
  write("pnpm-workspace.yaml", "");
  write("ds/components/ui/button.tsx", `export function Button() { return null; }\n`);
  write("ds/components/ui/variants.ts", `export const variants = { size: ["sm"] };\n`);
  write("ds/components/ui/badge.tsx", `export function Badge() { return null; }\n`);
  const meta = (source: string, files: string[], components: string[]) =>
    stampJson(
      stableJson({
        client: false,
        engine: "ts-morph",
        exports: Object.fromEntries([
          ...components.map((name) => [name, { kind: "component", props: {}, shape: "function" }]),
          ["helper", { kind: "other" }],
        ]),
        files: Object.fromEntries(files.map((file) => [file, hashFile(path.join(root, file))])),
        formatVersion: 1,
        source,
      }),
    );
  write(
    `${layer}/meta/ds/ui/button.tsx.json`,
    meta("ds/components/ui/button.tsx", ["ds/components/ui/button.tsx", "ds/components/ui/variants.ts"], ["ButtonGroup", "Button"]),
  );
  write(`${layer}/meta/ds/ui/badge.tsx.json`, meta("ds/components/ui/badge.tsx", ["ds/components/ui/badge.tsx"], ["Badge"]));
  write(
    `${layer}/adapt-list.json`,
    stampJson(stableJson({ app: ["apps/app"], components: { ds: "ds/components" }, designSystem: ["ds"], formatVersion: 2, modules: {} })),
  );
  const paths = { root, adaptList: path.join(root, layer, "adapt-list.json"), app: path.join(root, "apps/app") };
  return { root, write, paths };
}

/** Moves a file's mtime, so a rewrite in the same millisecond still reads as a change. */
function touch(file: string) {
  const later = new Date(Date.now() + 5000);
  utimesSync(file, later, later);
}

describe("readLayerStatus", () => {
  it("reports nothing while every source matches its hash", () => {
    const { paths } = repo();
    expect(readLayerStatus(paths)).toEqual({
      command: "pnpm -C apps/app exec loupe generate",
      missing: false,
      format: null,
      stale: [],
      notGenerated: [],
    });
  });

  it("names what the next generate would add, and only from files it reads", () => {
    const { root, write, paths } = repo();
    write("ds/components/ui/card.tsx", `"use client";\nexport function Card() { return null; }\nexport const CardTitle = () => null;\nexport const CARD_MAX = 3;\nexport const cardVariants = {};\nfunction Local() { return null; }\nexport { Local as CardBody };\nexport type CardProps = { a: 1 };\nexport default function Ignored() { return null; }\nexport type { Local as CardType };\n`);
    write("ds/components/ui/index.ts", `export { Button } from "./button";\n`);
    write("ds/components/ui/card.test.tsx", `export function CardTest() { return null; }\n`);
    write("ds/providers/theme.tsx", `export function ThemeProvider() { return null; }\n`);
    write("apps/app/components/members-summary.tsx", `export function MembersSummary() { return null; }\n`);
    write("packages/loupe/adapters/ds/ui/card.tsx", `export function CardAdapter() { return null; }\n`);
    // A component added to a module generate already read.
    write("ds/components/ui/badge.tsx", `export function Badge() { return null; }\nexport function BadgeDot() { return null; }\n`);
    touch(path.join(root, "ds/components/ui/badge.tsx"));
    expect(readLayerStatus(paths).notGenerated).toEqual(["BadgeDot", "Card", "CardBody", "CardTitle", "MembersSummary"]);
  });

  // Every package below an app at the root has its package.json: the design system's, the Product layer's, another's.
  it("reads an app at the root as its own files alone", () => {
    const { write, paths } = repo();
    write(
      "packages/loupe/adapt-list.json",
      stampJson(stableJson({ app: ["."], components: { ds: "ds/components" }, designSystem: ["ds"], formatVersion: 2, modules: {} })),
    );
    write("ds/package.json", "{}\n");
    write("packages/loupe/package.json", "{}\n");
    write("packages/utils/package.json", "{}\n");
    write("packages/utils/badge.tsx", `export function UtilsBadge() { return null; }\n`);
    write("ds/providers/theme.tsx", `export function ThemeProvider() { return null; }\n`);
    write("node_modules/acme/menu.tsx", `export function AcmeMenu() { return null; }\n`);
    write("components/row-menu.tsx", `export function RowMenu() { return null; }\n`);
    write("app/page.tsx", `export function Shell() { return null; }\n`);
    expect(readLayerStatus(paths).notGenerated).toEqual(["RowMenu", "Shell"]);
  });

  it("never reads the Product layer when it sits inside the app", () => {
    const { write, paths } = repo("apps/app/loupe");
    write("apps/app/loupe/adapters/ds/ui/badge.tsx", `export function Badge() { return null; }\nexport function BadgeAdapter() { return null; }\n`);
    write("apps/app/page.tsx", `export function Shell() { return null; }\n`);
    expect(readLayerStatus(paths).notGenerated).toEqual(["Shell"]);
  });

  it("clears a name once generate has written its metadata", () => {
    const { root, write, paths } = repo();
    write("ds/components/ui/card.tsx", `export function Card() { return null; }\n`);
    expect(readLayerStatus(paths).notGenerated).toEqual(["Card"]);
    // As the next `generate` writes it.
    write(
      "packages/loupe/meta/ds/ui/card.tsx.json",
      stampJson(
        stableJson({
          client: false,
          engine: "ts-morph",
          exports: { Card: { kind: "component", props: {}, shape: "function" } },
          files: { "ds/components/ui/card.tsx": hashFile(path.join(root, "ds/components/ui/card.tsx")) },
          formatVersion: 1,
          source: "ds/components/ui/card.tsx",
        }),
      ),
    );
    expect(readLayerStatus(paths).notGenerated).toEqual([]);
  });

  it("reads a file that doesn't parse as exporting nothing", () => {
    const { write, paths } = repo();
    write("ds/components/ui/broken.tsx", `export function Broken( {\n`);
    expect(readLayerStatus(paths).notGenerated).toEqual([]);
  });

  it("flags every component of a module whose source changed, and names the file", () => {
    const { root, write, paths } = repo();
    readLayerStatus(paths);
    write("ds/components/ui/variants.ts", `export const variants = { size: ["sm", "lg"] };\n`);
    touch(path.join(root, "ds/components/ui/variants.ts"));
    expect(readLayerStatus(paths).stale).toEqual([
      { source: "ds/components/ui/button.tsx", components: ["Button", "ButtonGroup"], changed: ["ds/components/ui/variants.ts"] },
    ]);
  });

  it("flags a module whose source is gone, and clears once the hash matches again", () => {
    const { root, write, paths } = repo();
    const original = `export function Badge() { return null; }\n`;
    rmSync(path.join(root, "ds/components/ui/badge.tsx"));
    expect(readLayerStatus(paths).stale.map((module) => module.components)).toEqual([["Badge"]]);
    write("ds/components/ui/badge.tsx", original);
    touch(path.join(root, "ds/components/ui/badge.tsx"));
    expect(readLayerStatus(paths).stale).toEqual([]);
  });

  it("writes nothing into the Product layer", () => {
    const { root, write, paths } = repo();
    write("ds/components/ui/button.tsx", `export function Button() { return 1; }\n`);
    const before = JSON.stringify(snapshotDir(path.join(root, "packages/loupe")));
    readLayerStatus(paths);
    expect(JSON.stringify(snapshotDir(path.join(root, "packages/loupe")))).toBe(before);
  });

  it("reports another format instead of staleness, since its meta/ can't be trusted", () => {
    const { root, write, paths } = repo();
    write("ds/components/ui/button.tsx", `export function Button() { return 1; }\n`);
    // As an older generate would stamp it: a valid header for formatVersion 0.
    const body = stableJson({ app: ["apps/app"], components: { ds: "ds/components" }, designSystem: ["ds"], formatVersion: 2, modules: {} });
    write("packages/loupe/adapt-list.json", restamp(stampJson(body), 0));
    touch(path.join(root, "packages/loupe/adapt-list.json"));
    expect(readLayerStatus(paths)).toEqual({
      command: "pnpm -C apps/app exec loupe generate",
      missing: false,
      format: { layer: 0, runtime: 1, newer: false },
      stale: [],
      notGenerated: null,
    });
  });
});

describe("readLayerStatus when adapt-list.json is gone", () => {
  // `generate` reads the roots from the file that is gone, so the command that writes it again names them,
  // and the specifier too when the layer has no package.json to read it from (this repo's has none).
  const MISSING = {
    command: "pnpm -C apps/app exec loupe generate --design-system <dir> --app <dir> --specifier <name>",
    missing: true,
    format: null,
    stale: [],
    notGenerated: null,
  };

  it("is a status of its own on the first read, with nothing else to report", () => {
    const { paths } = repo();
    rmSync(paths.adaptList);
    expect(readLayerStatus(paths)).toEqual(MISSING);
  });

  it("follows the file: normal, missing after a branch switch, normal again once it is written back", () => {
    const { write, paths } = repo();
    const text = readFileSync(paths.adaptList, "utf8");
    expect(readLayerStatus(paths).missing).toBe(false);

    rmSync(paths.adaptList);
    expect(readLayerStatus(paths)).toEqual(MISSING);
    // The sources and `meta/` are still on disk, but they can't be judged without the roots.
    write("ds/components/ui/card.tsx", `export function Card() { return null; }\n`);
    expect(readLayerStatus(paths)).toEqual(MISSING);

    write("packages/loupe/adapt-list.json", text);
    expect(readLayerStatus(paths)).toEqual({
      command: "pnpm -C apps/app exec loupe generate",
      missing: false,
      format: null,
      stale: [],
      notGenerated: ["Card"],
    });
  });

  it("counts the whole Product layer directory gone as missing too", () => {
    const { root, paths } = repo();
    rmSync(path.join(root, "packages/loupe"), { recursive: true });
    expect(readLayerStatus(paths)).toEqual(MISSING);
  });

  it("keeps --out in the command for a layer outside packages/loupe", () => {
    const { paths } = repo("apps/app/loupe");
    rmSync(paths.adaptList);
    expect(readLayerStatus(paths).command).toBe(
      "pnpm -C apps/app exec loupe generate --out loupe --design-system <dir> --app <dir> --specifier <name>",
    );
  });

  // `generate` takes the specifier from the layer's package.json `name`, so only a layer without one is asked for it.
  it("asks for the specifier only when the layer's package.json has no name to read", () => {
    const { write, paths } = repo();
    rmSync(paths.adaptList);
    const command = () => readLayerStatus(paths).command;
    const bare = "pnpm -C apps/app exec loupe generate --design-system <dir> --app <dir>";

    write("packages/loupe/package.json", `{ "name": "@repo/loupe" }\n`);
    expect(command()).toBe(bare);
    // Saved with a byte order mark, which `generate` reads past too.
    write("packages/loupe/package.json", `\uFEFF{ "name": "@repo/loupe" }\n`);
    expect(command()).toBe(bare);

    write("packages/loupe/package.json", `{ "private": true }\n`);
    expect(command()).toBe(`${bare} --specifier <name>`);
    write("packages/loupe/package.json", `{ "name": "" }\n`);
    expect(command()).toBe(`${bare} --specifier <name>`);
    write("packages/loupe/package.json", `{ not json`);
    expect(command()).toBe(`${bare} --specifier <name>`);
  });

  it("still throws when the read fails for another reason, for the caller to report", () => {
    const { paths } = repo();
    rmSync(paths.adaptList);
    mkdirSync(paths.adaptList);
    expect(() => readLayerStatus(paths)).toThrow(/EISDIR/);
  });
});

describe("formatOf", () => {
  const current = ADAPT_LIST_FORMAT_VERSION;
  const body = (formatVersion: number) =>
    stableJson({ app: ["apps/app"], components: { ds: "ds/components" }, designSystem: ["ds"], formatVersion, modules: {} });

  it("is null for this Loupe's own output", () => {
    expect(formatOf(stampJson(body(current)))).toBeNull();
  });

  it("reads a newer header as newer", () => {
    expect(formatOf(restamp(stampJson(body(current)), 2))).toEqual({ layer: 2, runtime: 1, newer: true });
  });

  it("reads the loader's own field when the header agrees, against the loader's version", () => {
    expect(formatOf(stampJson(body(current + 1)))).toEqual({ layer: current + 1, runtime: current, newer: true });
    expect(formatOf(stampJson(body(0)))).toEqual({ layer: 0, runtime: current, newer: false });
  });

  it("calls format 1 older, which the loader still reads: an install that hasn't rerun init since 0.0.7", () => {
    expect(current).toBe(2);
    expect(formatOf(stampJson(stableJson({ app: ["apps/app"], designSystem: ["ds"], formatVersion: 1, modules: {} })))).toEqual({
      layer: 1,
      runtime: 2,
      newer: false,
    });
  });

  it("leaves a hand-edited file to loupe doctor", () => {
    expect(formatOf(stampJson(body(current)).replace('"ds"', '"other"'))).toBeNull();
  });
});

describe("generateCommand", () => {
  // A pnpm repo, read for its package manager; none of the paths below it need exist.
  const root = realpathSync(mkdtempSync(path.join(tmpdir(), "loupe-command-")));
  writeFileSync(path.join(root, "pnpm-workspace.yaml"), "");
  afterAll(() => rmSync(root, { recursive: true, force: true }));

  it("adds --out, relative to the app, for a layer outside packages/loupe", () => {
    expect(generateCommand({ root, adaptList: `${root}/fixture/app/loupe/adapt-list.json`, app: `${root}/fixture/app` })).toBe(
      "pnpm -C fixture/app exec loupe generate --out loupe",
    );
  });

  it("drops -C when the app is the repo root", () => {
    expect(generateCommand({ root, adaptList: `${root}/packages/loupe/adapt-list.json`, app: root })).toBe(
      "pnpm exec loupe generate",
    );
  });

  // `generate`, run from the app, finds the root itself (generate.test.ts), so no command names one.
  it("prints the commands for an orbix-shaped repo (apps/app, packages/loupe) and other plain paths as before, with no --root", () => {
    expect(generateCommand({ root, adaptList: `${root}/packages/loupe/adapt-list.json`, app: `${root}/apps/app` })).toBe(
      "pnpm -C apps/app exec loupe generate",
    );
    const app = `${root}/apps/@scope/web-app_v2.1`;
    expect(generateCommand({ root, adaptList: `${app}/product.layer/adapt-list.json`, app })).toBe(
      "pnpm -C apps/@scope/web-app_v2.1 exec loupe generate --out product.layer",
    );
  });

  it("quotes a path with anything else in it, so it pastes as one argument", () => {
    expect(generateCommand({ root, adaptList: `${root}/packages/loupe/adapt-list.json`, app: `${root}/apps/Web App` })).toBe(
      "pnpm -C 'apps/Web App' exec loupe generate",
    );
    expect(generateCommand({ root, adaptList: `${root}/packages/product layer/adapt-list.json`, app: `${root}/apps/web` })).toBe(
      "pnpm -C apps/web exec loupe generate --out '../../packages/product layer'",
    );
  });

  it("leaves the placeholders of the command that writes the file again bare beside a quoted path", () => {
    // No package.json at the layer to read a name from, so the specifier is asked for too.
    expect(writeAgainCommand({ root, adaptList: `${root}/packages/loupe/adapt-list.json`, app: `${root}/apps/Web App` })).toBe(
      "pnpm -C 'apps/Web App' exec loupe generate --design-system <dir> --app <dir> --specifier <name>",
    );
  });

  // The doctor's paths come from loupe.ledger.json, which anyone with the branch can edit.
  it("gives a shell each path back as written, running nothing in it", () => {
    const dir = realpathSync(mkdtempSync(path.join(tmpdir(), "loupe-quote-")));
    writeFileSync(path.join(dir, "pnpm-workspace.yaml"), "");
    try {
      const names = ["Web App", "it's", "$(touch ran)", "`touch ran`", "a;touch ran", "*", "~", "a\\b", "x'\"$HOME\"'y"];
      // Windows reads `\` as a separator, so there `a\b` is two folders.
      for (const name of windows ? names.filter((name) => name !== "a\\b") : names) {
        const app = path.join(dir, "apps", name);
        const layer = path.join(dir, "layers", name);
        const command = generateCommand({ root: dir, adaptList: path.join(layer, "adapt-list.json"), app });
        // The shell splits and unquotes the arguments; printf prints each on its own line.
        const argv = execFileSync(posixShell(), ["-c", `set -- ${command.replace(/^pnpm /, "")}; printf '%s\\n' "$@"`], { cwd: dir, encoding: "utf8" });
        expect(argv.split("\n").slice(0, -1)).toEqual(["-C", `apps/${name}`, "exec", "loupe", "generate", "--out", `../../layers/${name}`]);
      }
      expect(readdirSync(dir)).toEqual(["pnpm-workspace.yaml"]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

/** Re-stamps a generated JSON file as another formatVersion would have, with a matching hash. */
function restamp(text: string, version: number): string {
  const lines = text.split("\n");
  const body = [lines[0], ...lines.slice(2)].join("\n");
  const hash = createHash("sha256").update(`${version}\n${body}`, "utf8").digest("hex");
  lines[1] = `  "$generated": "@generated by loupe generate, do not edit (formatVersion ${version}, sha256:${hash})",`;
  return lines.join("\n");
}

function snapshotDir(dir: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const entry of readdirSync(dir, { recursive: true, withFileTypes: true })) {
    if (entry.isFile()) {
      const full = path.join(entry.parentPath, entry.name);
      out[posix(path.relative(dir, full))] = readFileSync(full, "utf8");
    }
  }
  return out;
}
