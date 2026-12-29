// A repo with no workspace (ADR 0017): what the check says of it, where the commands look for Loupe, and the install in
// a folder of the app. The install itself, over npm and pnpm, with and without `src/`, is in own-components.test.ts.

import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";
import { resultJson } from "../json.fixture.js";
import { sha256 } from "../init/syntax.js";
import { version } from "../version.js";
import {
  APP_LEDGER,
  cli,
  commit,
  committedRepo,
  type Files,
  git,
  installable,
  LEDGER,
  linkSingle,
  makeRepo,
  SINGLE_YES,
  singleApp,
  snapshot,
} from "./repo.fixture.js";

const TWO = "Loupe is recorded in two places, packages/loupe and loupe/. Remove one of them before running this again.";
const NOT_AT_ROOT = "No workspace, and the app is not at the root. Without a workspace, Loupe installs only into an app at the top of the repository.";

/** The yes a single app needs once a workspace is around it: an app at a workspace's root isn't tested yet. */
const AT_ROOT_YES = ["--accept-untested", "workspace,designSystem"];

const read = (root: string, file: string) => readFileSync(join(root, file), "utf8");
const write = (root: string, file: string, text: string) => {
  mkdirSync(dirname(join(root, file)), { recursive: true });
  writeFileSync(join(root, file), text);
};

/** The single app moved into `dir`, with nothing left at the root but what `root` names. */
function inFolder(dir: string, root: Files = {}): Files {
  return { ...Object.fromEntries(Object.entries(singleApp("npm")).map(([file, content]) => [`${dir}/${file}`, content])), ...root };
}

/** `loupe init` run on a single app, with what an install leaves, committed. */
async function installed(files: Files = {}, base = singleApp("npm"), argv: string[] = []): Promise<{ root: string; start: string; text: string }> {
  const root = committedRepo(files, base);
  const start = git(root, "rev-parse", "HEAD").trim();
  const init = await cli(root, ["init", ...SINGLE_YES, ...argv]);
  if (init.code !== 0) throw new Error(init.text);
  linkSingle(root);
  commit(root, "init");
  return { root, start, text: init.text };
}

