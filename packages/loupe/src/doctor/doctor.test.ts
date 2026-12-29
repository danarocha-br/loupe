import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  APPS_OUTSIDE,
  biome,
  cli,
  commit,
  committedRepo,
  editLedger,
  type Files,
  git,
  installable,
  installedRepo,
  LEDGER,
  link,
  linkAppOut,
  LINKED_OUT,
  makeRepo,
  nextConfig,
  NOT_INITS,
  recordApp,
  recordTouchPointFile,
  rootAppRepo,
  snapshot,
} from "../compat/repo.fixture.js";
import { REPO_ROOT } from "../command-line.js";
import { missingLayerAdvice } from "../format-notice.js";
import { readLayerStatus } from "../layer-status.js";
import { version } from "../version.js";
import type { BuildRunner } from "./build.js";

const doctor = (root: string, ...argv: string[]) => cli(root, ["doctor", ...argv]);

/** A committed repo with Loupe installed and linked. */
async function installed(files: Files = {}): Promise<string> {
  const { root } = await installedRepo({ files, link: true });
  return root;
}

/** What the Toolbar's cards print for this install's app and layer. */
const COMMAND = "pnpm -C apps/web exec loupe generate";
/** And while adapt-list.json is missing: the run that writes it again names its roots. */
const WRITE_AGAIN = `${COMMAND} --design-system <dir> --app <dir>`;

/** A doctor line that ends in a `generate` run: `lead`, then the command on its own line. */
const commandBelow = (lead: string, command = COMMAND) =>
  [`    ${lead} the command below from the repo root.`, `    ${command}`].join("\n");

const read = (root: string, file: string) => readFileSync(path.join(root, file), "utf8");
const edit = (root: string, file: string, change: (text: string) => string) =>
  writeFileSync(path.join(root, file), change(read(root, file)));

describe("loupe doctor on a healthy install", () => {
  // Loupe 0.0.7 read components whatever the alias said, and so does this Loupe, saying so: still healthy.
  it("says when the design system's shadcn alias leads to no source, and stays healthy", async () => {
    const root = await installed({ "packages/design-system/components.json": { aliases: { ui: "~/components/ui" } } });
    const { code, text } = await doctor(root);
    expect(code).toBe(0);
    expect(text).toMatch(/✓ Design system @repo\/design-system \(shadcn on Base UI\) +supported/);
    expect(text).toContain(
      `    Its components.json's \`ui\` alias, "~/components/ui", leads to no component source, so Loupe reads packages/design-system/components, as Loupe 0.0.7 did.`,
    );
    expect(text).toContain("Result: healthy. loupe doctor changed nothing.");
  });

  it("passes every check and changes no file", async () => {
    const root = await installed();
    const before = snapshot(root);
    const { code, text, questions } = await doctor(root);
    expect(text).toContain("Loupe doctor — apps/web");
    expect(text).toContain("Result: works here.");
    expect(text).toContain(`✓ Loupe ${version} in apps/web/package.json, the ledger, apps/web/node_modules, this CLI`);
    expect(text).toContain("✓ Ledger formatVersion 1, adapt-list formatVersion 2");
    for (const id of ["biome-config", "next-config", "package-json", "root-layout"]) expect(text).toMatch(new RegExp(`✓ ${id} `));
    expect(text).toContain("✓ 5 files from loupe init match the ledger");
    expect(text).toMatch(/✓ \d+ files from loupe generate, none edited by hand/);
    expect(text).toContain("✓ packages/loupe resolves @danarocha/loupe, @repo/design-system, next, react");
    expect(text).toContain(`✓ packages/loupe resolves Loupe ${version}, the version its devDependencies pin`);
    expect(text).toContain("✓ apps/web resolves @danarocha/loupe, @repo/loupe");
    expect(text).toContain("✓ apps/web/next.config.ts resolves @repo/loupe/next, loaded as CommonJS");
    expect(text).toContain("Result: healthy. loupe doctor changed nothing.");
    expect(code).toBe(0);
    expect(questions).toEqual([]);
    expect(snapshot(root)).toEqual(before);
    expect(git(root, "status", "--porcelain")).toBe("");
  });

  // init writes through the link, so the file it leads to is the config, whatever its name.
  it("passes when next.config.ts is a link to another file of the app", async () => {
    const root = committedRepo({ "apps/web/next.config.ts": null, "apps/web/config/next.ts": nextConfig });
    symlinkSync("config/next.ts", path.join(root, "apps/web/next.config.ts"));
    commit(root, "link the config");
    expect((await cli(root, ["init"])).code).toBe(0);
    expect(read(root, "apps/web/config/next.ts")).toContain("withLoupe(nextConfig)");
    link(root);
    const { code, text } = await doctor(root);
    expect(text).toContain("Result: healthy. loupe doctor changed nothing.");
    expect(code).toBe(0);
  });

  it("lists a dev server on Bun as supported", async () => {
    const root = await installed({
      "apps/web/package.json": {
        name: "web",
        scripts: { dev: "bun --bun next dev -p 3000" },
        dependencies: { "@repo/design-system": "workspace:*", next: "16.3.6", react: "19.2.4" },
      },
    });
    const { code, text } = await doctor(root);
    expect(text).toMatch(/✓ Dev server runs on Bun +supported/);
    expect(code).toBe(0);
  });

  it("lists a manual touch point as such", async () => {
    const fnConfig = 'import type { NextConfig } from "next";\n\nexport default (phase: string): NextConfig => ({});\n';
    const root = committedRepo({ "apps/web/next.config.ts": fnConfig });
    expect((await cli(root, ["init"])).code).toBe(2);

    const pending = await doctor(root);
    expect(pending.code).toBe(1);
    expect(pending.text).toMatch(/✗ next-config +apps\/web\/next\.config\.ts: manual step not recorded yet/);

    writeFileSync(
      path.join(root, "apps/web/next.config.ts"),
      'import { withLoupe } from "@repo/loupe/next";\nimport type { NextConfig } from "next";\n\nexport default withLoupe((phase: string): NextConfig => ({}));\n',
    );
    expect((await cli(root, ["init", "--adopt"])).code).toBe(0);
    link(root);
    const adopted = await doctor(root);
    expect(adopted.text).toMatch(/✓ next-config +apps\/web\/next\.config\.ts \(manual\)/);
    expect(adopted.code).toBe(0);
  });
});

