import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  statSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
import { parseAdaptList } from "../adapt-list.js";
import { run } from "../cli.js";
import { findWorkspace } from "../compat/repo.js";
import { makeRepo, rootAppRepo, shadcnTemplateRepo } from "../compat/repo.fixture.js";
import { generateCommand, writeAgainCommand } from "../layer-status.js";
import { runLoader } from "../loader-runtime.js";
import { extract } from "../meta/command.js";
import { collectSources } from "../meta/sources.js";
import { stableJson } from "../meta/write.js";
import type { ComponentExport, ModuleMeta } from "../meta/types.js";
import { diff } from "./apply.js";
import { parseGenerateArgs, runGenerate } from "./command.js";
import { readHeader, stampJson, stampModule } from "./header.js";
import { adapterModule, coverageOf, plan } from "./plan.js";
import { posix, posixShell } from "../../test/any-system.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "../../../..");
const edgeShapes = path.resolve(here, "../../test/fixtures/edge-shapes/tsconfig.json");
const temps: string[] = [];
afterAll(() => {
  for (const dir of temps) rmSync(dir, { recursive: true, force: true });
});

/**
 * A copy of the fixture repo at a fresh path, a pnpm workspace as an install is: sources
 * copied, `node_modules` linked back to the workspace's. The stand-in Product layer is
 * dropped, so `fixture/app/loupe` starts empty. `inside` puts the workspace in a folder
 * below the git checkout's root.
 */
function fixtureRepo(inside = ""): string {
  const top = mkdtempSync(path.join(tmpdir(), "loupe-generate-"));
  temps.push(top);
  mkdirSync(path.join(top, ".git"));
  const root = path.join(top, inside);
  mkdirSync(root, { recursive: true });
  writeFileSync(path.join(root, "pnpm-workspace.yaml"), "packages:\n  - fixture/*\n");
  cpSync(path.join(repo, "tsconfig.base.json"), path.join(root, "tsconfig.base.json"));
  for (const pkg of ["fixture/design-system", "fixture/app"]) {
    cpSync(path.join(repo, pkg), path.join(root, pkg), {
      recursive: true,
      filter: (source) => !/[/\\](node_modules|\.next|loupe)$/.test(source),
    });
    symlinkSync(path.join(repo, pkg, "node_modules"), path.join(root, pkg, "node_modules"));
  }
  symlinkSync(path.join(repo, "node_modules"), path.join(root, "node_modules"));
  return root;
}

const FIRST_RUN = ["--first"];
const FIRST_ROOTS = { designSystem: "fixture/design-system", app: "fixture/app", specifier: "@/loupe" };
const OUT = "fixture/app/loupe";

function generate(root: string, args: string[] = [], check = false) {
  return runGenerate(
    {
      out: OUT,
      ...(args.includes("--first") ? FIRST_ROOTS : {}),
      check,
      verbose: false,
    },
    root,
  );
}

/** Every file under the Product layer: relative path → bytes and mtime. */
function snapshot(root: string): Map<string, { bytes: string; mtimeMs: number }> {
  const result = new Map<string, { bytes: string; mtimeMs: number }>();
  const base = path.join(root, OUT);
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else {
        result.set(posix(path.relative(base, full)), { bytes: readFileSync(full, "utf8"), mtimeMs: statSync(full).mtimeMs });
      }
    }
  };
  walk(base);
  return result;
}

const bytesOf = (snap: ReturnType<typeof snapshot>) => new Map([...snap].map(([file, { bytes }]) => [file, bytes]));

describe("the generated header", () => {
  it("verifies a module and a JSON file and catches any edit", () => {
    const module = stampModule(`"use client";\n\nexport const a = 1;\n`);
    expect(readHeader(module)).toEqual({ kind: "intact", formatVersion: 1 });
    expect(readHeader(module.replace("a = 1", "a = 2"))).toEqual({ kind: "edited" });

    const json = stampJson(`{\n  "a": 1\n}\n`);
    expect(JSON.parse(json)).toMatchObject({ a: 1 });
    expect(readHeader(json)).toEqual({ kind: "intact", formatVersion: 1 });
    expect(readHeader(json.replace('"a": 1', '"a": 2'))).toEqual({ kind: "edited" });
    expect(readHeader(`{\n  "a": 1\n}\n`)).toEqual({ kind: "foreign" });
  });

  it("counts an edit to the header line itself as a hand edit", () => {
    const module = stampModule(`export const a = 1;\n`);
    const [header = "", ...rest] = module.split("\n");
    expect(readHeader([`${header} mine`, ...rest].join("\n"))).toEqual({ kind: "edited" });
    expect(readHeader(module.replace("formatVersion 1", "formatVersion 2"))).toEqual({ kind: "edited" });
    expect(readHeader(`\n${module}`)).toEqual({ kind: "edited" });
  });

  it("rewrites a file from another formatVersion rather than refusing it", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "loupe-format-"));
    temps.push(dir);
    const body = `{\n  "a": 1\n}\n`;
    const current = stampJson(body);
    const hash = createHash("sha256").update(`0\n${body}`).digest("hex");
    const header = `@generated by loupe generate, do not edit (formatVersion 0, sha256:${hash})`;
    const older = `{\n  "$generated": "${header}",\n${body.slice(2)}`;
    expect(readHeader(older)).toEqual({ kind: "intact", formatVersion: 0 });
    writeFileSync(path.join(dir, "adapt-list.json"), older);
    const result = diff(dir, new Map([["adapt-list.json", current]]));
    expect(result.refusals).toEqual([]);
    expect(result.changes).toEqual([{ file: "adapt-list.json", action: "write", why: "formatVersion" }]);
  });
});

