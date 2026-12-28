import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, truncateSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  APPS_OUTSIDE,
  biome,
  BOM,
  bump,
  cli,
  commit,
  committedRepo,
  editLedger,
  git,
  installable,
  installedRepo,
  LEDGER,
  type LedgerJson,
  link,
  linkAppOut,
  LINKED_OUT,
  makeRepo,
  nextConfig,
  NOT_INITS,
  recordApp,
  recordTouchPointFile,
  rootAppRepo,
  rootDesignSystem,
  shadcnTemplateRepo,
  siblingAppRepo,
  snapshot,
  withBom,
  jsonSavedWithBom,
  sourcesSavedWithBom,
  uncommitted,
} from "../compat/repo.fixture.js";
import { stampJson } from "../generate/header.js";
import { loupe } from "../json.fixture.js";
import { runLoader } from "../loader-runtime.js";
import { stableJson } from "../meta/write.js";
import type { InitResultData } from "../result.js";
import { version } from "../version.js";
import { EXIT_MANUAL } from "./command.js";
import { sha256 } from "./syntax.js";

const init = (root: string, ...argv: string[]) => cli(root, ["init", ...argv]);

/** `loupe init` as the given installed Loupe version would run it. */
const initAt = (root: string, version: string, ...argv: string[]) => cli(root, ["init", ...argv], { version });

/** `loupe doctor` as the given installed Loupe version would run it. */
const doctorAt = (root: string, version: string) => cli(root, ["doctor"], { version });

const read = (root: string, file: string) => readFileSync(path.join(root, file), "utf8");
const ledger = (root: string) => JSON.parse(read(root, LEDGER)) as LedgerJson;