describe("loupe doctor reporting drift", () => {
  it("reports a hand edit to a touch point and leaves it", async () => {
    const root = await installed();
    edit(root, "apps/web/app/layout.tsx", (t) => t.replace("<LoupeMount />", "<LoupeMount debug />"));
    const before = snapshot(root);
    const { code, text } = await doctor(root);
    expect(text).toMatch(/✗ root-layout +apps\/web\/app\/layout\.tsx: drift, changed by hand since loupe init recorded it/);
    expect(text).toContain("Result: 1 problem. loupe doctor changed nothing.");
    expect(code).toBe(1);
    expect(snapshot(root)).toEqual(before);
  });

  it("fails a config loaded as an ES module that can't resolve a Product layer with no exports, and passes it once init ran", async () => {
    // Loupe 0.1.0's layer: `require` finds its next.js, and an ES module doesn't.
    const { root } = await installedRepo({ older: "0.1.0", link: true });
    git(root, "mv", "apps/web/next.config.ts", "apps/web/next.config.mjs");
    const config = 'import { withLoupe } from "@repo/loupe/next";\n\nexport default withLoupe({});\n';
    writeFileSync(path.join(root, "apps/web/next.config.mjs"), config);
    commit(root);
    const failed = await doctor(root);
    expect(failed.code).toBe(1);
    expect(failed.text).toContain("✗ apps/web/next.config.mjs can't resolve @repo/loupe/next, loaded as an ES module\n    Run loupe init.");

    await cli(root, ["init"]);
    const { text } = await doctor(root);
    expect(text).toContain("✓ apps/web/next.config.mjs resolves @repo/loupe/next, loaded as an ES module");
  });

  // The Product layer is linked in the app's node_modules only, which the shared file's folder doesn't reach.
  it("fails a next.config.mjs that is a link to a file its import of the Product layer isn't found from", async () => {
    const config = 'import { withLoupe } from "@repo/loupe/next";\n\nexport default withLoupe({});\n';
    const root = committedRepo({ "apps/web/next.config.ts": null, "configs/next.mjs": config });
    symlinkSync("../../configs/next.mjs", path.join(root, "apps/web/next.config.mjs"));
    commit(root, "link the config");
    expect((await cli(root, ["init"])).code).toBe(0);
    link(root);
    const { code, text } = await doctor(root);
    expect(text).toContain(
      "✗ apps/web/next.config.mjs can't resolve @repo/loupe/next, loaded as an ES module\n    It is a link to configs/next.mjs, and its imports are resolved from there. Put the file itself in place of the link.",
    );
    expect(code).toBe(1);
  });

  it.each(["0.1.0", "0.0.4"] as const)("sends a package.json as Loupe %s left it to loupe init, not to drift", async (older) => {
    const { root } = await installedRepo({ older, link: true });
    const { code, text } = await doctor(root);
    expect(text).toMatch(/✗ package-json +apps\/web\/package\.json: an older Loupe's edit\n +Run loupe init to bring it up to date\./);
    expect(text).toContain("Result: 1 problem.");
    expect(code).toBe(1);
  });

  it("reports an automatic touch point recorded without a hash as drift, not as a manual step", async () => {
    // init records `auto` with no hash when a touch point can't find the edit it just made.
    const root = await installed();
    editLedger(root, (ledger) => {
      for (const entry of ledger.touchPoints) if (entry.id === "root-layout") entry.sha256 = null;
    });
    const { code, text } = await doctor(root);
    expect(text).toMatch(/✗ root-layout +apps\/web\/app\/layout\.tsx: drift, changed by hand since loupe init recorded it/);
    expect(text).not.toContain("manual step not recorded yet");
    expect(code).toBe(1);
  });

  it("reports a touch point whose Loupe edit is gone", async () => {
    const root = await installed();
    edit(root, "biome.jsonc", () => biome);
    const { code, text } = await doctor(root);
    expect(text).toMatch(/✗ biome-config +biome\.jsonc: Loupe's edit is missing/);
    expect(code).toBe(1);
  });

  it("reports a hand edit to a generated file and to one of init's files", async () => {
    const root = await installed();
    const adapter = "packages/loupe/adapters/ds/ui/button.tsx";
    edit(root, adapter, (t) => `${t}// mine\n`);
    edit(root, "packages/loupe/mount.tsx", (t) => `${t}// mine\n`);
    const before = snapshot(root);
    const { code, text } = await doctor(root);
    expect(text).toContain("✗ 1 generated file edited by hand (drift)");
    expect(text).toContain("    adapters/ds/ui/button.tsx");
    expect(text).toContain(commandBelow("Left as they are. Delete or git restore them, then run"));
    expect(text).toContain("✗ 1 of loupe init's files changed by hand (drift)");
    expect(text).toContain("    mount.tsx");
    expect(code).toBe(1);
    expect(snapshot(root)).toEqual(before);
  });

  it("says to restore a hand-edited adapt-list.json, not delete it: the command below reads its roots", async () => {
    const root = await installed();
    edit(root, "packages/loupe/adapt-list.json", (t) => t.replace(`"apps/web"`, `"apps/nope"`));
    const { code, text } = await doctor(root);
    expect(text).toContain(["  ✗ 1 generated file edited by hand (drift)", "    adapt-list.json", commandBelow("Left as it is. Restore it with git, then run")].join("\n"));
    expect(code).toBe(1);
  });

  it("reports a generated file whose header was removed by hand", async () => {
    const root = await installed();
    edit(root, "packages/loupe/adapters/ds/ui/button.tsx", (t) => t.split("\n").slice(1).join("\n"));
    const { code, text } = await doctor(root);
    expect(text).toContain("✗ 1 file without loupe generate's header where it needs to write (drift)");
    expect(text).toContain(commandBelow("Left as they are. Move them away or git restore them, then run"));
    expect(code).toBe(1);
  });

  it("fails, rather than calls stale, a generated file from a newer format", async () => {
    const root = await installed();
    edit(root, "packages/loupe/adapters/ds/ui/button.tsx", (t) => {
      const body = t.split("\n").slice(1).join("\n");
      const hash = createHash("sha256").update(`2\n${body}`, "utf8").digest("hex");
      return `// @generated by loupe generate, do not edit (formatVersion 2, sha256:${hash})\n${body}`;
    });
    const { code, text } = await doctor(root);
    expect(text).toContain("✗ 1 generated file written by a newer Loupe");
    expect(text).not.toContain("out of date with the sources");
    expect(code).toBe(1);
  });

  it("names the command that writes a missing adapt-list.json again, the same as the Toolbar's card", async () => {
    const root = await installed();
    const adaptList = path.join(root, "packages/loupe/adapt-list.json");
    rmSync(adaptList);
    const { code, text } = await doctor(root);
    // The card reads its command from the layer status, run from the app.
    expect(readLayerStatus({ root, adaptList, app: path.join(root, "apps/web") }).command).toEqual({ text: WRITE_AGAIN, from: REPO_ROOT });
    // The words are `missingLayerAdvice`'s, tested on its own; the card's shape puts the command on its own line.
    expect(text).toContain(
      ["  ✗ adapt-list.json is missing", `    ${missingLayerAdvice({ text: WRITE_AGAIN, from: REPO_ROOT }, "the command below")}`, `    ${WRITE_AGAIN}`].join("\n"),
    );
    // Plain `generate` reads its roots from the file that is gone.
    expect(text).not.toContain("Run loupe generate.");
    expect(code).toBe(1);
  });

  it("reports a missing generated file", async () => {
    const root = await installed();
    rmSync(path.join(root, "packages/loupe/adapters/ds/ui/button.tsx"));
    const { code, text } = await doctor(root);
    expect(text).toContain(["  ✗ 1 generated file missing", "    adapters/ds/ui/button.tsx", commandBelow("Run")].join("\n"));
    expect(code).toBe(1);
  });

  it("names the generate command the Toolbar's cards read from the layer status", async () => {
    const root = await installed();
    const adaptList = path.join(root, "packages/loupe/adapt-list.json");
    expect(readLayerStatus({ root, adaptList, app: path.join(root, "apps/web") }).command).toEqual({ text: COMMAND, from: REPO_ROOT });
  });

  it("names the command after a list cut short, not inside it", async () => {
    const root = await installed();
    // One more than the 20 files a list shows.
    for (let n = 0; n < 21; n += 1) writeFileSync(path.join(root, `packages/loupe/adapters/ds/ui/staged-${n}.tsx.loupe-tmp`), "staged");
    const { code, text } = await doctor(root);
    expect(text).toContain(["    … and 1 more", commandBelow("Run")].join("\n"));
    expect(code).toBe(1);
  });

  it("names the command that writes adapt-list.json again for a moved component too, while it is missing", async () => {
    const root = await installed();
    rmSync(path.join(root, "packages/loupe/adapt-list.json"));
    const file = path.join(root, "packages/loupe/adapters/app/row.tsx");
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, 'export { Row } from "../../../../apps/web/components/row";\n');
    const { text } = await doctor(root);
    // Plain `generate` reads its roots from the file that is gone.
    expect(text).toContain(commandBelow("The component moved: run", WRITE_AGAIN));
  });

  it("reports a file left by an interrupted generate", async () => {
    const root = await installed();
    writeFileSync(path.join(root, "packages/loupe/adapters/ds/ui/button.tsx.loupe-tmp"), "staged");
    const { code, text } = await doctor(root);
    expect(text).toContain(
      ["  ✗ 1 file left by an interrupted loupe generate", "    adapters/ds/ui/button.tsx.loupe-tmp", commandBelow("Run")].join("\n"),
    );
    expect(code).toBe(1);
  });

  it("warns, without failing, when a source changed since generate", async () => {
    const root = await installed();
    edit(root, "packages/design-system/components/ui/button.tsx", (t) => t.replace('"ghost"', '"ghost" | "link"'));
    const before = snapshot(root);
    const { code, text } = await doctor(root);
    expect(text).toMatch(/! \d+ generated files? out of date with the sources/);
    expect(text).toContain(commandBelow("Run"));
    expect(text).not.toContain("Run loupe generate.");
    expect(text).toMatch(/Result: healthy, with 1 warning/);
    expect(code).toBe(0);
    expect(snapshot(root)).toEqual(before);
  });
});

describe("loupe doctor on an app at the workspace root", () => {
  it("checks the app the ledger records as ., and finds a whole install healthy", async () => {
    const root = committedRepo(rootAppRepo);
    expect((await cli(root, ["init"], { answers: ["yes"] })).code).toBe(0);
    link(root, undefined, ".");
    commit(root, "init");
    const { code, text } = await doctor(root);
    expect(text).toContain("Loupe doctor — .");
    expect(text).not.toContain("is not a Next.js app");
    for (const id of ["next-config", "root-layout"]) expect(text).toMatch(new RegExp(`✓ ${id} `));
    expect(text).toMatch(/! pnpm workspace, the app at its root +accepted, not tested/);
    expect(text).toContain("Result: healthy. loupe doctor changed nothing.");
    expect(code).toBe(0);
  });
});

describe("the folders doctor leaves out of an app at the workspace root", () => {
  const LEFT_OUT = "not the app's, a package of its own (it has a package.json)";

  it("are named, as generate --verbose names them", async () => {
    const root = committedRepo({ "features/billing/package.json": {}, "features/billing/total.tsx": "export function Total() {}\n" }, rootAppRepo);
    expect((await cli(root, ["init"], { answers: ["yes"] })).code).toBe(0);
    link(root, undefined, ".");
    commit(root, "init");
    const { code, text } = await doctor(root);
    expect(text).toContain(`  ✓ features/billing/: ${LEFT_OUT}\n  ✓ packages/design-system/: ${LEFT_OUT}\n`);
    expect(code).toBe(0);
  });

  it("are none below the root, where an app owns every file inside it", async () => {
    const { text } = await doctor(await installed({ "apps/web/features/package.json": {} }));
    expect(text).not.toContain(LEFT_OUT);
  });
});

describe("loupe doctor on a layout an older init recorded", () => {
  const LAYOUT = "apps/web/app/layout.tsx";
  const SRC_LAYOUT = "apps/web/src/app/layout.tsx";

  /** The layout an older init edited under src/app, which it looked in beside app/: app/ stays, with a page. */
  const legacy = async () => {
    const root = await installed();
    mkdirSync(path.join(root, "apps/web/src/app"), { recursive: true });
    git(root, "mv", LAYOUT, SRC_LAYOUT);
    editLedger(root, (ledger) => {
      for (const entry of ledger.touchPoints) if (entry.id === "root-layout") entry.file = SRC_LAYOUT;
    });
    return root;
  };

  it("fails the mount in a layout Next.js ignores while the app has an app folder", async () => {
    const root = await legacy();
    const { code, text } = await doctor(root);
    expect(text).toContain(`✗ root-layout  ${SRC_LAYOUT}: Next.js doesn't read it`);
    expect(text).toContain(`apps/web/app exists, so Next.js ignores ${SRC_LAYOUT}.`);
    expect(text).toContain(`Put the mount in ${LAYOUT}: loupe init says how.`);
    expect(text).not.toContain("Loupe's edit is missing");
    expect(code).toBe(1);
  });

  it("says the same after loupe init has reported it", async () => {
    const root = await legacy();
    commit(root, "legacy layout");
    expect((await cli(root, ["init"])).code).toBe(2);
    const { code, text } = await doctor(root);
    expect(text).toContain(`✗ root-layout  ${SRC_LAYOUT}: Next.js doesn't read it`);
    expect(code).toBe(1);
  });

  it("is healthy once the mount is where Next.js reads it, and the ledger says so", async () => {
    const root = await legacy();
    git(root, "mv", SRC_LAYOUT, LAYOUT);
    editLedger(root, (ledger) => {
      for (const entry of ledger.touchPoints) if (entry.id === "root-layout") entry.file = LAYOUT;
    });
    const { text } = await doctor(root);
    expect(text).toContain(`✓ root-layout  ${LAYOUT}`);
    expect(text).not.toContain("Next.js doesn't read");
  });
});

describe("loupe doctor on a broken install", () => {
  it("says Loupe isn't installed when there is no ledger", async () => {
    const root = makeRepo({}, installable);
    const { code, text } = await doctor(root);
    expect(text).toContain("Loupe isn't installed here");
    expect(code).toBe(1);
  });

  it("reports versions that differ", async () => {
    const root = await installed();
    link(root, { app: "9.9.9", layer: "9.9.9" });
    const { code, text } = await doctor(root);
    expect(text).toContain("✗ Loupe versions differ");
    expect(text).toContain("apps/web/node_modules: 9.9.9");
    expect(code).toBe(1);
  });

  it("points to loupe init when only the ledger is behind, as an unfinished upgrade leaves it", async () => {
    const root = await installed();
    editLedger(root, (ledger) => {
      ledger.loupe = { package: "@danarocha/loupe", version: "0.0.1" };
    });
    const { code, text } = await doctor(root);
    expect(text).toContain("✗ Loupe versions differ");
    expect(text).toContain("the ledger: 0.0.1");
    expect(text).toContain(`Run loupe init to finish upgrading to ${version}.`);
    expect(text).not.toContain("exact-pinned");
    expect(code).toBe(1);
  });

  it("reports a ledger format it can't read", async () => {
    const root = await installed();
    editLedger(root, (ledger) => {
      ledger.formatVersion = 2;
    });
    const { code, text } = await doctor(root);
    expect(text).toContain("formatVersion 2, this Loupe reads 1");
    expect(code).toBe(1);
  });

  it("reports packages that don't resolve, before pnpm install", async () => {
    const root = await installed();
    rmSync(path.join(root, "packages/loupe/node_modules"), { recursive: true });
    rmSync(path.join(root, "apps/web/node_modules/@repo"), { recursive: true });
    const { code, text } = await doctor(root);
    expect(text).toContain("✗ packages/loupe can't resolve @danarocha/loupe, @repo/design-system, next, react");
    expect(text).toContain("✗ apps/web can't resolve @repo/loupe");
    expect(code).toBe(1);
  });

  it("reports an app Adapter whose relative import no longer resolves", async () => {
    const root = await installed();
    const file = path.join(root, "packages/loupe/adapters/app/row.tsx");
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(
      file,
      'import "../../../../apps/web/styles";\nexport { Row } from "../../../../apps/web/components/row";\nexport { Row as Dir } from "../../../../apps/web/app";\n',
    );
    const { code, text } = await doctor(root);
    expect(text).toContain("✗ 3 relative imports of app Adapters don't resolve");
    expect(text).toContain("adapters/app/row.tsx imports ../../../../apps/web/styles");
    expect(text).toContain("adapters/app/row.tsx imports ../../../../apps/web/components/row");
    expect(text).toContain("adapters/app/row.tsx imports ../../../../apps/web/app");
    expect(text).toContain(commandBelow("The component moved: run"));
    expect(code).toBe(1);
  });

  it("reruns the compatibility check without asking about a new untested item", async () => {
    const root = await installed();
    writeFileSync(path.join(root, "apps/web/.babelrc"), "{}\n");
    const before = snapshot(root);
    const { code, text, questions } = await doctor(root);
    expect(text).toContain("1 not accepted yet");
    expect(questions).toEqual([]);
    expect(code).toBe(1);
    expect(snapshot(root)).toEqual(before);
  });
});

describe("loupe doctor --build", () => {
  /** A build that writes `files` into the app's .next. */
  const fakeBuild =
    (files: Record<string, string>, code = 0): BuildRunner =>
    async (appAbs) => {
      for (const [file, content] of Object.entries(files)) {
        const full = path.join(appAbs, ".next", file);
        mkdirSync(path.dirname(full), { recursive: true });
        writeFileSync(full, content);
      }
      return { code, describe: "fake" };
    };

  const withBuild = (root: string, build: BuildRunner) => cli(root, ["doctor", "--build"], { build });

  it("passes a build with no trace of Loupe, ignoring .next/dev, .next/cache and source maps", async () => {
    const root = await installed();
    const { code, text } = await withBuild(
      root,
      fakeBuild({
        "required-server-files.json": '{"config":{"turbopack":{}}}',
        "static/chunks/app.js": "console.log(1)",
        "dev/static/chunks/app.js": 'x["data-ds-anchor"]',
        "cache/tsbuildinfo": "@repo/loupe",
        "server/cache/kept.js": "ok",
        "static/media/loader.cjs": "a dependency's own loader",
        "server/chunks/layout.js.map": '{"sourcesContent":["import { LoupeMount } from \\"@repo/loupe/mount\\";"]}',
      }),
    );
    for (const needle of ["data-ds-anchor", "__loupe", "loupe/dist/loader.cjs", "@repo/loupe", "@danarocha/loupe"]) {
      expect(text).toContain(`✓ No "${needle}" in .next`);
    }
    expect(text).toContain("✓ required-server-files.json names no Loupe loader");
    expect(text).toContain("Scanned 4 files");
    expect(text).toContain("changed nothing but the app's .next");
    expect(code).toBe(0);
  });

  it("fails on any trace, and on a loader in required-server-files.json", async () => {
    const root = await installed();
    const { code, text } = await withBuild(
      root,
      fakeBuild({
        "required-server-files.json": '{"loaders":[{"loader":"/x/@danarocha/loupe/dist/loader.cjs"}]}',
        "server/app/page.js": 'globalThis.__loupeRegistry; require("@repo/loupe/mount")',
        "server/cache/page.js": '<div data-ds-anchor="x">',
      }),
    );
    expect(text).toContain('✗ "data-ds-anchor" found in 1 file');
    expect(text).toContain("    server/cache/page.js");
    expect(text).toContain('✗ "__loupe" found in 1 file');
    expect(text).toContain("    server/app/page.js");
    expect(text).toContain('✗ "@repo/loupe" found in 1 file');
    expect(text).toContain('✗ "loupe/dist/loader.cjs" found in 1 file');
    expect(text).toContain('✗ required-server-files.json names "loupe/dist/loader.cjs", "@danarocha/loupe"');
    expect(code).toBe(1);
  });

  it("fails when the build fails", async () => {
    const root = await installed();
    const { code, text } = await withBuild(root, fakeBuild({}, 1));
    expect(text).toContain("✗ next build failed (fake); exit 1");
    expect(text).toContain("Result: 1 problem. loupe doctor changed nothing but the app's .next.");
    expect(code).toBe(1);
  });

  it("fails when the build left nothing to scan", async () => {
    const root = await installed();
    const { code, text } = await withBuild(root, fakeBuild({ "static/x.js": "" }));
    expect(text).toContain("✗ Can't find a build to scan: no apps/web/.next/required-server-files.json");
    expect(code).toBe(1);
  });

  it("rejects an unknown option", async () => {
    const { code, text } = await doctor(process.cwd(), "--force");
    expect(text).toContain("Unknown option: --force");
    expect(code).toBe(1);
  });
});

describe("loupe doctor on a ledger with a path it can't use", () => {
  it.each(APPS_OUTSIDE)("refuses an app recorded as %s", async (app) => {
    const root = await installed();
    recordApp(root, app);
    const { code, text } = await doctor(root);
    expect(code).toBe(1);
    expect(text).toBe(NOT_INITS);
  });

  it("refuses a touch point that names no file", async () => {
    const root = await installed();
    recordTouchPointFile(root, null);
    const { code, text } = await doctor(root);
    expect(code).toBe(1);
    expect(text).toBe(NOT_INITS);
  });

  // adapt-list.json and the rest of the Product layer are read under the recorded path.
  it.each([undefined, null, 5])("refuses an install that records its app and a layer path of %s", async (layerPath) => {
    const root = await installed();
    editLedger(root, (ledger) => {
      ledger.productLayer.path = layerPath as unknown as string;
    });
    const { code, text } = await doctor(root);
    expect(code).toBe(1);
    expect(text).toBe(NOT_INITS);
  });

  // A newer format's fields may mean something else, so it is what gets reported.
  it.each([null, "/elsewhere"])("says to upgrade for a newer ledger format, not how this one reads an app of %j", async (app) => {
    const root = await installed();
    editLedger(root, (ledger) => {
      ledger.formatVersion = 2;
      ledger.productLayer.app = app as string;
    });
    const { code, text } = await doctor(root);
    expect(code).toBe(1);
    expect(text).toContain("has formatVersion 2");
    expect(text).toContain("Upgrade Loupe.");
    expect(text).not.toContain(NOT_INITS);
  });

  it("refuses an app that is a link out of the repo", async () => {
    const root = await installed();
    linkAppOut(root);
    const { code, text } = await doctor(root);
    expect(code).toBe(1);
    expect(text).toBe(LINKED_OUT);
  });
});