describe("what gets an Adapter", () => {
  const module = (client: boolean, entry: ComponentExport): ModuleMeta => ({
    formatVersion: 1,
    engine: "ts-morph",
    source: "apps/app/x.tsx",
    client,
    files: {},
    exports: { X: entry },
  });
  const editable: ComponentExport = {
    kind: "component",
    shape: "function",
    props: { open: { editable: true, kind: "options", status: "type-only", options: [false, true], from: "repo" } },
  };

  it("adapts a client product component with an Editable prop, and nothing else", () => {
    expect(coverageOf(module(true, editable), editable, "app")).toEqual({ outcome: "adapter" });
    expect(coverageOf(module(false, editable), editable, "app")).toEqual({
      outcome: "inspect-only",
      reason: "server component",
    });
    // Design-system modules need no directive: the loader swaps them from client files.
    expect(coverageOf(module(false, editable), editable, "ds")).toEqual({ outcome: "adapter" });
    const none: ComponentExport = {
      ...editable,
      props: { onClick: { editable: false, reason: "FUNCTION", from: "repo" } },
    };
    expect(coverageOf(module(true, none), none, "app")).toEqual({
      outcome: "inspect-only",
      reason: "no Editable prop",
    });
  });

  it("skips every shape createAdapter does not wrap and keeps the rest", () => {
    const { modules } = extract(collectSources(edgeShapes, ["components"]), "ts-morph");
    const rebased = modules.map((m) => ({ ...m, source: `edge/${m.source}` }));
    const result = plan({
      outDir: "out",
      specifier: "@x/loupe",
      designSystem: { root: "edge", components: "edge/components" },
      app: { root: "app" },
      modules: rebased,
    });
    const outcome = (name: string) => result.coverage.find((c) => c.name === name)?.coverage;
    expect(outcome("Fwd")).toEqual({ outcome: "adapter" });
    expect(outcome("Memo")).toEqual({ outcome: "adapter" });
    expect(outcome("Klass")).toEqual({ outcome: "skipped-by-shape", reason: "class" });
    expect(outcome("Lazy")).toEqual({ outcome: "skipped-by-shape", reason: "lazy" });
    expect(outcome("AliasedMemo")).toEqual({ outcome: "skipped-by-shape", reason: "alias" });
    const nested = (name: string) =>
      result.coverage.find((c) => c.source === "edge/components/nested/reexport.tsx" && c.name === name)?.coverage;
    expect(nested("Alert")).toEqual({ outcome: "skipped-by-shape", reason: "re-export" });
    expect(nested("Panel")).toEqual({ outcome: "skipped-by-shape", reason: "type and value" });
    // A name that is a value and a type is re-exported as a value, which keeps both.
    const reexport = modules.find((m) => m.source === "components/nested/reexport.tsx");
    expect(reexport?.exports.Size).toEqual({ kind: "other" });
    expect(adapterModule(reexport as ModuleMeta, ["Plain"], "x")).toContain(`export { Alert, Panel, Size } from "x";`);
    // No package.json: the Adapter imports its original by relative path.
    expect(result.files.get("adapters/ds/shapes.tsx")).toContain('from "../../../edge/components/shapes"');
  });
});

describe("the Adapter module", () => {
  it("re-exports every other name explicitly, values and types apart, never export *", () => {
    const module: ModuleMeta = {
      formatVersion: 1,
      engine: "ts-morph",
      source: "ds/components/ui/button.tsx",
      client: false,
      files: {},
      exports: {
        Button: { kind: "component", shape: "function", props: {} },
        ButtonProps: { kind: "type" },
        buttonVariants: { kind: "other" },
      },
    };
    expect(adapterModule(module, ["Button"], "@x/ds/components/ui/button")).toBe(
      [
        `"use client";`,
        "",
        `import { createAdapter } from "@danarocha/loupe/runtime";`,
        `import { Button as Button$original } from "@x/ds/components/ui/button";`,
        "",
        `export { buttonVariants } from "@x/ds/components/ui/button";`,
        `export type { ButtonProps } from "@x/ds/components/ui/button";`,
        "",
        `export const Button = createAdapter("Button", Button$original, { props: {} });`,
        "",
      ].join("\n"),
    );
  });
  it("passes each adapted component's prop metadata to createAdapter, keys sorted, State flags included", () => {
    const flag = (state: boolean) => ({
      editable: true as const,
      from: "@base-ui/react",
      kind: "options" as const,
      status: "type-only" as const,
      options: [false, true],
      ...(state ? { state: true as const } : {}),
    });
    const module: ModuleMeta = {
      formatVersion: 1,
      engine: "ts-morph",
      source: "ds/components/ui/dialog.tsx",
      client: true,
      files: {},
      exports: {
        Dialog: { kind: "component", shape: "function", props: { open: flag(true), modal: flag(false) } },
        DialogTitle: { kind: "component", shape: "function", props: { modal: flag(false) } },
      },
    };
    const lines = adapterModule(module, ["Dialog", "DialogTitle"], "@x/ds/components/ui/dialog").split("\n");
    expect(lines).toContain(
      `export const DialogTitle = createAdapter("DialogTitle", DialogTitle$original, { props: {"modal":{"editable":true,"from":"@base-ui/react","kind":"options","options":[false,true],"status":"type-only"}} });`,
    );
    const dialog = lines.find((line) => line.startsWith("export const Dialog ="));
    const json = dialog?.match(/\{ props: (.*) \}\);$/)?.[1];
    expect(Object.keys(JSON.parse(json ?? "{}"))).toEqual(["modal", "open"]);
    expect(JSON.parse(json ?? "{}").open.state).toBe(true);
  });
});