describe("loupe check on a repo with no workspace", () => {
  it.each(["npm", "pnpm"] as const)("supports a single app, asking only about its own components, under %s", async (packageManager) => {
    const root = makeRepo({}, singleApp(packageManager));
    const { code, text, questions } = await cli(root, ["check"], { answers: ["yes"] });
    expect(code, text).toBe(0);
    expect(text).toMatch(/✓ No workspace, a single app +supported\n/);
    expect(text).toContain("Result: works here, with 1 untested item.");
    expect(questions).toEqual(["Continue? (yes/no)"]);
    expect(text).toContain(`Recorded your yes in ${APP_LEDGER}.`);
    // The yes is all that is there, and it is asked for once.
    expect((await cli(root, ["check"])).questions).toEqual([]);
    expect(existsSync(join(root, "packages"))).toBe(false);
  });

  it("asks again once the app is in a workspace, which is another setup", async () => {
    const root = makeRepo({}, singleApp("pnpm"));
    await cli(root, ["check"], { answers: ["yes"] });
    write(root, "pnpm-workspace.yaml", "packages:\n  - packages/*\n");
    const { text, questions } = await cli(root, ["check"], { answers: ["no"] });
    expect(text).toMatch(/! .*workspace.* +not tested yet/);
    expect(questions).toHaveLength(1);
  });

  it.each<[string, Files, string]>([
    ["yarn", { "yarn.lock": "" }, "yarn repo"],
    ["bun", { "bun.lock": "" }, "bun repo"],
  ])("refuses %s by name, and asks for no workspace", async (_, lock, label) => {
    const { code, text } = await cli(makeRepo({ "package-lock.json": null, ...lock }, singleApp("npm")), ["check"]);
    expect(code).toBe(1);
    expect(text).toMatch(new RegExp(`✗ ${label} +not supported`));
    expect(text).not.toContain("needs a pnpm or npm workspace");
  });

  it.each(["web", "apps/web", "clients/acme/web"])("refuses an app in %s, from the top and from the app's folder", async (dir) => {
    for (const files of [inFolder(dir, { ".git/HEAD": "" }), inFolder(dir, { ".git/HEAD": "", "package.json": { name: "root", private: true }, "package-lock.json": "{}" })]) {
      const root = makeRepo(files, {});
      const before = snapshot(root);
      for (const [cwd, argv] of [[root, []], [join(root, dir), []], [root, ["--app", dir]]] as [string, string[]][]) {
        const { code, text } = await cli(cwd, ["check", ...argv]);
        expect(code).toBe(1);
        expect(text).toContain(NOT_AT_ROOT);
      }
      expect(snapshot(root)).toEqual(before);
    }
  });

  it("looks three folders down for one from the top, and finds a deeper one from its folder or by name", async () => {
    const dir = "clients/acme/sites/web";
    const root = makeRepo(inFolder(dir, { ".git/HEAD": "" }), {});
    const fromTop = await cli(root, ["check"]);
    expect(fromTop.code).toBe(1);
    expect(fromTop.text).not.toContain(NOT_AT_ROOT);
    expect((await cli(join(root, dir), ["check"])).text).toContain(NOT_AT_ROOT);
    expect((await cli(root, ["check", "--app", dir])).text).toContain(NOT_AT_ROOT);
  });

  it("refuses one below an app at the root too, from its folder or by name, and leaves the root's alone", async () => {
    const root = committedRepo(inFolder("docs"), singleApp("npm"));
    for (const [cwd, argv] of [[join(root, "docs"), []], [join(root, "docs/app"), []], [root, ["--app", "docs"]]] as [string, string[]][]) {
      for (const command of ["check", "init"]) {
        const { code, text } = await cli(cwd, [command, ...argv, ...SINGLE_YES]);
        expect(code, text).toBe(1);
        expect(text).toContain(NOT_AT_ROOT);
      }
    }
    expect(git(root, "status", "--porcelain")).toBe("");
    // The one at the root is still its own, from the top or from a folder of its.
    for (const cwd of [root, join(root, "components")]) expect((await cli(cwd, ["check"])).text).toContain("No workspace, a single app");
  });

  it("says so of an app moved below the root after its install, and reads past a folder it can't open", async () => {
    const { root } = await installed();
    mkdirSync(join(root, "data"));
    // Windows has no permission bits for this to take away, and the superuser passes them: there it is only read.
    chmodSync(join(root, "data"), 0);
    for (const entry of ["app", "components", "lib", "package.json", "next.config.ts", "tsconfig.json", "components.json"]) {
      mkdirSync(join(root, "web"), { recursive: true });
      renameSync(join(root, entry), join(root, "web", entry));
    }
    for (const argv of [["check"], ["check", "--app", "."], ["doctor"]]) {
      const { code, text } = await cli(root, argv);
      expect(code).toBe(1);
      expect(text, argv.join(" ")).toContain(NOT_AT_ROOT);
    }
    chmodSync(join(root, "data"), 0o755);
  });

  it("says unsupported of it in the Result, whoever named the app", async () => {
    const files = inFolder("web");
    const { result } = await resultJson("init", committedRepo(files, {}), ["--app", "web"], committedRepo(files, {}));
    expect(result).toMatchObject({ outcome: "unsupported" });
  });

  it("says as before that there is no Next.js app where there is none", async () => {
    const { text } = await cli(makeRepo({ ".git/HEAD": "", "package.json": { name: "root" } }, {}), ["check"]);
    expect(text).toContain("No Next.js app found in this workspace.");
  });

  describe("whose app has something named loupe", () => {
    const WORDS = /✗ loupe\/ is already there +not supported\n {4}Loupe keeps its files in loupe\/, and something it didn't write is there\.\n {4}Fix: move or rename it\./;
    const refused = async (root: string) => {
      const before = snapshot(root);
      const { code, text } = await cli(root, ["init", ...SINGLE_YES]);
      expect(code).toBe(1);
      expect(text).toMatch(WORDS);
      expect(snapshot(root)).toEqual(before);
    };

    it("refuses a folder, a file and a link", async () => {
      await refused(committedRepo({ "loupe/page.tsx": "export default null;\n" }, singleApp("npm")));
      await refused(committedRepo({ loupe: "notes\n" }, singleApp("npm")));
      const linked = committedRepo({ "elsewhere/a.txt": "" }, singleApp("npm"));
      symlinkSync("elsewhere", join(linked, "loupe"));
      await refused(linked);
    });

    it("refuses a next.cjs Loupe didn't write, and takes one an init left before its ledger", async () => {
      await refused(committedRepo({ "loupe/next.cjs": "module.exports = {};\n" }, singleApp("npm")));
      const { root } = await installed();
      rmSync(join(root, APP_LEDGER));
      git(root, "checkout", "-q", "HEAD~1", "--", "package.json", "next.config.ts", "app/layout.tsx");
      commit(root, "an init that stopped");
      const again = await cli(root, ["init", ...SINGLE_YES]);
      expect(again.text).not.toMatch(WORDS);
      expect(existsSync(join(root, APP_LEDGER))).toBe(true);
    });

    it("takes an empty folder, which git doesn't keep", async () => {
      const root = committedRepo({}, singleApp("npm"));
      mkdirSync(join(root, "loupe"));
      expect((await cli(root, ["init", ...SINGLE_YES])).code).toBe(0);
    });

    it("has nothing to say of one in a workspace", async () => {
      const root = committedRepo({ "loupe/page.tsx": "" }, installable);
      expect((await cli(root, ["init"])).code).toBe(0);
      expect(existsSync(join(root, LEDGER))).toBe(true);
    });
  });
});