describe("loupe init on a clean repo", () => {
  it("makes the four edits, records each in a sorted ledger and leaves the lockfile alone", async () => {
    const root = committedRepo();
    const { code, text } = await init(root);
    expect(text).toContain("Result: works here.");
    expect(text).toContain(`Recorded in ${LEDGER}.`);
    expect(code).toBe(0);

    const web = JSON.parse(read(root, "apps/web/package.json"));
    expect(text).toContain("added @repo/loupe to dependencies and @danarocha/loupe to devDependencies");
    expect(web.dependencies).toMatchObject({ "@repo/loupe": "workspace:*", next: "16.3.6" });
    expect(web.devDependencies).toEqual({
      "@danarocha/loupe": expect.stringMatching(/^\d+\.\d+\.\d+/),
      typescript: "^5.9.3",
    });
    expect(read(root, "apps/web/next.config.ts")).toContain("export default withLoupe(nextConfig);");
    expect(read(root, "apps/web/app/layout.tsx")).toContain(
      '        {children}\n        {process.env.NODE_ENV === "development" && <LoupeMount />}\n      </body>',
    );
    expect(read(root, "biome.jsonc")).toContain('// Generated.\n      "!dist",\n      // Loupe');
    expect(read(root, "pnpm-lock.yaml")).toBe("lockfileVersion: '9.0'\n");
    expect(read(root, "packages/loupe/adapt-list.json")).toContain('"formatVersion": 2');
    // The Setup's components folder, recorded for the next generate.
    expect(JSON.parse(read(root, "packages/loupe/adapt-list.json")).components).toEqual({
      "packages/design-system": "packages/design-system/components",
    });

    const l = ledger(root);
    expect(l.touchPoints.map((t) => [t.id, t.mode])).toEqual([
      ["biome-config", "auto"],
      ["next-config", "auto"],
      ["package-json", "auto"],
      ["root-layout", "auto"],
    ]);
    for (const t of l.touchPoints) expect(t.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(l.files.map((f) => f.path)).toEqual(["mount-off.tsx", "mount.tsx", "next.d.ts", "next.js", "package.json"]);
    expect(l.productLayer).toEqual({ app: "apps/web", name: "@repo/loupe", path: "packages/loupe" });
    expect(read(root, LEDGER)).toBe(`${JSON.stringify(JSON.parse(read(root, LEDGER)), null, 2)}\n`);
    expect(Object.keys(JSON.parse(read(root, LEDGER)))).toEqual(["files", "formatVersion", "loupe", "productLayer", "touchPoints"]);
    expect(text).toContain("Next: run pnpm install");

    // A rerun writes nothing at all, the ledger included.
    commit(root);
    const before = snapshot(root);
    const ledgerBytes = read(root, LEDGER);
    const again = await init(root);
    expect(again.code).toBe(0);
    expect(again.text).toContain("Nothing to do");
    expect(snapshot(root)).toEqual(before);
    expect(read(root, LEDGER)).toBe(ledgerBytes);
    expect(git(root, "status", "--porcelain")).toBe("");
  });

  it("reapplies a touch point that went missing and leaves a changed one alone", async () => {
    const root = committedRepo();
    await init(root);
    writeFileSync(path.join(root, "biome.jsonc"), biome);
    const layoutFile = path.join(root, "apps/web/app/layout.tsx");
    const edited = read(root, "apps/web/app/layout.tsx").replace("<LoupeMount />", "<LoupeMount debug />");
    writeFileSync(layoutFile, edited);
    commit(root);

    const { code, text } = await init(root);
    expect(code).toBe(1);
    expect(text).toMatch(/biome-config +biome\.jsonc: reapplied/);
    expect(text).toMatch(/root-layout +apps\/web\/app\/layout\.tsx: changed since loupe init recorded it; left as is/);
    expect(read(root, "apps/web/app/layout.tsx")).toBe(edited);
  });
});

describe("loupe init on a repo whose JSON files are saved with a byte order mark", () => {
  it("writes what it writes without one, the ledger's hashes included, and keeps each mark once", async () => {
    const plain = committedRepo();
    expect((await init(plain)).code).toBe(0);

    const root = committedRepo(jsonSavedWithBom(installable));
    const { code, text } = await init(root);
    expect(text).toContain("Result: works here.");
    expect(code).toBe(0);

    // Every file as in the plain repo, the Product layer and its ledger too, with the mark still before each file that had one.
    const marked = jsonSavedWithBom(installable);
    const expected = Object.fromEntries(
      Object.entries(snapshot(plain)).map(([file, content]) => [file, typeof marked[file] === "string" && marked[file] !== installable[file] ? withBom(content) : content]),
    );
    expect(snapshot(root)).toEqual(expected);
    expect(read(root, "apps/web/package.json").startsWith(`${BOM}{\n  "name": "web"`)).toBe(true);
    expect(read(root, "biome.jsonc").startsWith(`${BOM}{\n  "files"`)).toBe(true);
    expect(read(root, LEDGER)).toBe(read(plain, LEDGER));

    // A rerun finds its own edits and writes nothing.
    commit(root);
    const before = snapshot(root);
    const again = await init(root);
    expect(again.code).toBe(0);
    expect(again.text).toContain("Nothing to do");
    expect(snapshot(root)).toEqual(before);

    // doctor says of it what it says of the plain repo.
    link(root);
    link(plain);
    const doctor = await cli(root, ["doctor"]);
    expect(doctor.text).toContain("Result: healthy.");
    expect(doctor.code).toBe(0);
    expect(doctor.text).toBe((await cli(plain, ["doctor"])).text);
  });
});

describe("loupe init on a repo whose workspace file, Next config and root layout are saved with a byte order mark", () => {
  it("writes what it writes without one, keeps each mark at the start of its file and leaves the workspace file as it was", async () => {
    const plain = committedRepo();
    expect((await init(plain)).code).toBe(0);

    const marked = sourcesSavedWithBom(installable);
    const root = committedRepo(marked);
    const { code, text } = await init(root);
    expect(text).toContain("Result: works here.");
    expect(code).toBe(0);

    const expected = Object.fromEntries(
      Object.entries(snapshot(plain)).map(([file, content]) => [file, marked[file] !== installable[file] ? withBom(content) : content]),
    );
    // The layout's meta records a hash of the layout's bytes, which the mark changes, and so a hash of itself that differs too.
    const unhashed = (files: Record<string, string>) =>
      Object.fromEntries(
        Object.entries(files).map(([file, content]) => [file, file.endsWith("layout.tsx.json") ? content.replace(/sha256:[0-9a-f]+/g, "sha256:…") : content]),
      );
    expect(unhashed(snapshot(root))).toEqual(unhashed(expected));
    for (const file of ["apps/web/next.config.ts", "apps/web/app/layout.tsx"]) {
      expect(read(root, file).startsWith(`${BOM}import `), file).toBe(true);
      expect(read(root, file).lastIndexOf(BOM), file).toBe(0);
    }
    expect(read(root, "pnpm-workspace.yaml")).toBe(marked["pnpm-workspace.yaml"]);
    expect(read(root, LEDGER)).toBe(read(plain, LEDGER));

    commit(root);
    const before = snapshot(root);
    const again = await init(root);
    expect(again.code).toBe(0);
    expect(again.text).toContain("Nothing to do");
    expect(snapshot(root)).toEqual(before);

    link(root);
    link(plain);
    const doctor = await cli(root, ["doctor"]);
    expect(doctor.text).toContain("Result: healthy.");
    expect(doctor.text).toBe((await cli(plain, ["doctor"])).text);
  });
});

describe("loupe init on shadcn's monorepo template", () => {
  it("generates for the components in packages/ui/src/components, and the loader swaps the app's import for its Adapter", async () => {
    const root = committedRepo({}, shadcnTemplateRepo);
    const { code, text, questions } = await cli(root, ["init"], { answers: ["yes"] });
    expect(code).toBe(0);
    expect(questions).toHaveLength(1);
    expect(text).toMatch(/! Design system @workspace\/ui \(shadcn on Base UI, components in src\/components\) +not tested yet/);
    expect(ledger(root).untestedAccepted).toEqual([
      expect.objectContaining({ item: "designSystem", seen: "@workspace/ui components src/components" }),
    ]);
    expect(ledger(root).touchPoints.map((t) => [t.id, t.mode])).toEqual([
      ["next-config", "auto"],
      ["package-json", "auto"],
      ["root-layout", "auto"],
    ]);
    expect(read(root, "apps/web/next.config.ts")).toContain("export default withLoupe(nextConfig)");
    expect(read(root, "apps/web/app/layout.tsx")).toContain('<ThemeProvider>{children}</ThemeProvider>\n        {process.env.NODE_ENV === "development" && <LoupeMount />}');

    const list = JSON.parse(read(root, "packages/loupe/adapt-list.json"));
    expect(list).toMatchObject({
      components: { "packages/ui": "packages/ui/src/components" },
      designSystem: ["packages/ui"],
      formatVersion: 2,
      modules: { "packages/ui/src/components/button.tsx": { adapted: ["Button"], adapter: "@repo/loupe/adapters/ds/button" } },
    });
    // The package has `exports`, so the Adapter reaches its original by path, as for any design system with them.
    expect(read(root, "packages/loupe/adapters/ds/button.tsx")).toContain('from "../../../ui/src/components/button"');

    commit(root);
    const check = await cli(root, ["generate", "--check"]);
    expect(check.code).toBe(0);
    expect(check.text).toContain("Up to date");

    // As the loader sees them: Next passes it real paths.
    const real = realpathSync(root);
    const page = path.join(real, "apps/web/app/page.tsx");
    const { code: loaded } = runLoader(read(root, "apps/web/app/page.tsx"), page, {
      root: real,
      adaptList: path.join(real, "packages/loupe/adapt-list.json"),
    });
    expect(loaded).toContain('from "@repo/loupe/adapters/ds/button"');
    expect(loaded).not.toContain('from "@workspace/ui/components/button"');
  });
});

describe("the dirty-tree rule", () => {
  it("refuses an uncommitted touch point and writes nothing; --allow-dirty proceeds", async () => {
    const root = committedRepo();
    writeFileSync(path.join(root, "apps/web/next.config.ts"), `${nextConfig}// wip\n`);
    const before = snapshot(root);
    const refused = await init(root);
    expect(refused.code).toBe(1);
    expect(refused.text).toContain("apps/web/next.config.ts");
    expect(refused.text).toContain("Nothing was written.");
    expect(snapshot(root)).toEqual(before);

    const allowed = await init(root, "--allow-dirty");
    expect(allowed.code).toBe(0);
    expect(read(root, "apps/web/next.config.ts")).toContain("withLoupe(nextConfig)");
    expect(read(root, "apps/web/next.config.ts")).toContain("// wip");
  });

  it("lists a file --allow-dirty lets through once, though a first install asks the guard twice", async () => {
    const root = committedRepo();
    writeFileSync(path.join(root, "pnpm-lock.yaml"), "lockfileVersion: '9.0'\n# wip\n");
    const { code, text } = await init(root, "--allow-dirty");
    expect(code).toBe(0);
    expect(text.match(/Proceeding with uncommitted changes/g)).toHaveLength(1);
    expect(text.match(/^ {2}pnpm-lock\.yaml$/gm)).toHaveLength(1);
  });

  it("only warns about other files, and refuses outside git even with --allow-dirty", async () => {
    const root = committedRepo();
    writeFileSync(path.join(root, "notes.md"), "x\n");
    const { code, text } = await init(root);
    expect(code).toBe(0);
    // Once, though a first install asks the guard twice.
    expect(text.match(/1 other file\(s\) have uncommitted changes/g)).toHaveLength(1);

    const bare = makeRepo({}, installable);
    const before = snapshot(bare);
    const outside = await init(bare, "--allow-dirty");
    expect(outside.code).toBe(1);
    expect(outside.text).toContain("isn't inside a git repository");
    expect(snapshot(bare)).toEqual(before);
  });
});

describe("a touch point with an unexpected shape", () => {
  it("doesn't adopt a package.json with the Product layer in both fields, and says to take it out of one", async () => {
    const root = committedRepo();
    const file = path.join(root, "apps/web/package.json");
    const json = JSON.parse(readFileSync(file, "utf8"));
    writeFileSync(file, `${JSON.stringify({ ...json, devDependencies: { ...json.devDependencies, "@danarocha/loupe": "9.9.9", "@repo/loupe": "workspace:*" } }, null, 2)}\n`);
    commit(root);
    const first = await init(root);
    expect(first.code).toBe(EXIT_MANUAL);
    expect(first.text).toContain('and to "devDependencies", taking @repo/loupe out of it if it is there:');

    // Added where the step says, and not taken out of where it was.
    const both = {
      ...json,
      dependencies: { ...json.dependencies, "@repo/loupe": "workspace:*" },
      devDependencies: { ...json.devDependencies, "@danarocha/loupe": version, "@repo/loupe": "workspace:*" },
    };
    writeFileSync(file, `${JSON.stringify(both, null, 2)}\n`);
    const adopted = await init(root, "--adopt");
    expect(adopted.code).toBe(EXIT_MANUAL);
    expect(adopted.text).not.toMatch(/package-json .*adopted/);
    expect(ledger(root).touchPoints.find((t) => t.id === "package-json")?.sha256).toBeNull();
  });

  it("doesn't adopt a package.json edited by hand the way an older Loupe did, and moves it on the next init", async () => {
    // A version init didn't write stops the edit, so it is the person's to make.
    const root = committedRepo();
    const file = path.join(root, "apps/web/package.json");
    const devDependencies = (more: object) => {
      const json = JSON.parse(readFileSync(file, "utf8"));
      writeFileSync(file, `${JSON.stringify({ ...json, devDependencies: { ...json.devDependencies, ...more } }, null, 2)}\n`);
    };
    devDependencies({ "@danarocha/loupe": "9.9.9" });
    commit(root);
    expect((await init(root)).code).toBe(EXIT_MANUAL);
    devDependencies({ "@danarocha/loupe": version, "@repo/loupe": "workspace:*" });

    const adopted = await init(root, "--adopt");
    expect(adopted.code).toBe(EXIT_MANUAL);
    expect(adopted.text).toContain("still has an older Loupe's edit, which isn't this one's");

    commit(root);
    const next = await init(root);
    expect(next.code).toBe(0);
    expect(next.text).toContain("moved @repo/loupe from devDependencies to dependencies");
  });

  it("is recorded manual with the snippet printed, then adopted with --adopt", async () => {
    const fnConfig = 'import type { NextConfig } from "next";\n\nexport default (phase: string): NextConfig => ({});\n';
    const root = committedRepo({ "apps/web/next.config.ts": fnConfig });
    const first = await init(root);
    expect(first.code).toBe(EXIT_MANUAL);
    expect(first.text).toContain("manual step needed: apps/web/next.config.ts exports a function");
    expect(first.text).toContain('import { withLoupe } from "@repo/loupe/next";');
    expect(read(root, "apps/web/next.config.ts")).toBe(fnConfig);
    expect(ledger(root).touchPoints.find((t) => t.id === "next-config")).toEqual({
      id: "next-config",
      file: "apps/web/next.config.ts",
      mode: "manual",
      sha256: null,
    });

    // The snippet, applied by hand, with init's own writes still uncommitted.
    writeFileSync(
      path.join(root, "apps/web/next.config.ts"),
      'import { withLoupe } from "@repo/loupe/next";\nimport type { NextConfig } from "next";\n\nexport default withLoupe((phase: string): NextConfig => ({}));\n',
    );
    const dirty = await init(root);
    expect(dirty.code).toBe(1);
    expect(dirty.text).toContain("record it with loupe init --adopt");

    const before = snapshot(root);
    const adopted = await init(root, "--adopt");
    expect(adopted.code).toBe(0);
    const after = snapshot(root);
    // Only the ledger moves: generate doesn't read next.config.ts.
    for (const file of Object.keys({ ...before, ...after })) {
      if (file !== LEDGER) expect(after[file]).toBe(before[file]);
    }
    expect(adopted.text).toMatch(/next-config +apps\/web\/next\.config\.ts: adopted \(manual\)/);
    const entry = ledger(root).touchPoints.find((t) => t.id === "next-config");
    expect(entry?.mode).toBe("manual");
    expect(entry?.sha256).toMatch(/^[0-9a-f]{64}$/);

    commit(root);
    const settled = snapshot(root);
    const rerun = await init(root);
    expect(rerun.code).toBe(0);
    expect(rerun.text).toContain("Nothing to do");
    expect(snapshot(root)).toEqual(settled);
  });
});

describe("the ledger", () => {
  it("refuses a ledger from a newer format", async () => {
    const root = committedRepo({ [LEDGER]: { formatVersion: 2 } });
    const before = snapshot(root);
    const newer = await init(root);
    expect(newer.code).toBe(1);
    expect(newer.text).toContain("formatVersion 2");
    expect(snapshot(root)).toEqual(before);
  });

  it("keeps a yes the check records during the same run", async () => {
    const root = committedRepo({ "apps/web/.babelrc": "{}\n" });
    const { code, text } = await cli(root, ["init"], { answers: ["yes"] });
    expect(text).toContain("Recorded your yes");
    expect(code).toBe(0);
    const l = JSON.parse(read(root, LEDGER));
    expect(l.untestedAccepted).toEqual([expect.objectContaining({ app: "apps/web", item: "bundler", seen: ".babelrc" })]);
    expect(l.touchPoints).toHaveLength(4);
  });

  it("keeps the compatibility check's field", async () => {
    const accepted = [{ app: "apps/web", item: "bundler", seen: ".babelrc", acceptedAt: "2026-11-11T00:00:00.000Z" }];
    const root = committedRepo({ [LEDGER]: { formatVersion: 1, untestedAccepted: accepted } });
    await init(root);
    expect(JSON.parse(read(root, LEDGER)).untestedAccepted).toEqual(accepted);
  });
});

describe("a rerun on a ledger whose app leaves the repo", () => {
  it.each(APPS_OUTSIDE)("refuses an app recorded as %s before reading it, and writes nothing", async (app) => {
    const { root } = await installedRepo();
    recordApp(root, app);
    const before = snapshot(root);
    const { code, text, questions } = await init(root);
    expect(code).toBe(1);
    expect(text).toBe(`${NOT_INITS}\nNothing was written.`);
    expect(questions).toEqual([]);
    expect(snapshot(root)).toEqual(before);
  });

  it("refuses an upgrade of an app that is a link out of the repo", async () => {
    const { root } = await installedRepo({ at: "0.0.4" });
    const outside = linkAppOut(root);
    const before = snapshot(outside);
    const { code, text } = await initAt(root, "0.0.5");
    expect(code).toBe(1);
    expect(text).toBe(`${LINKED_OUT}\nNothing was written.`);
    expect(snapshot(outside)).toEqual(before);
  });
});

describe("a file saved while the check waits for its yes", () => {
  const untested = { "apps/web/.babelrc": "{}\n" };
  const saves = [
    ["apps/web/next.config.ts", []],
    ["apps/web/app/layout.tsx", []],
    ["apps/web/next.config.ts", ["--app", "apps/web"]],
  ] as const;

  it.each(saves)("stops init on %s, with the yes unrecorded (%j)", async (file, argv) => {
    const root = committedRepo(untested);
    const saved = `${read(root, file)}// unsaved work\n`;
    const onAsk = () => writeFileSync(path.join(root, file), saved);
    const { code, text, questions } = await cli(root, ["init", ...argv], { answers: ["yes"], onAsk });
    expect(questions).toHaveLength(1);
    expect(code).toBe(1);
    expect(text).toContain(`  ${file}`);
    expect(text.endsWith("Nothing was written.")).toBe(true);
    expect(git(root, "status", "--porcelain").trim()).toBe(`M ${file}`);
    expect(read(root, file)).toBe(saved);
  });

  // Reading a directory as a layout throws, so the dirty-tree rule has to name it first.
  it.each([["before the run", false], ["while the check waits", true]])("names a layout replaced by a directory, %s", async (_when, during) => {
    const file = "apps/web/app/layout.tsx";
    const root = committedRepo(untested);
    const replace = () => {
      rmSync(path.join(root, file));
      mkdirSync(path.join(root, file));
      writeFileSync(path.join(root, file, "page.tsx"), "");
    };
    if (!during) replace();
    const { code, text } = await cli(root, ["init"], { answers: ["yes"], onAsk: during ? replace : undefined });
    expect(code).toBe(1);
    expect(text).toContain(`  ${file}`);
    expect(text.endsWith("Nothing was written.")).toBe(true);
  });
});

// A branch switch during the question replaces the ledger the check was started with. Which layout init writes comes
// from the Setup and the file's own content, not the ledger, so a recorded layout that leads out is only said.
describe("a ledger replaced while the check waits for its yes", () => {
  it("is not read to choose a layout, so nothing is written through a link it records", async () => {
    const root = committedRepo({ "apps/web/.babelrc": "{}\n" });
    const target = path.join(mkdtempSync(path.join(tmpdir(), "loupe-outside-")), "layout.tsx");
    writeFileSync(target, read(root, "apps/web/app/layout.tsx"));
    const switchBranch = () => {
      mkdirSync(path.join(root, "apps/web/src/app"), { recursive: true });
      symlinkSync(target, path.join(root, "apps/web/src/app/layout.tsx"));
      mkdirSync(path.dirname(path.join(root, LEDGER)), { recursive: true });
      const recorded = { formatVersion: 1, touchPoints: [{ id: "root-layout", file: "apps/web/src/app/layout.tsx", mode: "manual", sha256: null }] };
      writeFileSync(path.join(root, LEDGER), `${JSON.stringify(recorded, null, 2)}\n`);
      commit(root, "another branch");
    };
    const before = readFileSync(target, "utf8");
    const { text, questions } = await cli(root, ["init"], { answers: ["yes"], onAsk: switchBranch });
    expect(questions).toHaveLength(1);
    expect(readFileSync(target, "utf8")).toBe(before);
    expect(text).toContain("Next.js doesn't read apps/web/src/app/layout.tsx while apps/web/app exists");
    expect(read(root, "apps/web/app/layout.tsx")).not.toContain("LoupeMount");
  });
});

describe("a ledger init can't use, switched in while the check waits for its yes", () => {
  it("stops the check after the yes, says so once, and records nothing", async () => {
    const root = committedRepo({ "apps/web/.babelrc": "{}\n" });
    const switchBranch = () => {
      mkdirSync(path.join(root, "packages/loupe"), { recursive: true });
      writeFileSync(path.join(root, LEDGER), "not json\n");
      commit(root, "another branch");
    };
    const { code, text, questions } = await cli(root, ["init"], { answers: ["yes"], onAsk: switchBranch });
    expect(questions).toHaveLength(1);
    expect(code).toBe(1);
    expect(text.split(`${LEDGER} isn't valid JSON`)).toHaveLength(2);
    expect(text).not.toContain("Recorded your yes");
    expect(text.endsWith("Nothing was written.")).toBe(true);
    expect(read(root, LEDGER)).toBe("not json\n");
    expect(git(root, "status", "--porcelain")).toBe("");
  });
});

describe("a first install of an app that leaves the repo", () => {
  /** A literal workspace entry: a glob such as `apps/*` skips links. */
  const listing = (entry: string) => ({ "pnpm-workspace.yaml": `packages:\n  - ${entry}\n  - packages/*\n` });

  it.each([[], ["--app", "apps/web"], ["--adopt"]])("refuses a link out before the check asks, with %j", async (...argv) => {
    // Untested, so the check has a question it mustn't reach.
    const root = committedRepo({ ...listing("apps/web"), "apps/web/.babelrc": "{}\n" });
    const outside = linkAppOut(root);
    const before = snapshot(outside);
    const { code, text, questions } = await init(root, ...argv);
    expect(code).toBe(1);
    expect(text).toContain("apps/web leads out of the repo through a link. Loupe only edits files inside it.");
    expect(text.endsWith("Nothing was written.")).toBe(true);
    expect(questions).toEqual([]);
    expect(snapshot(outside)).toEqual(before);
    expect(git(root, "status", "--porcelain")).toBe("");
  });

  it("refuses an app the workspace lists by a path out of the repo", async () => {
    const { root, outside, app } = siblingAppRepo();
    const before = snapshot(outside);
    const { code, text, questions } = await init(root, "--app", app);
    expect(code).toBe(1);
    expect(text).toContain(`${app} leads out of the repo. Loupe only edits files inside it.`);
    expect(questions).toEqual([]);
    expect(snapshot(outside)).toEqual(before);
    expect(git(root, "status", "--porcelain")).toBe("");
  });
});

describe("a layout that is a link out of the repo", () => {
  const unmounted = (text: string) => text.replace(/import \{ LoupeMount \}.*\n|^.*<LoupeMount \/>.*\n/gm, "");

  /** Moves `file` out of the repo and leaves a link to it, without the mount unless `keep`. */
  const linkOut = (root: string, file: string, { keep = false } = {}): string => {
    const outside = path.join(mkdtempSync(path.join(tmpdir(), "loupe-outside-")), "layout.tsx");
    writeFileSync(outside, keep ? read(root, file) : unmounted(read(root, file)));
    rmSync(path.join(root, file));
    symlinkSync(outside, path.join(root, file));
    commit(root, "link the layout out");
    return outside;
  };
  const refusal = (file: string) =>
    `${file} leads out of the repo through a link. Loupe only edits files inside it. Put the file in the repo, then rerun.`;

  const refuses = async (root: string, file: string) => {
    const outside = linkOut(root, file);
    const before = readFileSync(outside, "utf8");
    const { code, text, questions } = await init(root);
    expect(code).toBe(1);
    expect(text).toContain(refusal(file));
    expect(text.endsWith("Nothing was written.")).toBe(true);
    expect(questions).toEqual([]);
    expect(readFileSync(outside, "utf8")).toBe(before);
    expect(git(root, "status", "--porcelain")).toBe("");
  };

  // One init only reads is left alone, as before: nothing is written outside the repo.
  it.each([[], ["--adopt"]])("lets a rerun through that has no edit to make there, with %j", async (...argv) => {
    const { root } = await installedRepo();
    const outside = linkOut(root, "apps/web/app/layout.tsx", { keep: true });
    const before = readFileSync(outside, "utf8");
    const { code, text } = await init(root, ...argv);
    expect(text).not.toContain("leads out of the repo");
    expect(code).toBe(0);
    expect(readFileSync(outside, "utf8")).toBe(before);
  });

  // Neither writes the layout: `--adopt` never does, and one init can't find where to edit gets a manual step.
  it("lets --adopt through where the mount is gone", async () => {
    const { root } = await installedRepo();
    const outside = linkOut(root, "apps/web/app/layout.tsx");
    const before = readFileSync(outside, "utf8");
    const { code, text } = await init(root, "--adopt");
    expect(text).not.toContain("leads out of the repo");
    expect(code).toBe(0);
    expect(readFileSync(outside, "utf8")).toBe(before);
  });

  it("leaves a layout it can't edit to the manual step", async () => {
    const root = committedRepo();
    const outside = linkOut(root, "apps/web/app/layout.tsx");
    const before = "export default function RootLayout() {\n  return null;\n}\n";
    writeFileSync(outside, before);
    const { code, text } = await init(root);
    expect(text).toContain("manual step needed");
    expect(code).toBe(EXIT_MANUAL);
    expect(readFileSync(outside, "utf8")).toBe(before);
  });

  // What init reads of a layout a link leads out is bounded, and a target that isn't a file is refused unread.
  it.each([
    ["a folder", (target: string) => mkdirSync(target)],
    ["a file too big to be a layout", (target: string) => (writeFileSync(target, ""), truncateSync(target, 2 * 1024 * 1024))],
  ])("refuses a link to %s", async (_what, make) => {
    const file = "apps/web/app/layout.tsx";
    const root = committedRepo();
    const target = path.join(mkdtempSync(path.join(tmpdir(), "loupe-outside-")), "layout.tsx");
    make(target);
    rmSync(path.join(root, file));
    symlinkSync(target, path.join(root, file));
    commit(root, "link the layout out");
    const { code, text, questions } = await init(root);
    expect(code).toBe(1);
    expect(text).toContain(refusal(file));
    expect(text.endsWith("Nothing was written.")).toBe(true);
    expect(questions).toEqual([]);
    expect(git(root, "status", "--porcelain")).toBe("");
  });

  // Untested, so the check has a question it mustn't reach.
  it("stops a first install", async () => {
    await refuses(committedRepo({ "apps/web/.babelrc": "{}\n" }), "apps/web/app/layout.tsx");
  });

  it("stops a rerun", async () => {
    const { root } = await installedRepo();
    await refuses(root, "apps/web/app/layout.tsx");
  });

  /** The app's layout under src/app alone: no app/ folder beside it. */
  const srcOnly = async () => {
    const { root } = await installedRepo();
    mkdirSync(path.join(root, "apps/web/src/app"), { recursive: true });
    git(root, "mv", "apps/web/app/layout.tsx", "apps/web/src/app/layout.tsx");
    rmSync(path.join(root, "apps/web/app"), { recursive: true });
    editLedger(root, (l) => {
      for (const entry of l.touchPoints) if (entry.id === "root-layout") entry.file = "apps/web/src/app/layout.tsx";
    });
    commit(root, "src layout");
    return root;
  };

  it("stops a rerun on one under src/app alone", async () => {
    await refuses(await srcOnly(), "apps/web/src/app/layout.tsx");
  });

  // Next.js reads app/ there, so init only says where the mount belongs: nothing is written through the link.
  it("only reports one an older init recorded under src/app beside an app/ folder", async () => {
    const { root } = await installedRepo();
    mkdirSync(path.join(root, "apps/web/src/app"), { recursive: true });
    git(root, "mv", "apps/web/app/layout.tsx", "apps/web/src/app/layout.tsx");
    editLedger(root, (l) => {
      for (const entry of l.touchPoints) if (entry.id === "root-layout") entry.file = "apps/web/src/app/layout.tsx";
    });
    commit(root, "legacy layout");
    const outside = linkOut(root, "apps/web/src/app/layout.tsx");
    const before = readFileSync(outside, "utf8");
    const { code, text } = await init(root);
    expect(text).toContain("manual step needed: Next.js doesn't read apps/web/src/app/layout.tsx while apps/web/app exists");
    expect(text).not.toContain("leads out of the repo");
    expect(code).toBe(EXIT_MANUAL);
    expect(readFileSync(outside, "utf8")).toBe(before);
  });
});

describe("a ledger whose touch point names no file", () => {
  it.each([null, 7])("is refused by a rerun, recorded as %j", async (file) => {
    const { root } = await installedRepo();
    recordTouchPointFile(root, file);
    const before = snapshot(root);
    const { code, text } = await init(root);
    expect(code).toBe(1);
    expect(text).toBe(`${NOT_INITS}\nNothing was written.`);
    expect(snapshot(root)).toEqual(before);
  });
});

describe("upgrading by rerunning loupe init", () => {
  const PKG = "apps/web/package.json";
  const LAYOUT = "apps/web/app/layout.tsx";
  const packageJsonHash = (root: string) => ledger(root).touchPoints.find((t) => t.id === "package-json")?.sha256;
  const pinned = (root: string) => JSON.parse(read(root, "packages/loupe/package.json")).devDependencies?.["@danarocha/loupe"];
  const NEW_HASH = sha256(JSON.stringify({ dependencies: { "@repo/loupe": "workspace:*" }, devDependencies: ["@danarocha/loupe"] }));

  /** The files the closing lines of an upgrade name to commit. */
  const toCommit = (text: string) => {
    const lines = text.split("\n");
    const from = lines.indexOf("Then commit what isn't committed yet:");
    const after = lines.slice(from + 1);
    const to = after.findIndex((line) => !line.startsWith("  "));
    return from === -1 ? [] : after.slice(0, to === -1 ? undefined : to).map((line) => line.trim());
  };
  /** An install as Loupe 0.0.4 left it, committed: its package-json hash carries the version. */
  const installedAt004 = async () => (await installedRepo({ at: "0.0.4", older: "0.0.4" })).root;

  it.each(["0.1.0", "0.0.4"] as const)("moves an install as Loupe %s left it to the newer version and its shape", async (older) => {
    const fresh = await installedRepo({ at: "0.1.1" });
    const { root } = await installedRepo({ at: older, older });
    expect(pinned(root)).toBeUndefined();
    bump(root, "0.1.1");
    commit(root);

    const { code, text } = await initAt(root, "0.1.1");
    expect(text).toMatch(/\+ package-json +apps\/web\/package\.json: moved @repo\/loupe from devDependencies to dependencies/);
    expect(text).toContain("Next: run pnpm install so @repo/loupe resolves Loupe 0.1.1. Loupe never writes the lockfile.");
    // Every file git sees changed, and the lockfile the install will change.
    expect(toCommit(text)).toEqual([...uncommitted(root), "pnpm-lock.yaml"].sort());
    expect(toCommit(text)).toContain(PKG);
    expect(code, text).toBe(0);
    // Byte for byte a fresh install, ledger included.
    expect(snapshot(root)).toEqual(snapshot(fresh.root));
  });

  it("moves an older Loupe's edit with no upgrade too, and asks for the install", async () => {
    const { root } = await installedRepo({ older: "0.1.0" });
    const { code, text } = await init(root);
    expect(code, text).toBe(0);
    expect(text).toContain("moved @repo/loupe from devDependencies to dependencies");
    expect(text).toContain("Next: run pnpm install to link @repo/loupe.");
  });

  it("records again, and leaves alone, a Product layer moved by hand", async () => {
    const { root } = await installedRepo({ older: "0.1.0" });
    const web = JSON.parse(read(root, PKG));
    const { "@repo/loupe": range, ...devDependencies } = web.devDependencies;
    const text = `${JSON.stringify({ ...web, dependencies: { ...web.dependencies, "@repo/loupe": range }, devDependencies }, null, 2)}\n`;
    writeFileSync(path.join(root, PKG), text);
    commit(root);
    const run = await init(root);
    expect(run.text).toMatch(/✓ package-json +apps\/web\/package\.json: recorded again, as this Loupe records it/);
    expect(read(root, PKG)).toBe(text);
    expect(packageJsonHash(root)).toBe(NEW_HASH);
  });

  it("moves an install to the newer version, and settles", async () => {
    const root = await installedAt004();
    bump(root, "0.0.5");
    commit(root);

    const { code, text } = await initAt(root, "0.0.5");
    expect(text).toMatch(/package-json +apps\/web\/package\.json: moved @repo\/loupe from devDependencies to dependencies/);
    expect(text).toContain("Upgraded from Loupe 0.0.4 to 0.0.5.");
    expect(code).toBe(0);
    expect(ledger(root).loupe).toEqual({ package: "@danarocha/loupe", version: "0.0.5" });
    expect(packageJsonHash(root)).toBe(NEW_HASH);
    expect(pinned(root)).toBe("0.0.5");

    commit(root);
    const settled = snapshot(root);
    const again = await initAt(root, "0.0.5");
    expect(again.text).toContain("Nothing to do");
    expect(again.code).toBe(0);
    expect(snapshot(root)).toEqual(settled);
  });

  it("upgrades a 0.0.7 install whose shadcn alias leads nowhere, reading components as 0.0.7 did", async () => {
    // `~/components/ui` with no tsconfig `paths` for it: 0.0.7 read components/ui, and wrote format 1.
    const alias = { "packages/design-system/components.json": { aliases: { ui: "~/components/ui" } } };
    const root = (await installedRepo({ at: "0.0.7", files: alias })).root;
    const listFile = path.join(root, "packages/loupe/adapt-list.json");
    const current = read(root, "packages/loupe/adapt-list.json");
    const { $generated: _, components: __, ...format1 } = JSON.parse(current);
    writeFileSync(listFile, stampJson(stableJson({ ...format1, formatVersion: 1 })));
    bump(root, "0.0.8");
    commit(root);

    const { code, text, questions } = await initAt(root, "0.0.8");
    expect(code).toBe(0);
    expect(questions).toEqual([]);
    expect(text).toMatch(/✓ Design system @repo\/design-system \(shadcn on Base UI\) +supported/);
    expect(text).toContain(
      `    Its components.json's \`ui\` alias, "~/components/ui", leads to no component source, so Loupe reads packages/design-system/components, as Loupe 0.0.7 did.`,
    );
    expect(text).toContain("Upgraded from Loupe 0.0.7 to 0.0.8.");
    // Format 2, naming the folder 0.0.7 read; nothing else generated moves.
    expect(read(root, "packages/loupe/adapt-list.json")).toBe(current);
    expect(JSON.parse(current).components).toEqual({ "packages/design-system": "packages/design-system/components" });
  });

  it("keeps the old version while a hand-edited file blocks it, and a rerun finishes the upgrade", async () => {
    const root = await installedAt004();
    const original = read(root, LAYOUT);
    writeFileSync(path.join(root, LAYOUT), original.replace("<LoupeMount />", "<LoupeMount debug />"));
    bump(root, "0.0.5");
    commit(root);

    const blocked = await initAt(root, "0.0.5");
    expect(blocked.code).toBe(1);
    expect(blocked.text).toMatch(/root-layout +apps\/web\/app\/layout\.tsx: changed since loupe init recorded it; left as is/);
    expect(blocked.text).toContain(`${LEDGER} stays at Loupe 0.0.4 until they are resolved.`);
    expect(ledger(root).loupe).toEqual({ package: "@danarocha/loupe", version: "0.0.4" });
    // The other items were reconciled, each recorded before it was written.
    expect(pinned(root)).toBe("0.0.5");
    expect(packageJsonHash(root)).toBe(NEW_HASH);

    writeFileSync(path.join(root, LAYOUT), original);
    commit(root);
    const rerun = await initAt(root, "0.0.5");
    expect(rerun.text).toContain("Upgraded from Loupe 0.0.4 to 0.0.5.");
    expect(rerun.code).toBe(0);
    expect(ledger(root).loupe).toEqual({ package: "@danarocha/loupe", version: "0.0.5" });
  });

  it("refuses a newer Loupe while the app still pins the old one, as pnpm dlx would run it", async () => {
    const root = await installedAt004();
    const before = snapshot(root);
    const { code, text } = await initAt(root, "0.0.5");
    expect(code).toBe(1);
    expect(text).toContain("apps/web/package.json has @danarocha/loupe 0.0.4, and this is Loupe 0.0.5.");
    expect(text).toContain("To upgrade, set it to 0.0.5, run pnpm install, commit, then rerun loupe init.");
    expect(snapshot(root)).toEqual(before);
  });

  it("keeps the old version while a manual step waits, even after --adopt, until a rerun", async () => {
    const root = await installedAt004();
    const fnConfig = 'import type { NextConfig } from "next";\n\nexport default (phase: string): NextConfig => ({});\n';
    writeFileSync(path.join(root, "apps/web/next.config.ts"), fnConfig);
    bump(root, "0.0.5");
    commit(root);

    const first = await initAt(root, "0.0.5");
    expect(first.code).toBe(EXIT_MANUAL);
    expect(first.text).toContain(`${LEDGER} stays at Loupe 0.0.4 until the manual steps are recorded.`);
    expect(ledger(root).loupe?.version).toBe("0.0.4");

    writeFileSync(
      path.join(root, "apps/web/next.config.ts"),
      'import { withLoupe } from "@repo/loupe/next";\nimport type { NextConfig } from "next";\n\nexport default withLoupe((phase: string): NextConfig => ({}));\n',
    );
    const adopted = await initAt(root, "0.0.5", "--adopt");
    expect(adopted.code).toBe(0);
    expect(adopted.text).toContain("Rerun loupe init to finish upgrading to 0.0.5.");
    expect(ledger(root).loupe?.version).toBe("0.0.4");

    commit(root);
    const rerun = await initAt(root, "0.0.5");
    expect(rerun.text).toContain("Upgraded from Loupe 0.0.4 to 0.0.5.");
    expect(rerun.code).toBe(0);
    expect(ledger(root).loupe?.version).toBe("0.0.5");
  });

  it("refuses a downgrade and writes nothing", async () => {
    const root = await installedAt004();
    const before = snapshot(root);
    const { code, text } = await initAt(root, "0.0.3");
    expect(code).toBe(1);
    expect(text).toContain(`${LEDGER} was written by Loupe 0.0.4; this is 0.0.3.`);
    expect(text).toContain("Install @danarocha/loupe@0.0.4");
    expect(snapshot(root)).toEqual(before);
  });

  it("asks for pnpm install when it rewrites the layer's pin, and says nothing on a rerun with nothing to do", async () => {
    const root = await installedAt004();
    bump(root, "0.0.5");
    commit(root);

    const { code, text } = await initAt(root, "0.0.5");
    expect(code).toBe(0);
    expect(pinned(root)).toBe("0.0.5");
    expect(text).toContain("Next: run pnpm install so @repo/loupe resolves Loupe 0.0.5. Loupe never writes the lockfile.");
    expect(toCommit(text)).toEqual([...uncommitted(root), "pnpm-lock.yaml"].sort());

    commit(root);
    const again = await initAt(root, "0.0.5");
    expect(again.text).toContain("Nothing to do");
    expect(again.text).not.toContain("Next:");
  });

  it("still asks once a rerun finishes an upgrade that a hand-edited file blocked", async () => {
    const root = await installedAt004();
    const original = read(root, LAYOUT);
    writeFileSync(path.join(root, LAYOUT), original.replace("<LoupeMount />", "<LoupeMount debug />"));
    bump(root, "0.0.5");
    commit(root);

    // The blocked run rewrites the layer's package.json but is not an upgrade yet: it asks for the fix, not the install.
    const blocked = await initAt(root, "0.0.5");
    expect(blocked.code).toBe(1);
    expect(pinned(root)).toBe("0.0.5");
    expect(blocked.text).not.toContain("Next: run pnpm install");

    // The rerun rewrites nothing in the layer, yet the layer still resolves the old copy.
    writeFileSync(path.join(root, LAYOUT), original);
    commit(root);
    const rerun = await initAt(root, "0.0.5");
    expect(rerun.code).toBe(0);
    expect(rerun.text).toContain("Upgraded from Loupe 0.0.4 to 0.0.5.");
    expect(rerun.text).toContain("Next: run pnpm install so @repo/loupe resolves Loupe 0.0.5");
    expect(toCommit(rerun.text)).toEqual([...uncommitted(root), "pnpm-lock.yaml"].sort());
  });

  it("names an earlier run's files too when --allow-dirty finishes an upgrade", async () => {
    const root = await installedAt004();
    const original = read(root, LAYOUT);
    writeFileSync(path.join(root, LAYOUT), original.replace("<LoupeMount />", "<LoupeMount debug />"));
    bump(root, "0.0.5");
    commit(root);
    expect((await initAt(root, "0.0.5")).code).toBe(1);

    // Nothing committed in between: the blocked run's writes are still there.
    writeFileSync(path.join(root, LAYOUT), original);
    const rerun = await initAt(root, "0.0.5", "--allow-dirty");
    expect(rerun.code, rerun.text).toBe(0);
    expect(uncommitted(root)).toContain("packages/loupe/package.json");
    expect(toCommit(rerun.text)).toEqual([...uncommitted(root), "pnpm-lock.yaml"].sort());
  });

  it("makes doctor name the upgrade's uncommitted files with the lockfile", async () => {
    const root = await installedAt004();
    bump(root, "0.0.5");
    commit(root);
    expect((await initAt(root, "0.0.5")).code).toBe(0);
    link(root, { app: "0.0.5", layer: "0.0.4" });

    const stale = await doctorAt(root, "0.0.5");
    expect(stale.text).toContain("Run pnpm install, then commit pnpm-lock.yaml, with these files of the install that aren't committed yet:");
    for (const file of uncommitted(root)) expect(stale.text).toContain(`      ${file}`);
    expect(uncommitted(root)).toContain(PKG);
  });

  it("makes doctor fail while the layer resolves an older Loupe than it pins, until pnpm install", async () => {
    const root = await installedAt004();
    bump(root, "0.0.5");
    commit(root);
    expect((await initAt(root, "0.0.5")).code).toBe(0);
    commit(root, "upgrade");

    // The person's first install moved the app's copy; the layer's own stays until the second one.
    link(root, { app: "0.0.5", layer: "0.0.4" });
    // The upgrade is committed: an edit of the person's own is no file of it.
    const layout = read(root, LAYOUT);
    writeFileSync(path.join(root, LAYOUT), `${layout}\n// mine\n`);
    const stale = await doctorAt(root, "0.0.5");
    expect(stale.code).toBe(1);
    expect(stale.text).toContain("✗ packages/loupe pins Loupe 0.0.5 in devDependencies, and resolves 0.0.4");
    expect(stale.text).toContain("Run pnpm install, then commit pnpm-lock.yaml.");
    expect(stale.text).toContain("Result: 1 problem.");

    writeFileSync(path.join(root, LAYOUT), layout);
    link(root, { app: "0.0.5", layer: "0.0.5" });
    const fixed = await doctorAt(root, "0.0.5");
    expect(fixed.text).toContain("✓ packages/loupe resolves Loupe 0.0.5, the version its devDependencies pin");
    expect(fixed.text).toContain("Result: healthy.");
    expect(fixed.code).toBe(0);
  });

  it("asks for the version bump to be committed first", async () => {
    const root = await installedAt004();
    bump(root, "0.0.5");
    const before = snapshot(root);
    const { code, text } = await initAt(root, "0.0.5");
    expect(code).toBe(1);
    expect(text).toContain(PKG);
    expect(text).toContain("records Loupe 0.0.4, and 0.0.5 is installed: commit the version bump, then rerun loupe init.");
    expect(text).toContain("Nothing was written.");
    expect(snapshot(root)).toEqual(before);

    // The lockfile alone counts too: pnpm install changed it after the bump was committed.
    commit(root);
    writeFileSync(path.join(root, "pnpm-lock.yaml"), "lockfileVersion: '9.0'\n# 0.0.5\n");
    const lock = await initAt(root, "0.0.5");
    expect(lock.code).toBe(1);
    expect(lock.text).toContain("commit the version bump, then rerun loupe init.");
  });

  // The layer's package.json pins Loupe, so an upgrade writes it, after everything else.
  it("says on an upgrade what each part of the install takes, with no heading left empty", async () => {
    const { root } = await installedRepo({ at: "0.1.0" });
    bump(root, "0.1.1");
    commit(root);
    const upgraded = await cli(root, ["init"], { version: "0.1.1" });
    expect(upgraded.code, upgraded.text).toBe(0);
    expect(upgraded.text).toContain("Product layer packages/loupe (@repo/loupe)\n  · package.json  written last, once loupe generate has run\n\n");
    expect(upgraded.text).toContain("Touch points\n  Nothing to change.\n\n");
    expect(upgraded.text).toContain("  + package.json  updated\n");
  });
});

// An older init looked for the layout under src/app too, beside an app/ that Next.js reads instead: it ignores src/app
// there, so a mount in that file never shows. A rerun says so and leaves the move to a person.
describe("a mount an older init put under src/app, where Next.js reads app/", () => {
  const LAYOUT = "apps/web/app/layout.tsx";
  const SRC_LAYOUT = "apps/web/src/app/layout.tsx";
  const unmounted = (text: string) => text.replace(/import \{ LoupeMount \}.*\n|^.*<LoupeMount \/>.*\n/gm, "");
  const REPORT = `manual step needed: Next.js doesn't read ${SRC_LAYOUT} while apps/web/app exists`;

  /** An install whose layout an older init edited under src/app: app/ stays, with a page, or with its own layout. */
  const legacy = async (options: { at?: string; appLayout?: boolean } = {}) => {
    const { root } = await installedRepo(options);
    mkdirSync(path.join(root, "apps/web/src/app"), { recursive: true });
    git(root, "mv", LAYOUT, SRC_LAYOUT);
    if (options.appLayout) writeFileSync(path.join(root, LAYOUT), unmounted(read(root, SRC_LAYOUT)));
    editLedger(root, (l) => {
      for (const entry of l.touchPoints) if (entry.id === "root-layout") entry.file = SRC_LAYOUT;
    });
    // generate's meta hashes the app's sources, so it reads them where they are now.
    expect((await cli(root, ["generate"])).code).toBe(0);
    commit(root, "legacy layout");
    return root;
  };

  const changed = (before: Record<string, string>, root: string) => {
    const after = snapshot(root);
    return [...new Set([...Object.keys(before), ...Object.keys(after)])].filter((file) => before[file] !== after[file]);
  };

  it.each([{ appLayout: false }, { appLayout: true }])(
    "is a manual step that writes nothing, with app/ holding a layout: $appLayout",
    async ({ appLayout }) => {
      const root = await legacy({ appLayout });
      const before = snapshot(root);
      const { code, text } = await init(root);
      expect(text).toContain(`! root-layout  ${LAYOUT}: ${REPORT}`);
      expect(text).toContain(`Move the mount there from ${SRC_LAYOUT}, then run loupe init --adopt:`);
      expect(text).toContain('import { LoupeMount } from "@repo/loupe/mount";');
      expect(text).toContain("1 manual step needed. After making it, run loupe init --adopt.");
      expect(text).not.toContain("Nothing to do");
      expect(text).not.toContain("Recorded in");
      expect(code).toBe(EXIT_MANUAL);
      expect(changed(before, root)).toEqual([]);
    },
  );

  it("says in its edit step to take the old mount out, as well as to add the new one", async () => {
    const root = await legacy({ appLayout: true });
    const { out } = await loupe(root, ["init", "--json"]);
    const { next } = JSON.parse(out[0] ?? "") as InitResultData;
    expect(next).toEqual([
      { kind: "edit", file: LAYOUT, snippet: expect.stringContaining(`In ${LAYOUT}, import the mount:`) },
      expect.objectContaining({ kind: "loupe" }),
    ]);
    expect(next[0]).toMatchObject({
      snippet: expect.stringContaining(
        `Then take the old mount out: in ${SRC_LAYOUT}, remove the LoupeMount import and the {process.env.NODE_ENV === "development" && <LoupeMount />} block`,
      ),
    });
  });

  it("says the same again on every rerun, never editing the layout Next.js reads", async () => {
    const root = await legacy({ appLayout: true });
    const first = await init(root);
    const again = await init(root);
    expect(again.text).toBe(first.text);
    expect(again.code).toBe(EXIT_MANUAL);
    expect(read(root, LAYOUT)).not.toContain("LoupeMount");
    expect(ledger(root).touchPoints.find((t) => t.id === "root-layout")?.file).toBe(SRC_LAYOUT);
  });

  it("is the same under --adopt", async () => {
    const root = await legacy();
    const before = snapshot(root);
    const { code, text } = await init(root, "--adopt");
    expect(text).toContain(REPORT);
    expect(code).toBe(EXIT_MANUAL);
    expect(changed(before, root)).toEqual([]);
  });

  // The check's ledger is read again after the yes: the layout init writes is judged on that one, not the first.
  it("writes nothing through a link when the ledger that recorded the ignored layout is replaced during the check", async () => {
    const root = await legacy({ appLayout: true });
    const target = path.join(mkdtempSync(path.join(tmpdir(), "loupe-outside-")), "layout.tsx");
    writeFileSync(target, read(root, LAYOUT));
    writeFileSync(path.join(root, "apps/web/.babelrc"), "{}\n");
    commit(root, "an untested config, so the check asks");
    const switchBranch = () => {
      rmSync(path.join(root, LAYOUT));
      symlinkSync(target, path.join(root, LAYOUT));
      editLedger(root, (l) => {
        l.touchPoints = l.touchPoints.filter((t) => t.id !== "root-layout");
      });
      commit(root, "another branch");
    };
    const before = readFileSync(target, "utf8");
    const { code, text, questions } = await cli(root, ["init"], { answers: ["yes"], onAsk: switchBranch });
    expect(questions).toHaveLength(1);
    expect(readFileSync(target, "utf8")).toBe(before);
    expect(code).toBe(1);
    expect(text).toContain(`${LAYOUT} leads out of the repo through a link.`);
    expect(text.endsWith("Nothing was written.")).toBe(true);
  });

  /** The mount moved by hand, as the report asks: into app/'s layout, and out of the one Next.js ignores. */
  const move = (root: string) => {
    writeFileSync(path.join(root, LAYOUT), read(root, SRC_LAYOUT));
    writeFileSync(path.join(root, SRC_LAYOUT), unmounted(read(root, SRC_LAYOUT)));
  };

  it.each([[["--adopt"]], [[]]])("records the mount in the layout Next.js reads once it is moved, with %j", async (argv) => {
    const root = await legacy({ appLayout: true });
    move(root);
    commit(root, "moved the mount");
    const { code, text } = await init(root, ...argv);
    expect(text).toContain(`✓ root-layout  ${LAYOUT}: moved here from ${SRC_LAYOUT}`);
    expect(text).not.toContain("manual step");
    expect(code).toBe(0);
    const entry = ledger(root).touchPoints.find((t) => t.id === "root-layout");
    expect(entry).toMatchObject({ file: LAYOUT, mode: "auto" });
    expect(entry?.sha256).toEqual(expect.any(String));
  });

  it("holds an upgrade at the recorded version until the mount is moved", async () => {
    const root = await legacy({ at: "0.0.4" });
    bump(root, "0.0.5");
    commit(root);
    const { code, text } = await initAt(root, "0.0.5");
    expect(text).toContain(REPORT);
    expect(text).toContain("stays at Loupe 0.0.4 until the manual steps are recorded");
    expect(text).not.toContain("Upgraded from");
    expect(code).toBe(EXIT_MANUAL);
    expect(ledger(root).loupe?.version).toBe("0.0.4");
  });

  it("doesn't hold the layout to the dirty-tree rule, as it never edits it", async () => {
    const root = await legacy();
    writeFileSync(path.join(root, SRC_LAYOUT), `${read(root, SRC_LAYOUT)}// wip\n`);
    const { code, text } = await init(root);
    expect(text).not.toContain("Nothing was written.");
    expect(text).toContain(REPORT);
    expect(code).toBe(EXIT_MANUAL);
    expect(read(root, SRC_LAYOUT)).toContain("// wip");
  });
});

// The check records a yes to an untested setup; anything init would refuse on is settled before it asks.
describe("what init says it wrote when it can't go on", () => {
  // A Babel configuration is untested, so the check has a yes to ask for.
  const untested = { "apps/web/.babelrc": "{}\n" };

  it("asks nothing and records nothing when the app doesn't list react", async () => {
    const web = { ...(installable["apps/web/package.json"] as { dependencies: object }), dependencies: { "@repo/design-system": "workspace:*", next: "16.3.6" } };
    const root = committedRepo({ ...untested, "apps/web/package.json": web });
    const before = snapshot(root);
    const { code, text, questions } = await cli(root, ["init"], { answers: ["yes"] });
    expect(code).toBe(1);
    expect(text).toContain("apps/web/package.json must list react and next.");
    expect(text).toContain("Nothing was written.");
    expect(text).not.toContain("Recorded your yes");
    expect(questions).toEqual([]);
    expect(snapshot(root)).toEqual(before);
  });

  it("asks nothing and records nothing when a touch point of the app it just found is uncommitted", async () => {
    const root = committedRepo(untested);
    writeFileSync(path.join(root, "apps/web/next.config.ts"), `${nextConfig}// wip\n`);
    const before = snapshot(root);
    const { code, text, questions } = await cli(root, ["init"], { answers: ["yes"] });
    expect(code).toBe(1);
    expect(text).toContain("  apps/web/next.config.ts");
    expect(text).toContain("Nothing was written.");
    expect(text).not.toContain("Recorded your yes");
    expect(questions).toEqual([]);
    expect(snapshot(root)).toEqual(before);
  });

  it("asks once when --allow-dirty lets that file through", async () => {
    const root = committedRepo(untested);
    writeFileSync(path.join(root, "apps/web/next.config.ts"), `${nextConfig}// wip\n`);
    const { code, questions } = await cli(root, ["init", "--allow-dirty"], { answers: ["yes"] });
    expect(code).toBe(0);
    expect(questions).toHaveLength(1);
  });
});

describe("when loupe generate fails at the end of init", () => {
  const LIST = "packages/loupe/adapt-list.json";

  it("says what init wrote and that a rerun finishes, when generate throws", async () => {
    // A directory where generate's adapt-list.json goes: reading it throws.
    const root = committedRepo({ [`${LIST}/keep`]: "" });
    const failed = await init(root);
    expect(failed.code).toBe(1);
    expect(failed.text).toContain(
      [
        "loupe generate failed. Before it, loupe init wrote:",
        "  apps/web/app/layout.tsx",
        "  apps/web/next.config.ts",
        "  apps/web/package.json",
        "  biome.jsonc",
        "  packages/loupe/loupe.ledger.json",
        "  packages/loupe/mount-off.tsx",
        "  packages/loupe/mount.tsx",
        "  packages/loupe/next.d.ts",
        "  packages/loupe/next.js",
        "  packages/loupe/package.json",
        "Nothing is lost. Fix what generate reported above, then run loupe init --allow-dirty again: it picks up where it stopped.",
      ].join("\n"),
    );
    expect(failed.text).toContain("Next: run pnpm install");

    // What it wrote isn't committed, so the advice needs its flag.
    expect((await init(root)).text).toContain("Nothing was written.");
    rmSync(path.join(root, LIST), { recursive: true });
    const again = await init(root, "--allow-dirty");
    expect(again.code).toBe(0);
    expect(read(root, LIST)).toContain('"formatVersion": 2');

    commit(root);
    const settled = snapshot(root);
    expect((await init(root)).text).toContain("Nothing to do");
    expect(snapshot(root)).toEqual(settled);
  });

  it("says the same when generate refuses, and asks for no flag once init has nothing to write", async () => {
    // A list no `loupe generate` wrote, which it won't overwrite.
    const root = committedRepo({ [LIST]: "{}\n" });
    const failed = await init(root);
    expect(failed.code).toBe(1);
    expect(failed.text).toContain("Nothing written: 1 file in the way.");
    expect(failed.text).toContain("run loupe init --allow-dirty again: it picks up where it stopped.");
    expect(read(root, LIST)).toBe("{}\n");

    commit(root);
    const settled = snapshot(root);
    const again = await init(root);
    expect(again.code).toBe(1);
    expect(again.text).toContain("loupe generate failed. loupe init had nothing else to write.");
    expect(again.text).toContain("run loupe init again: it picks up where it stopped.");
    expect(snapshot(root)).toEqual(settled);
  });

  it("lists the yes the check recorded among what it wrote, and asks for the flag that retry needs", async () => {
    const root = committedRepo();
    expect((await init(root)).code).toBe(0);
    commit(root);
    // A newer Babel configuration to accept, and a list generate won't overwrite, both committed.
    const list = read(root, LIST);
    writeFileSync(path.join(root, "apps/web/.babelrc"), "{}\n");
    writeFileSync(path.join(root, LIST), "{}\n");
    commit(root);

    const failed = await cli(root, ["init"], { answers: ["yes"] });
    expect(failed.code).toBe(1);
    expect(failed.text).toContain("Recorded your yes");
    expect(failed.text).toContain("loupe generate failed. Before it, loupe init wrote:\n  packages/loupe/loupe.ledger.json");
    expect(failed.text).toContain("run loupe init --allow-dirty again: it picks up where it stopped.");

    // What the person does: puts the list back, and runs what the last line said.
    writeFileSync(path.join(root, LIST), list);
    expect((await init(root)).text).toContain("Nothing was written.");
    expect((await init(root, "--allow-dirty")).code).toBe(0);
  });

  // An older Loupe named the Adapter of a component in a `.ts` file without its extension, which the new `exports` map
  // gives the `.tsx` file.
  it("leaves the Product layer's package.json as an older Loupe wrote it until generate has renamed the Adapters", async () => {
    const chip = { "packages/design-system/components/ui/chip.ts": 'export function Chip(props: { tone?: "a" | "b" }) {\n  return null;\n}\n' };
    const { root } = await installedRepo({ files: chip, older: "0.1.0", at: "0.1.0" });
    const layer = path.join(root, "packages/loupe");
    const list = path.join(layer, "adapt-list.json");
    expect(readFileSync(list, "utf8")).toContain('"@repo/loupe/adapters/ds/ui/chip.ts"');
    const before = readFileSync(path.join(layer, "package.json"), "utf8");
    const adapter = path.join(layer, "adapters/ds/ui/chip.ts");
    const generated = readFileSync(adapter, "utf8");
    writeFileSync(adapter, `${generated}// mine\n`);
    bump(root, "0.1.1");
    commit(root);

    const failed = await cli(root, ["init"], { version: "0.1.1" });
    expect(failed.code).toBe(1);
    expect(failed.text).toContain("loupe generate failed.");
    expect(failed.text).not.toContain("  packages/loupe/package.json");
    expect(readFileSync(path.join(layer, "package.json"), "utf8")).toBe(before);

    writeFileSync(adapter, generated);
    const again = await cli(root, ["init", "--allow-dirty"], { version: "0.1.1" });
    expect(again.code, again.text).toBe(0);
    expect(again.text).toContain("Upgraded from Loupe 0.1.0 to 0.1.1.");
    expect(JSON.parse(readFileSync(path.join(layer, "package.json"), "utf8")).exports).toHaveProperty(["./adapters/*.ts"]);
    expect((await cli(root, ["init", "--allow-dirty"], { version: "0.1.1" })).text).toContain("Nothing to do");
  });

  // pnpm counts the workspace root as a package, but generate reads no design system there: without the check's
  // refusal, init wrote the Product layer, the touch points and the ledger before generate failed.
  it("refuses a design system at the workspace root and writes nothing", async () => {
    const root = committedRepo(rootDesignSystem());
    const before = snapshot(root);
    const { code, text } = await init(root);
    expect(code).toBe(1);
    expect(text).toMatch(/✗ Design system @repo\/design-system is the workspace root +not supported/);
    expect(text).toContain("Nothing was written.");
    expect(snapshot(root)).toEqual(before);
  });
});

describe("an app at the workspace root", () => {
  it("finds an app at the workspace root again, by the name it recorded", async () => {
    const root = committedRepo(rootAppRepo);
    const first = await cli(root, ["init"], { answers: ["yes"] });
    expect(ledger(root).productLayer).toMatchObject({ app: "." });
    expect(ledger(root).touchPoints.map((t) => t.file)).toContain("next.config.ts");
    commit(root);
    // The yes is recorded: the second run asks nothing, and has nothing to do.
    const second = await init(root);
    for (const run of [first, second]) {
      expect(run.code).toBe(0);
      expect(run.text).not.toContain("is not a Next.js app");
    }
    expect(second.text).toContain("Nothing to do: everything matches");
  });

  // The root is the app's package, less every package below it: generate adapts the app's own component, and reads
  // the design system as the design system, never as the app.
  it("installs an app at the workspace root end to end, and generate --check passes", async () => {
    const root = committedRepo(rootAppRepo);
    const { code, text, questions } = await cli(root, ["init"], { answers: ["yes"] });
    expect(questions).toEqual(["Continue? (yes/no)"]);
    expect(text).toMatch(/! pnpm workspace, the app at its root +not tested/);
    expect(code).toBe(0);
    const list = JSON.parse(read(root, "packages/loupe/adapt-list.json"));
    expect(list.app).toEqual(["."]);
    expect(list.designSystem).toEqual(["packages/design-system"]);
    expect(Object.keys(list.modules).sort()).toEqual(["components/row-menu.tsx", "packages/design-system/components/ui/button.tsx"]);
    expect(list.modules["components/row-menu.tsx"].adapter).toBe("@repo/loupe/adapters/app/components/row-menu");
    expect(list.modules["packages/design-system/components/ui/button.tsx"].adapter).toBe("@repo/loupe/adapters/ds/ui/button");
    commit(root);
    expect((await cli(root, ["generate", "--check"])).code).toBe(0);
  });
});

describe("the app init was given", () => {
  it("is held to the dirty-tree rule however its folder is written", async () => {
    const root = committedRepo();
    writeFileSync(path.join(root, "apps/web/next.config.ts"), `${nextConfig}// wip\n`);
    const before = snapshot(root);
    for (const app of ["./apps/web", "apps/web/", path.join(root, "apps/web")]) {
      const refused = await init(root, "--app", app);
      expect(refused.code).toBe(1);
      expect(refused.text).toContain("Nothing was written.");
    }
    expect(snapshot(root)).toEqual(before);
  });

  it("is in the pnpm workspace when its own package.json declares workspaces", async () => {
    const web = { ...(installable["apps/web/package.json"] as object), workspaces: ["local/*"] };
    const root = committedRepo({ "apps/web/package.json": web });
    const { code } = await cli(path.join(root, "apps/web"), ["init"]);
    expect(code).toBe(0);
    expect(ledger(root).productLayer).toMatchObject({ app: "apps/web" });
  });
});