describe("loupe generate on the fixture", () => {
  const root = fixtureRepo();
  const first = generate(root, FIRST_RUN);
  const after = snapshot(root);

  it("adapts Button, DropdownMenuItem, AlertDialog and MemberRowMenu from metadata alone", () => {
    expect(first.ok).toBe(true);
    const list = JSON.parse(after.get("adapt-list.json")?.bytes ?? "{}");
    expect(list.modules["fixture/design-system/components/ui/button.tsx"]).toEqual({
      adapter: "@/loupe/adapters/ds/ui/button",
      adapted: ["Button"],
    });
    expect(list.modules["fixture/design-system/components/ui/dropdown-menu.tsx"].adapted).toContain("DropdownMenuItem");
    expect(list.modules["fixture/design-system/components/ui/alert-dialog.tsx"].adapted).toContain("AlertDialog");
    expect(list.modules["fixture/app/components/product/member-row-menu.tsx"]).toEqual({
      adapter: "@/loupe/adapters/app/components/product/member-row-menu",
      adapted: ["MemberRowMenu"],
    });
    expect(after.get("adapters/ds/ui/button.tsx")?.bytes).toContain(
      `export { buttonVariants } from "@fixture/design-system/components/ui/button";`,
    );
    expect(after.get("adapters/app/components/product/member-row-menu.tsx")?.bytes).toContain(
      `from "../../../../../components/product/member-row-menu";`,
    );
    // Metadata for every component module, Adapter or not, mirroring the source tree.
    expect(after.has("meta/app/app/page.tsx.json")).toBe(true);
    expect(JSON.parse(after.get("meta/ds/ui/button.tsx.json")?.bytes ?? "{}").source).toBe(
      "fixture/design-system/components/ui/button.tsx",
    );
    expect(first.lines.join("\n")).toMatch(/Coverage: \d+ Adapters · \d+ Inspect only · \d+ skipped by shape/);
    // InviteMemberDialog's one prop, its trigger, is not Editable.
    expect(after.has("meta/app/components/product/invite-member-dialog.tsx.json")).toBe(true);
    expect(list.modules["fixture/app/components/product/invite-member-dialog.tsx"]).toBeUndefined();
    for (const [file, { bytes }] of after) expect(readHeader(bytes).kind, file).toBe("intact");
  });

  it("writes zero bytes on a rerun and on --check, reading the roots back from adapt-list.json", () => {
    const again = generate(root);
    expect(again.ok).toBe(true);
    expect(again.changes).toEqual([]);
    const check = generate(root, [], true);
    expect(check.ok).toBe(true);
    expect(check.changes).toEqual([]);
    expect(snapshot(root)).toEqual(after);
  });

  // `init` generates before `pnpm install`, when nothing resolves the `withLoupe` it wraps the config in; after it, the
  // config's default export is a function. Read as a source, that made a fresh install's own check fail.
  it("never reads next.config.ts, so its output is the same before and after withLoupe resolves", () => {
    const root = fixtureRepo();
    writeFileSync(
      path.join(root, "fixture/app/next.config.ts"),
      'import { withLoupe } from "./with-loupe";\n\nexport default withLoupe({});\n',
    );
    expect(generate(root, FIRST_RUN).ok).toBe(true);
    writeFileSync(
      path.join(root, "fixture/app/with-loupe.d.ts"),
      "export declare function withLoupe(config: object): (phase: string) => Promise<object>;\n",
    );
    expect(generate(root, [], true).changes).toEqual([]);
  });

  // What Git for Windows checks out by default (`core.autocrlf=true`): every text file, the generated ones too.
  it("finds nothing to change in a checkout whose line endings are CRLF", () => {
    const root = fixtureRepo();
    // What an extractor could carry over from the source, line endings and all: a doc comment and a type over lines.
    writeFileSync(
      path.join(root, "fixture/design-system/components/ui/notice.tsx"),
      [
        "/**",
        " * A notice,",
        " * over two lines.",
        " */",
        "export function Notice({",
        '  tone = "calm",',
        "}: {",
        "  /**",
        "   * How loud it is,",
        "   * over two lines.",
        "   */",
        "  tone?:",
        '    | "calm"',
        '    | "loud";',
        "  on?: (value: {",
        "    first: string;",
        "    second: number;",
        "  }) => void;",
        "}) {",
        "  return <div data-tone={tone} />;",
        "}",
        "",
      ].join("\n"),
    );
    expect(generate(root, FIRST_RUN).ok).toBe(true);
    for (const folder of ["fixture/app", "fixture/design-system"]) {
      for (const entry of readdirSync(path.join(root, folder), { recursive: true, withFileTypes: true })) {
        const file = path.join(entry.parentPath, entry.name);
        if (!entry.isFile() || file.includes("node_modules")) continue;
        // A checkout on Windows has these already.
        writeFileSync(file, readFileSync(file, "utf8").replace(/\r?\n/g, "\r\n"));
      }
    }
    const check = generate(root, [], true);
    expect(check.refusals).toEqual([]);
    expect(check.changes).toEqual([]);
    expect(check.ok).toBe(true);
  });

  it("is byte-identical from a second copy at another path", () => {
    const other = fixtureRepo();
    expect(generate(other, FIRST_RUN).ok).toBe(true);
    expect(bytesOf(snapshot(other))).toEqual(bytesOf(after));
  });

  it("refuses a hand-edited Adapter, writing nothing, until it is deleted", async () => {
    const edited = path.join(root, OUT, "adapters/ds/ui/button.tsx");
    const original = readFileSync(edited, "utf8");
    writeFileSync(edited, original.replace(`"Button", Button$original`, `"Button", Button$original /* mine */`));
    // A missing file the run would otherwise restore shows that nothing is written.
    unlinkSync(path.join(root, OUT, "meta/ds/ui/badge.tsx.json"));

    for (const check of [false, true]) {
      const refused = generate(root, [], check);
      expect(refused.ok).toBe(false);
      expect(refused.refusals).toEqual([{ file: "adapters/ds/ui/button.tsx", why: "edited" }]);
      // The same run again, not a bare `loupe generate` that would drop its `--out`, and without
      // --check, which would only report the file missing.
      expect(refused.lines).toContain(
        `${OUT}/adapters/ds/ui/button.tsx: edited by hand since loupe generate wrote it. Delete it or git restore it, then run it again${check ? " without --check" : ""}.`,
      );
      expect(readFileSync(edited, "utf8")).toContain("/* mine */");
      expect(snapshot(root).has("meta/ds/ui/badge.tsx.json")).toBe(false);
    }
    const errors: string[] = [];
    const io = { out: () => {}, err: (line: string) => errors.push(line), cwd: root };
    const code = await run(["generate", "--check", "--out", OUT], io);
    expect(code).toBe(1);
    expect(errors.join("\n")).toContain("adapters/ds/ui/button.tsx: edited by hand");

    unlinkSync(edited);
    expect(generate(root).ok).toBe(true);
    expect(bytesOf(snapshot(root))).toEqual(bytesOf(after));
  });

  it("refuses a file it did not write at a path it needs", () => {
    const other = fixtureRepo();
    mkdirSync(path.join(other, OUT), { recursive: true });
    const foreign = `{"formatVersion":1,"designSystem":[],"app":[],"modules":{}}\n`;
    writeFileSync(path.join(other, OUT, "adapt-list.json"), foreign);
    const refused = generate(other, FIRST_RUN);
    expect(refused.refusals).toEqual([{ file: "adapt-list.json", why: "foreign" }]);
    expect(readdirSync(path.join(other, OUT))).toEqual(["adapt-list.json"]);
  });

  it("deletes the Adapter of a component that left the set", () => {
    const other = fixtureRepo();
    expect(generate(other, FIRST_RUN).ok).toBe(true);
    const menu = path.join(other, "fixture/app/components/product/member-row-menu.tsx");
    writeFileSync(menu, readFileSync(menu, "utf8").replace(/"use client";\r?\n/, ""));
    const second = generate(other);
    const stale = { file: "adapters/app/components/product/member-row-menu.tsx", action: "delete", why: "stale" };
    expect(second.changes).toContainEqual(stale);
    const files = snapshot(other);
    expect(files.has("adapters/app/components/product/member-row-menu.tsx")).toBe(false);
    // Its neighbours' stay.
    expect(files.has("adapters/app/components/product/organization-header.tsx")).toBe(true);
    expect(JSON.parse(files.get("adapt-list.json")?.bytes ?? "{}").modules).not.toHaveProperty(
      "fixture/app/components/product/member-row-menu.tsx",
    );
  });

  it("refuses a hand-edited adapt-list.json before believing the roots in it", () => {
    const other = fixtureRepo();
    expect(generate(other, FIRST_RUN).ok).toBe(true);
    const list = path.join(other, OUT, "adapt-list.json");
    writeFileSync(list, readFileSync(list, "utf8").replace(`"fixture/app"`, `"fixture/nope"`));
    const refused = generate(other);
    expect(refused.ok).toBe(false);
    expect(refused.refusals).toEqual([{ file: "adapt-list.json", why: "edited" }]);
    // Not "Delete it": a run without flags reads its roots from this file.
    expect(refused.lines[0]).toBe(`${OUT}/adapt-list.json: edited by hand since loupe generate wrote it. Restore it with git, then run it again.`);
    // A rerun with --check would write nothing.
    expect(generate(other, [], true).lines[0]).toBe(
      `${OUT}/adapt-list.json: edited by hand since loupe generate wrote it. Restore it with git, then run it again without --check.`,
    );
  });

  /** adapt-list.json as Loupe 0.0.7 wrote it: format 1, with no components folder, which it read as `<root>/components`. */
  function writeFormat1(file: string): string {
    const current = readFileSync(file, "utf8");
    const { $generated: _, components: __, ...list } = JSON.parse(current);
    writeFileSync(file, stampJson(stableJson({ ...list, formatVersion: 1 })));
    expect(readHeader(readFileSync(file, "utf8"))).toEqual({ kind: "intact", formatVersion: 1 });
    return current;
  }

  it("reads the roots and the components folder back from Loupe 0.0.7's format 1 adapt-list.json, and rewrites it", () => {
    const other = fixtureRepo();
    expect(generate(other, FIRST_RUN).ok).toBe(true);
    const file = path.join(other, OUT, "adapt-list.json");
    const current = writeFormat1(file);
    expect(parseAdaptList(readFileSync(file, "utf8"), file)).toMatchObject({
      formatVersion: 1,
      components: { "fixture/design-system": "fixture/design-system/components" },
    });

    // --check says why it would write, and writes nothing.
    const check = generate(other, [], true);
    expect(check.ok).toBe(false);
    expect(check.lines).toContain(`${OUT}/adapt-list.json: written by another formatVersion. Run it again without --check.`);

    const rerun = generate(other);
    expect(rerun.ok).toBe(true);
    expect(rerun.changes).toEqual([{ file: "adapt-list.json", action: "write", why: "formatVersion" }]);
    expect(readFileSync(file, "utf8")).toBe(current);
  });

  it("reads the roots back from an adapt-list.json in a formatVersion it can't read, and rewrites it", () => {
    const other = fixtureRepo();
    expect(generate(other, FIRST_RUN).ok).toBe(true);
    const file = path.join(other, OUT, "adapt-list.json");
    const current = readFileSync(file, "utf8");
    const { $generated: _, ...list } = JSON.parse(current);
    writeFileSync(file, stampJson(stableJson({ ...list, formatVersion: 0 })));

    const rerun = generate(other);
    expect(rerun.ok).toBe(true);
    expect(rerun.changes).toEqual([{ file: "adapt-list.json", action: "write", why: "formatVersion" }]);
    expect(readFileSync(file, "utf8")).toBe(current);
  });

  it("says to run loupe init when the components folder adapt-list.json records is gone, and finds it when named by hand", () => {
    const other = fixtureRepo();
    expect(generate(other, FIRST_RUN).ok).toBe(true);
    mkdirSync(path.join(other, "fixture/design-system/src"));
    renameSync(path.join(other, "fixture/design-system/components"), path.join(other, "fixture/design-system/src/components"));
    expect(() => generate(other)).toThrow(
      "fixture/design-system/components, the components folder adapt-list.json records, is gone. Run loupe init to read where it is now.",
    );
    // Named by hand, the design system's folder is found again, as the check finds it.
    expect(generate(other, FIRST_RUN).ok).toBe(true);
    const file = path.join(other, OUT, "adapt-list.json");
    expect(parseAdaptList(readFileSync(file, "utf8"), file).components).toEqual({
      "fixture/design-system": "fixture/design-system/src/components",
    });
  });

  it("keeps the new file when a source is renamed by case only", () => {
    const other = fixtureRepo();
    expect(generate(other, FIRST_RUN).ok).toBe(true);
    const ui = path.join(other, "fixture/design-system/components/ui");
    renameSync(path.join(ui, "badge.tsx"), path.join(ui, "Badge.tsx.tmp"));
    renameSync(path.join(ui, "Badge.tsx.tmp"), path.join(ui, "Badge.tsx"));
    expect(generate(other).ok).toBe(true);
    const files = snapshot(other);
    expect(readdirSync(path.join(other, OUT, "adapters/ds/ui"))).toContain("Badge.tsx");
    expect(files.has("meta/ds/ui/Badge.tsx.json")).toBe(true);
    expect(generate(other, [], true).ok).toBe(true);
  });

  it("clears bytes staged by an interrupted run", () => {
    const other = fixtureRepo();
    expect(generate(other, FIRST_RUN).ok).toBe(true);
    writeFileSync(path.join(other, OUT, "adapters/ds/ui/button.tsx.loupe-tmp"), "half");
    const check = generate(other, [], true);
    expect(check.ok).toBe(false);
    // The same run again, without --check: a bare `loupe generate` would drop its `--out`.
    expect(check.lines).toContain(`${OUT}/adapters/ds/ui/button.tsx.loupe-tmp: left over from an interrupted run. Run it again without --check.`);
    expect(generate(other).ok).toBe(true);
    expect(snapshot(other).has("adapters/ds/ui/button.tsx.loupe-tmp")).toBe(false);
  });

  it("prints its usage for --help", async () => {
    const out: string[] = [];
    expect(await run(["generate", "--help"], { out: (l) => out.push(l), err: () => {} })).toBe(0);
    expect(out.join("\n")).toContain("Usage: loupe generate");
  });
});