describe("loupe init in a single app", () => {
  it("writes the folder, and says so", async () => {
    const { root, start, text } = await installed({ "biome.jsonc": '{\n  "files": {\n    "includes": ["**"]\n  }\n}\n' });
    const added = git(root, "diff", "--name-status", start).trim().split("\n").sort();
    expect(added).toEqual([
      "A\tloupe/adapt-list.json",
      "A\tloupe/adapters/app/components/save-bar.tsx",
      "A\tloupe/adapters/ds/button.tsx",
      "A\tloupe/loupe.ledger.json",
      "A\tloupe/meta/app/app/layout.tsx.json",
      "A\tloupe/meta/app/app/page.tsx.json",
      "A\tloupe/meta/app/components/save-bar.tsx.json",
      "A\tloupe/meta/ds/button.tsx.json",
      "A\tloupe/mount-off.tsx",
      "A\tloupe/next.cjs",
      "A\tloupe/next.d.cts",
      "M\tapp/layout.tsx",
      "M\tbiome.jsonc",
      "M\tnext.config.ts",
      "M\tpackage.json",
    ]);
    expect(text).toContain("\nProduct layer loupe/ (a folder in the app)\n");
    expect(text).toMatch(/\+ package-json package\.json: added @danarocha\/loupe to devDependencies\n/);
    expect(text).toContain(`Recorded in ${APP_LEDGER}.\nNext: run npm install to install @danarocha/loupe. Loupe never writes the lockfile.`);
    // A single app has nothing by the package's name, or at its path.
    expect(`${text}${git(root, "diff", start)}`).not.toMatch(/@repo\/loupe|packages\/loupe/);
  });

  it("makes its touch points import the folder's config file and Loupe's own mount", async () => {
    const { root } = await installed({ "biome.jsonc": '{\n  "files": {\n    "includes": ["**"]\n  }\n}\n' });
    const pkg = JSON.parse(read(root, "package.json"));
    const before = singleApp("npm")["package.json"] as { dependencies: object; devDependencies: object };
    expect(pkg.dependencies).toEqual(before.dependencies);
    expect(pkg.devDependencies).toEqual({ "@danarocha/loupe": version, ...before.devDependencies });
    expect(read(root, "next.config.ts")).toMatch(/^import type \{ NextConfig \} from "next";\nimport \{ withLoupe \} from "\.\/loupe\/next\.cjs";\n/);
    expect(read(root, "next.config.ts")).toContain("export default withLoupe(nextConfig);");
    expect(read(root, "app/layout.tsx")).toContain('import { LoupeMount } from "@danarocha/loupe/mount";');
    expect(read(root, "app/layout.tsx")).toContain('{process.env.NODE_ENV === "development" && <LoupeMount />}');
    expect(read(root, "biome.jsonc")).toContain('"!loupe"');
  });

  it("records no package name in the ledger, whose format is the same", async () => {
    const { root } = await installed();
    const ledger = JSON.parse(read(root, APP_LEDGER));
    expect(ledger.formatVersion).toBe(1);
    expect(ledger.productLayer).toEqual({ app: ".", path: "loupe" });
  });

  it("upgrades, with nothing more to install once the app's own bump is", async () => {
    const root = committedRepo({}, singleApp("npm"));
    expect((await cli(root, ["init", ...SINGLE_YES], { version: "0.0.9" })).code).toBe(0);
    const pkg = read(root, "package.json").replace('"@danarocha/loupe": "0.0.9"', `"@danarocha/loupe": "${version}"`);
    linkSingle(root);
    commit(root, "init at 0.0.9");
    write(root, "package.json", pkg);
    const early = await cli(root, ["init", ...SINGLE_YES]);
    expect(early.code).toBe(1);
    expect(early.text).toContain(`${APP_LEDGER} records Loupe 0.0.9, and ${version} is installed: commit the version bump, then rerun loupe init.`);
    commit(root, "bump");
    const { code, text } = await cli(root, ["init", ...SINGLE_YES]);
    expect(code, text).toBe(0);
    expect(text).toContain(`Upgraded from Loupe 0.0.9 to ${version}.`);
    // Only the ledger moves, and each part says so.
    expect(text).toContain("Product layer loupe/ (a folder in the app)\n  Nothing to change.\n\nTouch points\n  Nothing to change.\n\n");
    expect(text).not.toContain("Next: run");
    // Nothing to install, so no lockfile; what it wrote is still to commit.
    expect(text).toContain(`Then commit what isn't committed yet:\n  ${APP_LEDGER}`);
    expect(text).not.toContain("package-lock.json");
    commit(root, "upgrade");
    expect((await cli(root, ["doctor"])).code).toBe(0);
  });

  describe("with a JavaScript config", () => {
    const TYPED = "/** @type {import('next').NextConfig} */\nconst nextConfig = {};\n\n";
    const IMPORT = 'import { withLoupe } from "./loupe/next.cjs";';
    const REQUIRE = 'const { withLoupe } = require("./loupe/next.cjs");';
    const typed = (type?: string): Files => ({ "package.json": { ...(singleApp("npm")["package.json"] as object), ...(type ? { type } : {}) } });
    const flavours: [file: string, type: string | undefined, line: string, exported: string, loaded: string][] = [
      ["next.config.mjs", undefined, IMPORT, "export default ", "an ES module"],
      ["next.config.mjs", "module", IMPORT, "export default ", "an ES module"],
      ["next.config.js", "module", IMPORT, "export default ", "an ES module"],
      ["next.config.js", undefined, IMPORT, "export default ", "an ES module"],
      ["next.config.js", undefined, REQUIRE, "module.exports = ", "CommonJS"],
    ];

    it.each(flavours)("edits %s with type %s (%s), and remove gives it back", async (file, type, line, exported, loaded) => {
      const text = `${TYPED}${exported}nextConfig;\n`;
      const { root, start } = await installed({ ...typed(type), "next.config.ts": null, [file]: text });
      expect(read(root, file)).toBe(`${line}\n${TYPED}${exported}withLoupe(nextConfig);\n`);
      const doctor = await cli(root, ["doctor"]);
      expect(doctor.code, doctor.text).toBe(0);
      expect(doctor.text).toContain(`✓ ${file} resolves ./loupe/next.cjs, loaded as ${loaded}`);

      expect((await cli(root, ["init", ...SINGLE_YES])).code).toBe(0);
      expect(git(root, "status", "--porcelain")).toBe("");

      const removed = await cli(root, ["remove"], { install: () => 0 });
      expect(removed.code, removed.text).toBe(0);
      commit(root, "remove");
      expect(git(root, "diff", "--stat", start)).toBe("");
    });

    it.each(flavours)("prints the step for %s with type %s (%s) when it exports a function", async (file, type, line, exported, loaded) => {
      const root = committedRepo({ ...typed(type), "next.config.ts": null, [file]: `${exported}() => ({});\n` }, singleApp("npm"));
      const init = await cli(root, ["init", ...SINGLE_YES]);
      expect(init.code, init.text).toBe(2);
      expect(init.text).toContain(`      ${line}\n`);
      expect(init.text).toContain(`      ${exported}withLoupe(<your config>);\n`);

      // The step as printed, done by hand, is one doctor passes.
      write(root, file, `${line}\n${exported}withLoupe(() => ({}));\n`);
      const adopted = await cli(root, ["init", "--adopt", ...SINGLE_YES]);
      expect(adopted.code, adopted.text).toBe(0);
      linkSingle(root);
      const doctor = await cli(root, ["doctor"]);
      expect(doctor.code, doctor.text).toBe(0);
      expect(doctor.text).toContain(`✓ ${file} resolves ./loupe/next.cjs, loaded as ${loaded}`);
    });

    it.each<[file: string, target: string, by: string]>([
      ["next.config.mjs", "configs/next.mjs", "export default {};\n"],
      ["next.config.js", "configs/next.js", "module.exports = {};\n"],
    ])("doesn't write into the file %s links to in another folder, where its import isn't found", async (file, target, text) => {
      const root = committedRepo({ "next.config.ts": null, [target]: text }, singleApp("npm"));
      symlinkSync(target, join(root, file));
      commit(root, "link");
      const init = await cli(root, ["init", ...SINGLE_YES]);
      expect(init.code, init.text).toBe(2);
      expect(init.text).toContain(`manual step needed: ${file} is a link to ${target}, and its imports are resolved from there.`);
      expect(read(root, target)).toBe(text);
    });

    it("edits a config that links to a file beside it, or a TypeScript one, whose imports are found", async () => {
      const root = committedRepo({ "next.config.ts": null, "next.shared.mjs": "export default {};\n" }, singleApp("npm"));
      symlinkSync("next.shared.mjs", join(root, "next.config.mjs"));
      const typescript = committedRepo({ "next.config.ts": null, "configs/next.ts": "export default {};\n" }, singleApp("npm"));
      symlinkSync("configs/next.ts", join(typescript, "next.config.ts"));
      for (const [at, target] of [[root, "next.shared.mjs"], [typescript, "configs/next.ts"]] as const) {
        commit(at, "link");
        const init = await cli(at, ["init", ...SINGLE_YES]);
        expect(init.code, init.text).toBe(0);
        expect(read(at, target)).toContain("export default withLoupe({});");
        linkSingle(at);
        const doctor = await cli(at, ["doctor"]);
        expect(doctor.code, doctor.text).toBe(0);
      }
    });

    it("takes a CommonJS wrapper 0.2.0 recorded by hand as its own, not as drift", async () => {
      const { root } = await installed({ "next.config.ts": null, "next.config.js": `${TYPED}module.exports = nextConfig;\n` });
      const ledger = JSON.parse(read(root, APP_LEDGER));
      const entry = ledger.touchPoints.find((t: { id: string }) => t.id === "next-config");
      const today = entry.sha256;
      Object.assign(entry, { mode: "manual", sha256: sha256("\nwithLoupe(1 argument)") });
      write(root, APP_LEDGER, `${JSON.stringify(ledger, null, 2)}\n`);
      commit(root, "as 0.2.0 recorded it");
      const doctor = await cli(root, ["doctor"]);
      expect(doctor.code, doctor.text).toBe(0);
      expect((await cli(root, ["init", ...SINGLE_YES])).text).toContain("next.config.js: recorded again, as this Loupe records it");
      expect(JSON.parse(read(root, APP_LEDGER)).touchPoints).toContainEqual({ ...entry, sha256: today });
    });
  });
});