// `init`, `doctor` and `withLoupe` take the workspace as the repo root, so the
// Product layer's paths are relative to it; `generate` run with no --root must agree.
describe("the root of a workspace inside a larger git checkout", () => {
  /** The fixture as a pnpm workspace in `web/`, below the git checkout's root. */
  function nestedRepo() {
    const root = fixtureRepo("web");
    return { root, top: path.dirname(root), app: path.join(root, "fixture/app") };
  }

  /**
   * Runs a command Loupe prints as pnpm runs it: each placeholder filled in from `fill`,
   * the words read by a shell, then `generate` run from the `-C` folder.
   */
  function runPrinted(command: string, root: string, fill: Record<string, string> = {}) {
    const filled = command.replace(/(--[\w-]+) <\w+>/g, (placeholder, flag: string) => (fill[flag] ? `${flag} ${fill[flag]}` : placeholder));
    const words = execFileSync(posixShell(), ["-c", `set -- ${filled}; printf '%s\\n' "$@"`], { encoding: "utf8" }).split("\n").slice(0, -1);
    expect(words.slice(0, 2)).toEqual(["pnpm", "-C"]);
    expect(words.slice(3, 6)).toEqual(["exec", "loupe", "generate"]);
    const options = parseGenerateArgs(words.slice(6));
    if (typeof options === "string") throw new Error(options);
    return runGenerate(options, path.join(root, words[2] ?? ""));
  }

  it("rewrites the layer in place from the app folder, reading the roots back", () => {
    const { root, app } = nestedRepo();
    // `init` passes the workspace as the root.
    expect(runGenerate({ out: OUT, root, ...FIRST_ROOTS, check: false, verbose: false }, root).ok).toBe(true);
    const { text: command } = generateCommand({ root, adaptList: path.join(root, OUT, "adapt-list.json"), app });
    expect(command).toBe("pnpm -C fixture/app exec loupe generate --out loupe");
    const rerun = runPrinted(command, root);
    expect(rerun.ok).toBe(true);
    expect(rerun.changes).toEqual([]);
  });

  it("writes a missing default layer again into the workspace, not the outer checkout", () => {
    const { root, top, app } = nestedRepo();
    const adaptList = path.join(root, "packages/loupe/adapt-list.json");
    const { text: command } = writeAgainCommand({ root, adaptList, app });
    expect(command).toBe("pnpm -C fixture/app exec loupe generate --design-system <dir> --app <dir> --specifier <name>");
    const written = runPrinted(command, root, { "--design-system": "../design-system", "--app": ".", "--specifier": "@repo/loupe" });
    expect(written.ok).toBe(true);
    expect(parseAdaptList(readFileSync(adaptList, "utf8"), adaptList)).toMatchObject({
      designSystem: ["fixture/design-system"],
      app: ["fixture/app"],
    });
    expect(existsSync(path.join(top, "packages"))).toBe(false);
  });

  it("takes the pnpm workspace past an app whose own package.json declares workspaces", () => {
    const { root, top, app } = nestedRepo();
    const manifest = path.join(app, "package.json");
    writeFileSync(manifest, JSON.stringify({ ...JSON.parse(readFileSync(manifest, "utf8")), workspaces: ["components/*"] }));
    const adaptList = path.join(root, "packages/loupe/adapt-list.json");
    const { text: command } = writeAgainCommand({ root, adaptList, app });
    const written = runPrinted(command, root, { "--design-system": "../design-system", "--app": ".", "--specifier": "@repo/loupe" });
    expect(written.ok).toBe(true);
    expect(parseAdaptList(readFileSync(adaptList, "utf8"), adaptList)).toMatchObject({
      designSystem: ["fixture/design-system"],
      app: ["fixture/app"],
    });
    expect(existsSync(path.join(app, "packages"))).toBe(false);
    expect(existsSync(path.join(top, "packages"))).toBe(false);
  });

  // It can only reach the fallback where no workspace sits above the temp folder.
  it.skipIf(findWorkspace(tmpdir()) !== undefined)("still takes the nearest .git when no folder above declares a workspace", () => {
    const root = fixtureRepo();
    rmSync(path.join(root, "pnpm-workspace.yaml"));
    const app = path.join(root, "fixture/app");
    const written = runGenerate({ out: "loupe", designSystem: "../design-system", app: ".", specifier: "@/loupe", check: false, verbose: false }, app);
    expect(written.ok).toBe(true);
    const adaptList = path.join(app, "loupe/adapt-list.json");
    expect(parseAdaptList(readFileSync(adaptList, "utf8"), adaptList)).toMatchObject({ app: ["fixture/app"] });
  });
});