describe("where the commands find Loupe", () => {
  it.each<["npm" | "pnpm", (root: string) => void]>([
    ["pnpm", (root) => write(root, "pnpm-workspace.yaml", "packages:\n  - packages/*\n")],
    ["npm", (root) => write(root, "package.json", `${JSON.stringify({ ...JSON.parse(read(root, "package.json")), workspaces: ["packages/*"] }, null, 2)}\n`)],
  ])("is where the ledger is, once the single app has become a workspace of %s", async (packageManager, become) => {
    const { root } = await installed({}, singleApp(packageManager));
    become(root);
    write(root, "packages/kit/package.json", '{ "name": "kit" }\n');
    commit(root, "a workspace");
    // The check finds another setup than the one accepted; what is installed is found whole.
    const doctor = await cli(root, ["doctor"]);
    expect(doctor.text).toContain("Product layer loupe\n  ✓ 3 files from loupe init match the ledger");
    expect(doctor.text).toContain("✓ next.config.ts resolves ./loupe/next.cjs");
    expect(doctor.text).not.toContain("✗");
    if (packageManager === "pnpm") {
      // npm counts no root as an app of its workspace, so there init has nothing to go on with (ADR 0015).
      expect(doctor.text).toMatch(/! pnpm workspace, the app at its root +not tested yet/);
      const again = await cli(root, ["init", ...AT_ROOT_YES]);
      expect(again.code, again.text).toBe(0);
      expect(existsSync(join(root, "packages/loupe"))).toBe(false);
      commit(root, "accepted");
    }
    const removed = await cli(root, ["remove"], { install: () => 0 });
    expect(removed.code, removed.text).toBe(0);
    expect(existsSync(join(root, "loupe"))).toBe(false);
    expect(JSON.parse(read(root, "package.json")).devDependencies).not.toHaveProperty("@danarocha/loupe");
  });

  it("is not where only the check's yes is: the repo's shape still says", async () => {
    const root = committedRepo({}, singleApp("pnpm"));
    expect((await cli(root, ["check", ...SINGLE_YES])).text).toContain("Recorded your yes in loupe/loupe.ledger.json.");
    write(root, "pnpm-workspace.yaml", "packages:\n  - packages/*\n");
    commit(root, "a workspace");
    const init = await cli(root, ["init", ...AT_ROOT_YES]);
    expect(init.code, init.text).toBe(0);
    expect(init.text).toContain("Product layer packages/loupe (@repo/loupe)");
    expect(existsSync(join(root, "loupe/next.cjs"))).toBe(false);
    // Two files, one install: the yes left behind stops nothing.
    commit(root, "init");
    expect((await cli(root, ["doctor"])).text).toContain("Product layer packages/loupe");
  });

  it("is the root app's alone: another app of what has become a workspace is refused", async () => {
    const { root } = await installed({}, singleApp("pnpm"));
    write(root, "pnpm-workspace.yaml", "packages:\n  - apps/*\n  - packages/*\n");
    for (const [file, text] of Object.entries(inFolder("apps/web"))) if (typeof text === "string") write(root, file, text);
    write(root, "apps/web/package.json", read(root, "package.json").replace('"@danarocha/loupe"', '"left-pad"'));
    commit(root, "a second app");
    const { code, text } = await cli(root, ["init", "--app", "apps/web", ...SINGLE_YES]);
    expect(code).toBe(1);
    expect(text).toContain("Loupe is installed in loupe/, for the app at the root. Run loupe remove before installing it into apps/web.");
    expect(git(root, "status", "--porcelain")).toBe("");
  });

  it("is never behind a link, whatever ledger it leads to", async () => {
    const root = committedRepo({ "elsewhere/loupe.ledger.json": '{ "loupe": { "version": "0.1.1" } }' }, singleApp("npm"));
    symlinkSync("elsewhere", join(root, "loupe"));
    commit(root, "a link");
    const removed = await cli(root, ["remove"], { install: () => 0 });
    expect(removed.code).toBe(0);
    expect(removed.text).toContain("Nothing to remove: there is no loupe/loupe.ledger.json");
    const init = await cli(root, ["init", ...SINGLE_YES]);
    expect(init.code).toBe(1);
    expect(init.text).toContain("loupe/ is already there");
    expect(git(root, "status", "--porcelain")).toBe("");
  });

  it("names the folder when a link leads it out of the repo, with no --out given", async () => {
    const root = committedRepo({}, singleApp("npm"));
    symlinkSync(tmpdir(), join(root, "loupe"));
    const { code, text } = await cli(root, ["generate", "--design-system", "components/ui", "--app", "."]);
    expect(code).toBe(1);
    expect(text).toMatch(/^loupe is outside the repo at /m);
  });

  it("is neither of two ledgers: every command that reads one refuses", async () => {
    const { root } = await installed();
    write(root, LEDGER, read(root, APP_LEDGER));
    commit(root, "two");
    const before = snapshot(root);
    for (const argv of [["check"], ["init", ...SINGLE_YES], ["doctor"], ["remove"], ["generate"]]) {
      const { code, text } = await cli(root, argv);
      expect(code, argv[0]).toBe(1);
      expect(text, argv[0]).toContain(TWO);
    }
    expect(snapshot(root)).toEqual(before);
    // A usage still prints.
    expect((await cli(root, ["init", "--help"])).code).toBe(0);
  });

  it("is an unusable ledger to the Result", async () => {
    const [root, twin] = [(await installed()).root, (await installed()).root];
    for (const at of [root, twin]) {
      write(at, LEDGER, "{}\n");
      commit(at, "two");
    }
    for (const command of ["check", "init", "doctor", "remove"] as const) {
      const { result } = await resultJson(command, root, [], twin);
      expect(result, command).toMatchObject({ outcome: "refused", reason: "unusable-ledger" });
    }
  });

  it("is named by each command's usage", async () => {
    const single = makeRepo({}, singleApp("npm"));
    const workspace = makeRepo({}, installable);
    for (const command of ["check", "init", "doctor", "generate", "remove", "locate"]) {
      const usage = (await cli(single, [command, "--help"])).text;
      expect(usage, command).not.toContain("packages/loupe");
      expect((await cli(workspace, [command, "--help"])).text, command).toContain("packages/loupe");
    }
  });
});