describe("loupe generate --design-system by hand", () => {
  it("finds the components folder as loupe check does, in shadcn's monorepo template", () => {
    const root = makeRepo({}, shadcnTemplateRepo);
    const written = runGenerate(
      { out: "packages/loupe", designSystem: "packages/ui", app: "apps/web", specifier: "@repo/loupe", check: false, verbose: false },
      root,
    );
    expect(written.ok).toBe(true);
    const file = path.join(root, "packages/loupe/adapt-list.json");
    expect(parseAdaptList(readFileSync(file, "utf8"), file).components).toEqual({ "packages/ui": "packages/ui/src/components" });
    // Mirrored from inside the components folder, as for `components` today.
    expect(existsSync(path.join(root, "packages/loupe/adapters/ds/button.tsx"))).toBe(true);
    expect(existsSync(path.join(root, "packages/loupe/meta/ds/button.tsx.json"))).toBe(true);
  });

  // A folder named `..x` is inside the repo: only `..` leads out of it.
  it("takes a flag's folder whose name begins with two dots, and refuses one outside the repo or a design system at its root", () => {
    const root = makeRepo({ "..ds/package.json": { name: "ds" }, "..app/package.json": { name: "app" } }, shadcnTemplateRepo);
    const run = (flags: { out: string; designSystem: string; app: string }) =>
      runGenerate({ ...flags, specifier: "@repo/loupe", check: false, verbose: false }, root);
    // Past the containment checks, to the next thing it needs.
    expect(() => run({ out: "..out/loupe", designSystem: "..ds", app: "apps/web" })).toThrow("Found no components folder in ..ds");
    expect(() => run({ out: "packages/loupe", designSystem: "packages/ui", app: "..app" })).toThrow(`No tsconfig.json at ${path.join("..app", "tsconfig.json")}`);
    expect(() => run({ out: "../loupe", designSystem: "packages/ui", app: "apps/web" })).toThrow("is outside the repo at");
    expect(() => run({ out: "packages/loupe", designSystem: "..", app: "apps/web" })).toThrow("--design-system must be a directory inside the repo");
    // The repo's root is no design system's folder, as `loupe check` says too. It may be an app's: see below.
    expect(() => run({ out: "packages/loupe", designSystem: ".", app: "apps/web" })).toThrow("--design-system must be a directory inside the repo, below its root");
    expect(() => run({ out: "packages/loupe", designSystem: "packages/ui", app: ".." })).toThrow("--app must be a directory inside the repo");
  });

  // `generate` doesn't ask what the root is: `init` does. Here the root is the monorepo's, with its apps below it as
  // packages of their own, so the root app owns no component and nothing of apps/web is read as it.
  it("takes --app . in a repo whose root is no Next app, and reads no package below it as the app", () => {
    const root = makeRepo({}, shadcnTemplateRepo);
    const run = runGenerate(
      { out: "packages/loupe", designSystem: "packages/ui", app: ".", specifier: "@repo/loupe", check: false, verbose: true },
      root,
    );
    expect(run.ok).toBe(true);
    const list = parseAdaptList(readFileSync(path.join(root, "packages/loupe/adapt-list.json"), "utf8"));
    expect(list.app).toEqual([""]);
    expect(Object.keys(list.modules).filter((source) => !source.startsWith("packages/ui/"))).toEqual([]);
    expect(run.lines).toContain("apps/web/: not the app's, a package of its own (it has a package.json)");
  });

  // By where it really is: a link on the way, to the folder or above it, leads out however the path is spelled.
  it.each(["..out/loupe", "linked/loupe", "linked"])("refuses --out %s, which a link leads out of the repo", (out) => {
    const root = makeRepo({}, shadcnTemplateRepo);
    const outside = mkdtempSync(path.join(tmpdir(), "loupe-outside-"));
    symlinkSync(outside, path.join(root, out.split("/")[0] as string));
    const roots = { designSystem: "packages/ui", app: "apps/web", specifier: "@repo/loupe" };
    for (const check of [false, true]) {
      expect(() => runGenerate({ ...roots, out, check, verbose: false }, root)).toThrow("is outside the repo at");
    }
    expect(readdirSync(outside)).toEqual([]);
  });

  // A design system read whole, from its root, with the Product layer inside it: the layer isn't read back as source.
  it("leaves the Product layer out of a design system read from its root", () => {
    const root = makeRepo({}, shadcnTemplateRepo);
    const roots = { out: "packages/ui/loupe", designSystem: "packages/ui", app: "apps/web", specifier: "@repo/loupe" };
    expect(runGenerate({ ...roots, components: "packages/ui", check: false, verbose: false }, root).ok).toBe(true);
    // In an install its Adapters are components too, as createAdapter keeps the original's type: one stands in.
    writeFileSync(path.join(root, "packages/ui/loupe/stand-in.tsx"), "export function StandIn(props: { size?: 'sm' | 'lg' }) {\n  return null;\n}\n");
    const again = runGenerate({ out: roots.out, check: true, verbose: false }, root);
    expect(again.coverage.map((entry) => entry.source)).not.toContain("packages/ui/loupe/stand-in.tsx");
    expect(again.ok).toBe(true);
  });

  // As Loupe 0.0.7 read them by hand: `generate` reads `.ts` components, though `loupe check` grades only `.tsx` ones.
  it("finds a components folder of .ts components alone", () => {
    const root = makeRepo(
      {
        "packages/ui/src/components/button.tsx": null,
        "packages/ui/src/components/button.ts":
          'import { createElement } from "react";\nexport function Button(props: { size?: "sm" | "lg" }) {\n  return createElement("button", { "data-size": props.size });\n}\n',
      },
      shadcnTemplateRepo,
    );
    const written = runGenerate(
      { out: "packages/loupe", designSystem: "packages/ui", app: "apps/web", specifier: "@repo/loupe", check: false, verbose: false },
      root,
    );
    expect(written.ok).toBe(true);
    const file = path.join(root, "packages/loupe/adapt-list.json");
    expect(parseAdaptList(readFileSync(file, "utf8"), file).components).toEqual({ "packages/ui": "packages/ui/src/components" });
    expect(existsSync(path.join(root, "packages/loupe/meta/ds/button.ts.json"))).toBe(true);
  });

  // `.ts` counts only where no folder holds a `.tsx`, so a barrel in `components` doesn't move today's folder.
  it("finds the folder of .tsx components before one of .ts files alone", () => {
    const root = makeRepo(
      { "packages/ui/components.json": null, "packages/ui/components/index.ts": 'export * from "../src/components/button";\n' },
      shadcnTemplateRepo,
    );
    const roots = { out: "packages/loupe", designSystem: "packages/ui", app: "apps/web", specifier: "@repo/loupe" };
    expect(runGenerate({ ...roots, check: false, verbose: false }, root).ok).toBe(true);
    const file = path.join(root, "packages/loupe/adapt-list.json");
    expect(parseAdaptList(readFileSync(file, "utf8"), file).components).toEqual({ "packages/ui": "packages/ui/src/components" });
  });

  // The loader resolves an import to its real path, so the modules a link leads to are recorded by theirs.
  it("records the modules of a components folder that links inside the design system by their real paths", () => {
    const button = shadcnTemplateRepo["packages/ui/src/components/button.tsx"] as string;
    const root = makeRepo(
      {
        "packages/ui/src/components/button.tsx": null,
        "packages/ui/src/primitives/button.tsx": button,
        "apps/web/app/page.tsx": '"use client";\nimport { Button } from "@workspace/ui/primitives/button";\n',
      },
      shadcnTemplateRepo,
    );
    symlinkSync("src/primitives", path.join(root, "packages/ui/primitives"));
    const roots = { out: "packages/loupe", designSystem: "packages/ui", app: "apps/web", specifier: "@repo/loupe" };
    expect(runGenerate({ ...roots, components: "packages/ui/primitives", check: false, verbose: false }, root).ok).toBe(true);
    const file = path.join(root, "packages/loupe/adapt-list.json");
    const list = parseAdaptList(readFileSync(file, "utf8"), file);
    expect(list.components).toEqual({ "packages/ui": "packages/ui/src/primitives" });
    expect(Object.keys(list.modules)).toEqual(["packages/ui/src/primitives/button.tsx"]);

    const real = realpathSync(root);
    const page = path.join(real, "apps/web/app/page.tsx");
    const { code } = runLoader(readFileSync(page, "utf8"), page, { root: real, adaptList: path.join(real, "packages/loupe/adapt-list.json") });
    expect(code).toContain('from "@repo/loupe/adapters/ds/button"');
    expect(runGenerate({ out: roots.out, check: true, verbose: false }, root).ok).toBe(true);
  });

  it("points to loupe check when the design system has no components folder", () => {
    const root = makeRepo({ "packages/ui/src/components/button.tsx": null, "packages/ui/src/lib/utils.ts": null }, shadcnTemplateRepo);
    expect(() =>
      runGenerate({ out: "packages/loupe", designSystem: "packages/ui", app: "apps/web", specifier: "@repo/loupe", check: false, verbose: false }, root),
    ).toThrow("Found no components folder in packages/ui: no folder there holds a component .ts or .tsx file. Run loupe check to see where it looked.");
  });
});