describe("loupe doctor in a single app", () => {
  const build = (files: Record<string, string>) => async (app: string) => {
    for (const [file, text] of Object.entries(files)) write(app, `.next/${file}`, text);
    return { code: 0, describe: "fake" };
  };
  const manifest = '{"[project]/node_modules/@danarocha/loupe/dist/mount.js":{"id":1}}';

  it("passes a build that names the mount by its path, and says it does", async () => {
    const { root } = await installed();
    const files = { "required-server-files.json": "{}", "server/app/page_client-reference-manifest.js": manifest };
    const { code, text } = await cli(root, ["doctor", "--build"], { build: build(files) });
    expect(code, text).toBe(0);
    expect(text).toContain('✓ No "@danarocha/loupe" in .next, except as the path of the mount, which draws nothing there');
  });

  it("fails one that names anything else of Loupe, in a file with the mount's path or not", async () => {
    const { root } = await installed();
    const files = {
      "required-server-files.json": "{}",
      "server/app/page.js": `${manifest};require("@danarocha/loupe/next")`,
      "server/app/other.js": "@danarocha/loupe/dist/runtime/index.js",
    };
    const { code, text } = await cli(root, ["doctor", "--build"], { build: build(files) });
    expect(code).toBe(1);
    expect(text).toContain('✗ "@danarocha/loupe" found in 2 files');
  });

  it("says when Loupe isn't installed, and when the folder's config file is gone", async () => {
    const { root } = await installed();
    rmSync(join(root, "node_modules/@danarocha"), { recursive: true });
    expect((await cli(root, ["doctor"])).text).toMatch(/✗ .*@danarocha\/loupe/);
    linkSingle(root);
    rmSync(join(root, "loupe/next.cjs"));
    const { code, text } = await cli(root, ["doctor"]);
    expect(code).toBe(1);
    expect(text).toContain("next.cjs");
  });
});