// The root is the app's package, less every package below it: the design system, the Product layer and any other.
describe("loupe generate on an app at the workspace root", () => {
  const badge = '"use client";\n\nexport function Badge(props: { tone?: "info" | "warn" }) {\n  return <span data-tone={props.tone} />;\n}\n';
  const page = [
    '"use client";',
    'import { Button } from "../packages/design-system/components/ui/button";',
    'import { Badge } from "../packages/utils/badge";',
    'import { RowMenu } from "../components/row-menu";',
    'import { Invoice } from "../features/billing/invoice";',
    "",
    "export function Page() {",
    "  return <><Button /><Badge /><RowMenu /><Invoice /></>;",
    "}",
    "",
  ].join("\n");
  const root = makeRepo(
    {
      "app/page.tsx": page,
      // Another workspace package, below the root as the design system is, and no file of the app's.
      "packages/utils/package.json": { name: "@repo/utils" },
      "packages/utils/badge.tsx": badge,
      // A folder outside the workspace's globs whose package.json only sets the module type: a package all the same.
      "features/billing/package.json": { type: "module" },
      "features/billing/invoice.tsx": badge.replace("Badge", "Invoice"),
      // A dependency's source, which only the root's node_modules holds.
      "node_modules/@acme/menu/package.json": { name: "@acme/menu" },
      "node_modules/@acme/menu/src/menu.tsx": badge.replace("Badge", "Menu"),
    },
    rootAppRepo,
  );
  const roots = { out: "packages/loupe", designSystem: "packages/design-system", app: ".", specifier: "@repo/loupe" };
  const first = runGenerate({ ...roots, check: false, verbose: false }, root);
  const layer = path.join(root, "packages/loupe");
  const files = (dir: string): string[] =>
    readdirSync(path.join(layer, dir), { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => posix(path.relative(layer, path.join(entry.parentPath, entry.name))))
      .sort();

  it("adapts the app's own component and the design system's, and reads no other package as the app", () => {
    expect(first.ok).toBe(true);
    const list = parseAdaptList(readFileSync(path.join(layer, "adapt-list.json"), "utf8"));
    expect(list.app).toEqual([""]);
    expect(JSON.parse(readFileSync(path.join(layer, "adapt-list.json"), "utf8")).app).toEqual(["."]);
    expect(list.modules).toEqual({
      "components/row-menu.tsx": { adapter: "@repo/loupe/adapters/app/components/row-menu", adapted: ["RowMenu"] },
      "packages/design-system/components/ui/button.tsx": { adapter: "@repo/loupe/adapters/ds/ui/button", adapted: ["Button"] },
    });
    // The design system is mirrored under ds/ alone; nothing of packages/ or node_modules/ under app/.
    expect(files("meta")).toEqual([
      "meta/app/app/layout.tsx.json",
      "meta/app/app/page.tsx.json",
      "meta/app/components/row-menu.tsx.json",
      "meta/ds/ui/button.tsx.json",
    ]);
    expect(readFileSync(path.join(layer, "adapters/app/components/row-menu.tsx"), "utf8")).toContain(
      'from "../../../../../components/row-menu";',
    );
  });

  it("is up to date on --check, reading the root back from adapt-list.json", () => {
    expect(runGenerate({ out: roots.out, check: true, verbose: false }, root).ok).toBe(true);
  });

  it("names on --verbose each folder it left out of the app as a package", () => {
    const { lines } = runGenerate({ out: roots.out, check: true, verbose: true }, root);
    const left = lines.filter((line) => line.endsWith("not the app's, a package of its own (it has a package.json)"));
    expect(left.map((line) => line.split(":")[0])).toEqual(["features/billing/", "packages/design-system/", "packages/utils/"]);
  });

  it("swaps the app's and the design system's imports in the loader, and anchors no other package's component", () => {
    const real = realpathSync(root);
    const file = path.join(real, "app/page.tsx");
    const { code } = runLoader(page, file, { root: real, adaptList: path.join(real, "packages/loupe/adapt-list.json") });
    expect(code).toContain('import { RowMenu } from "@repo/loupe/adapters/app/components/row-menu";');
    expect(code).toContain('import { Button } from "@repo/loupe/adapters/ds/ui/button";');
    expect(code).toContain('import { Badge } from "../packages/utils/badge";');
    expect(code).toContain('<RowMenu data-ds-anchor={"app/page.tsx › Page › RowMenu[1]"}');
    expect(code).toContain('<Button data-ds-anchor={"app/page.tsx › Page › Button[1]"}');
    expect(code).toContain("<Badge />");
    expect(code).toContain("<Invoice />");

    // Inside the design system, its own imports are the design system's: anchored, never swapped, never the app's.
    const card = path.join(real, "packages/design-system/components/ui/card.tsx");
    const inside = runLoader('import { Button } from "./button";\nexport const Card = () => <Button />;\n', card, {
      root: real,
      adaptList: path.join(real, "packages/loupe/adapt-list.json"),
    });
    expect(inside.code).toContain('import { Button } from "./button";');
    expect(inside.code).toContain('data-ds-anchor={"packages/design-system/components/ui/card.tsx › Card › Button[1]"}');
  });

  // Last: it adds a package to the repo the tests above read.
  it("depends on each package.json it looked for, and reads a new one on its next run", () => {
    const real = realpathSync(root);
    const options = { root: real, adaptList: path.join(real, "packages/loupe/adapt-list.json") };
    writeFileSync(path.join(real, "components/tile.tsx"), "export function Tile() {\n  return <div />;\n}\n");
    const source = 'import { Tile } from "../components/tile";\nexport const P = () => <Tile />;\n';
    const file = path.join(real, "app/other.tsx");
    const before = runLoader(source, file, options);
    expect(before.code).toContain("<Tile data-ds-anchor=");
    expect(before.dependencies).toContain(path.join(real, "components/package.json"));

    writeFileSync(path.join(real, "components/package.json"), "{}");
    expect(runLoader(source, file, options).code).toContain("<Tile />");
  });
});

describe("loupe generate refuses an app at the root it can't tell from its design system", () => {
  it("refuses a design system with no package.json of its own, which the app would read too", () => {
    const root = makeRepo(
      { "ui/tsconfig.json": { compilerOptions: { jsx: "react-jsx" } }, "ui/components/ui/card.tsx": "export function Card() { return null; }\n" },
      rootAppRepo,
    );
    expect(() =>
      runGenerate({ out: "packages/loupe", designSystem: "ui", app: ".", specifier: "@repo/loupe", check: false, verbose: false }, root),
    ).toThrow("--design-system must be a package of its own, with a package.json, when the app is the repo root: ui has none");
  });

  it("takes no empty flag for the folder it runs in", () => {
    const root = makeRepo({}, rootAppRepo);
    for (const flags of [{ designSystem: "packages/design-system", app: "" }, { designSystem: "", app: "." }]) {
      expect(() => runGenerate({ out: "packages/loupe", ...flags, specifier: "@repo/loupe", check: false, verbose: false }, root)).toThrow(
        "needs a directory: pass . for this one",
      );
    }
  });

  it("refuses a design system at the root in a file it can't read, as from a flag", () => {
    const root = makeRepo(
      { "packages/loupe/adapt-list.json": { formatVersion: 9, designSystem: ["."], app: ["apps/web"], modules: {} } },
      shadcnTemplateRepo,
    );
    expect(() => runGenerate({ out: "packages/loupe", check: false, verbose: false }, root)).toThrow(
      "--design-system must be a directory inside the repo, below its root",
    );
  });
});