describe("loupe remove in a single app", () => {
  it("deletes the folder, reverts the touch points and runs the repo's install", async () => {
    const { root, start } = await installed({}, singleApp("pnpm"));
    let ran = 0;
    const { code, text } = await cli(root, ["remove"], { install: () => ((ran += 1), 0) });
    expect(code, text).toBe(0);
    expect(ran).toBe(1);
    expect(text).toContain("Product layer loupe/ (a folder in the app)");
    expect(text).toMatch(/package\.json: removed Loupe's devDependency\n/);
    expect(text).toContain("pnpm install");
    expect(text).toContain(`Loupe is removed, ${APP_LEDGER} included.`);
    expect(text).not.toMatch(/@repo\/loupe|packages\/loupe/);
    commit(root, "remove");
    expect(git(root, "diff", "--stat", start)).toBe("");
  });

  it("keeps a file a person put in the folder", async () => {
    const { root } = await installed();
    write(root, "loupe/notes.md", "mine\n");
    commit(root, "notes");
    const { text } = await cli(root, ["remove"], { install: () => 0 });
    expect(read(root, "loupe/notes.md")).toBe("mine\n");
    expect(text).toContain("notes.md");
  });

  it("takes out a wrapper whose config a person has edited since", async () => {
    const { root } = await installed();
    write(root, "next.config.ts", read(root, "next.config.ts").replace("/* config options here */", "reactStrictMode: true,"));
    commit(root, "edited");
    expect((await cli(root, ["remove"], { install: () => 0 })).code).toBe(0);
    expect(read(root, "next.config.ts")).toContain("reactStrictMode: true,");
    expect(read(root, "next.config.ts")).not.toMatch(/loupe/i);
  });

  it("cleans a JavaScript config a person wrapped by hand, and keeps the folder while one it can't clean still requires it", async () => {
    /** Installed with `file` as the config, edited by hand to `text`, then removed. */
    const removing = async (file: string, text: string) => {
      const root = committedRepo({ "next.config.ts": null, [file]: "module.exports = () => ({});\n" }, singleApp("npm"));
      await cli(root, ["init", ...SINGLE_YES]);
      write(root, file, text);
      expect((await cli(root, ["init", "--adopt", ...SINGLE_YES])).code).toBe(0);
      commit(root, "init");
      return { root, ...(await cli(root, ["remove"], { install: () => 0 })) };
    };
    for (const [file, text] of [
      ["next.config.mjs", 'import { withLoupe } from "./loupe/next.cjs";\n\nexport default withLoupe({});\n'],
      ["next.config.js", 'const { withLoupe } = require("./loupe/next.cjs");\n\nmodule.exports = withLoupe({});\n'],
    ] as const) {
      const clean = await removing(file, text);
      expect(clean.code, clean.text).toBe(0);
      expect(read(clean.root, file)).not.toMatch(/loupe/i);
      expect(existsSync(join(clean.root, "loupe"))).toBe(false);
    }

    const { root, code, text } = await removing("next.config.js", 'const loupe = require("./loupe/next.cjs");\nconst withLoupe = loupe.withLoupe;\n\nmodule.exports = withLoupe({});\n');
    expect(code).toBe(1);
    expect(text).toContain("remove the withLoupe import and unwrap the exported config: withLoupe(<your config>) becomes <your config>");
    expect(text).toContain("next.config.js still imports Loupe, so they stay and the app still builds.");
    expect(existsSync(join(root, "loupe/next.cjs"))).toBe(true);
    expect(JSON.parse(read(root, "package.json")).devDependencies).toHaveProperty("@danarocha/loupe");
  });

  it("says there is nothing to remove, by the place it would be", async () => {
    const { text } = await cli(committedRepo({}, singleApp("npm")), ["remove"]);
    expect(text).toContain(`Nothing to remove: there is no ${APP_LEDGER}, so loupe init hasn't run here.`);
  });
});
