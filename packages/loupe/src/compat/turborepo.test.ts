// Loupe in an npm workspace, on Turborepo's starter (ADR 0015): the check, `init`, `doctor` and `remove`, with what
// `npm install` leaves standing in for the install itself.

import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { loupe, resultJson } from "../json.fixture.js";
import { generateCommand } from "../layer-status.js";
import { howToApply } from "../proposal/types.js";
import { version } from "../version.js";
import { bump, cli, commit, committedRepo, type Files, git, LEDGER, snapshot } from "./repo.fixture.js";
import { linkHoisted, turborepo, turborepoRepo, turborepoStarterRepo } from "./turborepo.fixture.js";

const NPM_INSTALL = { argv: ["npm", "install"], cwd: "." };
const APP = ["--app", "apps/web"];
/** A "pnpm workspace" is what the check compares this one with. */
const PNPMS = /pnpm(?! workspace)/;
const YES = [...APP, "--accept-untested", "workspace,designSystem"];
const read = (root: string, file: string) => readFileSync(join(root, file), "utf8");
const json = (root: string, file: string) => JSON.parse(read(root, file));

/** The starter with Loupe installed, and `npm install` run after `init`; all committed. */
async function installed(): Promise<string> {
  const root = turborepo();
  const init = await cli(root, ["init", ...YES]);
  if (init.code !== 0) throw new Error(init.text);
  linkHoisted(root);
  commit(root, "init");
  return root;
}

describe("the check on Turborepo's starter, made with npm", () => {
  it("reads the npm workspace and the Next npm hoists, and refuses the starter for its design system alone", async () => {
    const root = turborepo({}, turborepoStarterRepo);
    const { code, text } = await cli(root, ["check", ...APP]);
    expect(code).toBe(1);
    expect(text).toMatch(/✓ Next\.js 16\.3\.8, App Router, Turbopack dev +supported/);
    expect(text).toMatch(/! npm workspace +not tested yet/);
    expect(text.match(/✗ .*/g)).toEqual([expect.stringMatching(/^✗ No workspace design system +not supported$/)]);
    expect(text).toContain(
      "apps/web has neither. It depends on @repo/ui, which holds .tsx files but has no components.json and no class-variance-authority dependency, so it doesn't count.",
    );
    expect(text).toContain(
      "Fix: add a components.json to @repo/ui, or class-variance-authority to its dependencies, and put its components in packages/ui/components or packages/ui/src/components. If that moves them, update its `exports` and any import the move breaks.",
    );
    expect(text).not.toContain("which Loupe needs too");
  });

  // The fix's words, followed: both ways it names, with the components moved where it says, and `exports` after them.
  it.each([
    ["a components.json", { "packages/ui/components.json": {} }, {}],
    ["class-variance-authority", {}, { dependencies: { "class-variance-authority": "^0.7.1", react: "19.2.8" } }],
  ])("takes the starter's package once it has %s and its components have moved to src/components", async (_what, files, manifest) => {
    const moved: Files = {
      "packages/ui/package.json": {
        ...(turborepoStarterRepo["packages/ui/package.json"] as object),
        ...manifest,
        exports: { "./*": "./src/components/*.tsx" },
      },
    };
    for (const name of ["button", "code"]) {
      const from = `packages/ui/src/${name}.tsx`;
      moved[from] = null;
      moved[`packages/ui/src/components/${name}.tsx`] = turborepoStarterRepo[from]!;
    }
    const root = turborepo({ ...files, ...moved }, turborepoStarterRepo);
    const { text } = await cli(root, ["check", ...APP]);
    expect(text).toContain("Design system @repo/ui (");
    expect(text).not.toContain("✗");
  });

  it("asks which app, then for one yes, once its design system is one Loupe can cover", async () => {
    const root = turborepo();
    const { code, text, questions } = await cli(root, ["check"], { answers: ["2", "yes"] });
    expect(code, text).toBe(0);
    expect(questions).toEqual(["Which app should Loupe cover? (1-2)", "Continue? (yes/no)"]);
    expect(text).toMatch(/! npm workspace +not tested yet/);
    expect(text).not.toContain("✗");
  });

  it("returns npm's install, with no step asking for it, and guards package-lock.json", async () => {
    const files: Files = {};
    const [root, twin] = [turborepo(files), turborepo(files)];
    for (const at of [root, twin]) writeFileSync(join(at, "package-lock.json"), '{ "changed": true }\n');
    const { result } = await resultJson("check", root, YES, twin);
    expect(result).toMatchObject({ outcome: "ok", installCommand: NPM_INSTALL, details: { uncommitted: ["package-lock.json", LEDGER] } });
    expect(result.next.map((step) => step.kind)).toEqual(["commit", "loupe"]);
  });

  it("guards npm-shrinkwrap.json where the repo has one", async () => {
    const root = turborepo({ "npm-shrinkwrap.json": "{}" });
    writeFileSync(join(root, "npm-shrinkwrap.json"), '{ "changed": true }\n');
    const { code, text } = await cli(root, ["init", ...YES]);
    expect(code).toBe(1);
    expect(text).toContain("npm-shrinkwrap.json");
    expect(text).not.toContain("package-lock.json");
  });

  it("names npm for a Next that isn't installed", async () => {
    const root = turborepo({ "node_modules/next/package.json": null });
    expect((await cli(root, ["check", ...APP])).text).toContain("Fix: run `npm install`.");
  });
});

describe("loupe init on it", () => {
  it("writes ranges npm takes, and says to run npm install", async () => {
    const root = turborepo();
    const { code, text } = await cli(root, ["init", ...YES]);
    expect(code, text).toBe(0);
    expect(text).toContain("Next: run npm install to link @repo/loupe. Loupe never writes the lockfile.");
    expect(text).not.toMatch(PNPMS);
    expect(json(root, "apps/web/package.json")).toMatchObject({
      dependencies: { "@repo/loupe": "*" },
      devDependencies: { "@danarocha/loupe": version },
    });
    expect(json(root, "packages/loupe/package.json").dependencies).toMatchObject({ "@repo/ui": "*", react: "19.2.8" });
    for (const file of ["apps/web/package.json", "packages/loupe/package.json"]) expect(read(root, file)).not.toContain("workspace:");
    expect(read(root, "apps/web/app/layout.tsx")).toContain("<LoupeMount");
    expect(read(root, "apps/web/next.config.js")).toBe(
      `import { withLoupe } from "@repo/loupe/next";\n${turborepoRepo["apps/web/next.config.js"]}`.replace("default nextConfig", "default withLoupe(nextConfig)"),
    );
    expect(json(root, "packages/loupe/adapt-list.json").designSystem).toEqual(["packages/ui"]);
    expect(git(root, "status", "--porcelain", "package-lock.json")).toBe("");
  });

  it("leaves a next.config.js that exports a function to a manual step, which --adopt records", async () => {
    const files: Files = { "apps/web/next.config.js": "export default () => ({});\n" };
    const [root, twin] = [turborepo(files), turborepo(files)];
    const { result, code } = await resultJson("init", root, YES, twin);
    expect(code).toBe(2);
    expect(result).toMatchObject({ outcome: "manual-step", installCommand: NPM_INSTALL });
    expect(result.next[0]).toEqual({ kind: "install", ...NPM_INSTALL });
    const edit = result.next.find((step) => step.kind === "edit");
    expect(edit).toMatchObject({ file: "apps/web/next.config.js" });

    writeFileSync(
      join(root, "apps/web/next.config.js"),
      'import { withLoupe } from "@repo/loupe/next";\n\nexport default withLoupe(() => ({}));\n',
    );
    const adopted = await cli(root, ["init", ...YES, "--adopt"]);
    expect(adopted.code, adopted.text).toBe(0);
    linkHoisted(root);
    commit(root);
    const doctor = await cli(root, ["doctor"]);
    expect(doctor.code, doctor.text).toBe(0);
  });
});

describe("loupe doctor on it", () => {
  it("finds the copy npm hoisted to the root healthy, and says where it is", async () => {
    const root = await installed();
    const { code, text } = await cli(root, ["doctor"]);
    expect(code, text).toBe(0);
    expect(text).toContain(`✓ Loupe ${version} in apps/web/package.json, the ledger, node_modules, this CLI`);
    expect(text).toContain("✓ packages/loupe resolves @danarocha/loupe, @repo/ui, next, react");
    expect(text).toContain("✓ apps/web resolves @danarocha/loupe, @repo/loupe");
  });

  it("says to run npm install before it was run", async () => {
    const root = await installed();
    for (const name of ["@danarocha/loupe", "@repo/loupe"]) rmSync(join(root, "node_modules", name), { recursive: true });
    const { text } = await cli(root, ["doctor"]);
    expect(text).toContain("apps/web/node_modules: missing");
    expect(text).toContain("apps/web can't resolve @danarocha/loupe, @repo/loupe");
    expect(text).toContain("Run npm install.");
    expect(text).not.toMatch(PNPMS);
  });

  it("reads the app's own copy during an upgrade, when the root keeps the layer's", async () => {
    const root = await installed();
    bump(root, "9.9.9");
    linkHoisted(root, { app: "9.9.9", layer: version });
    commit(root, "bump");
    const upgraded = await cli(root, ["init", ...YES], { version: "9.9.9" });
    expect(upgraded.code, upgraded.text).toBe(0);
    expect(upgraded.text).toContain("Next: run npm install so @repo/loupe resolves Loupe 9.9.9. Loupe never writes the lockfile.");
    expect(upgraded.text).toContain("\n  package-lock.json\n");
    commit(root, "upgrade");
    const before = await cli(root, ["doctor"], { version: "9.9.9" });
    expect(before.text).toContain("✓ Loupe 9.9.9 in apps/web/package.json, the ledger, apps/web/node_modules, this CLI");
    expect(before.text).toContain(`packages/loupe pins Loupe 9.9.9 in devDependencies, and resolves ${version}`);
    expect(before.text).toContain("Run npm install, then commit package-lock.json.");
    linkHoisted(root, { app: "9.9.9", layer: "9.9.9" });
    const after = await cli(root, ["doctor"], { version: "9.9.9" });
    expect(after.code, after.text).toBe(0);
  });
});

describe("loupe remove on it", () => {
  it("takes everything out and runs npm install", async () => {
    const root = turborepo();
    const start = git(root, "rev-parse", "HEAD").trim();
    expect((await cli(root, ["init", ...YES])).code).toBe(0);
    linkHoisted(root);
    commit(root, "init");
    let layerAtInstall: boolean | undefined;
    const { code, text } = await cli(root, ["remove"], {
      install: (at) => {
        layerAtInstall = existsSync(join(at, "packages/loupe/package.json"));
        return 0;
      },
    });
    expect(code, text).toBe(0);
    expect(text).toContain("Running npm install, which updates the lockfile…");
    expect(layerAtInstall).toBe(false);
    expect(existsSync(join(root, LEDGER))).toBe(false);
    commit(root, "remove");
    expect(git(root, "diff", "--stat", start)).toBe("");
  });
});

// An install outlives the check: a repo can come to say two package managers, or none, once Loupe is in it.
describe("a repo that no longer says which package manager installs it", () => {
  const SEVERAL =
    "The repo root has package-lock.json (npm) and yarn.lock (yarn), so Loupe can't tell which package manager installs it.";
  const stray = async () => {
    const root = await installed();
    writeFileSync(join(root, "yarn.lock"), "");
    commit(root, "a stray lockfile");
    return root;
  };

  it("is refused by init, which writes nothing, with no install command in the Result", async () => {
    const files = { "yarn.lock": "" };
    const [root, twin] = [turborepo(files), turborepo(files)];
    const before = snapshot(root);
    const { result, code, text } = await resultJson("init", root, YES, twin);
    expect(code).toBe(1);
    expect(result).toMatchObject({ outcome: "unsupported", next: [] });
    expect(result).not.toHaveProperty("installCommand");
    expect(text).toContain(SEVERAL);
    expect(snapshot(root)).toEqual(before);
  });

  it("is refused by an upgrade that would name an install, by the check and not with another's command", async () => {
    const root = await stray();
    const { code, text } = await cli(root, ["init", ...YES], { version: "9.9.9" });
    expect(code).toBe(1);
    expect(text).toContain(SEVERAL);
    expect(text).not.toMatch(/npm install/);
  });

  it("is what doctor reports, with no install step and no package manager's name in its advice", async () => {
    const root = await stray();
    rmSync(join(root, "node_modules/@repo/loupe"));
    const run = await loupe(root, ["doctor", "--json"]);
    const result = JSON.parse(run.out[0] ?? "");
    expect(result.outcome).toBe("needs-attention");
    expect(result).not.toHaveProperty("installCommand");
    expect(result.next.filter((step: { kind: string }) => step.kind === "install")).toEqual([]);
    expect(run.err.join("\n")).toContain(SEVERAL);
    expect(run.err.join("\n")).toContain("Run your package manager's install.");
    expect(run.err.join("\n")).not.toMatch(/npm install/);
  });

  it("stops remove before it changes anything, and goes on once it is fixed", async () => {
    const root = await stray();
    const twin = await stray();
    const before = snapshot(root);
    const { result, code, text } = await resultJson("remove", root, [], twin);
    expect(code).toBe(1);
    expect(result).toMatchObject({
      outcome: "needs-attention",
      next: [{ kind: "loupe", args: ["remove"] }],
      details: { reverted: [], deleted: [], install: null },
    });
    expect(text).toContain(`${SEVERAL} loupe remove ends with an install, so it stops here.`);
    expect(text).toContain("Fix: delete what the repo doesn't use,");
    expect(text).toContain("Nothing was written.");
    expect(snapshot(root)).toEqual(before);

    rmSync(join(root, "yarn.lock"));
    commit(root, "one lockfile");
    expect((await cli(root, ["remove"], { install: () => 0 })).code).toBe(0);
  });

  it("has a usage for remove that names none", async () => {
    const { text } = await cli(await stray(), ["remove", "--help"]);
    expect(text).toContain("followed by\nyour package manager's install.");
    expect(text).toContain("the install's included, to standard error");
  });

  it("runs the installed bin by its path in the commands the Toolbar shows, wherever it was installed", async () => {
    const root = await stray();
    const paths = { root, adaptList: join(root, "packages/loupe/adapt-list.json"), app: join(root, "apps/web") };
    // The file the package's own `bin` names, so a moved one fails here.
    const { bin: entry } = JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8")) as { bin: { loupe: string } };
    const bin = (at: string) => ({ [`${at}/node_modules/@danarocha/loupe/${entry.loupe}`]: "" });
    expect(generateCommand(paths)).toEqual({ text: "node node_modules/@danarocha/loupe/dist/bin.js generate", from: 'the app\'s folder "apps/web"' });
    const hoisted = committedRepo({ ...bin("."), "yarn.lock": "" }, turborepoRepo);
    expect(generateCommand({ root: hoisted, adaptList: join(hoisted, "packages/loupe/adapt-list.json"), app: join(hoisted, "apps/web") }).text).toBe(
      "node ../../node_modules/@danarocha/loupe/dist/bin.js generate",
    );
  });

  it("names no package manager in a Proposal's rules", () => {
    for (const install of [{ app: "apps/web", layer: "packages/loupe" }, null]) {
      const rules = howToApply(install, null);
      expect(rules).toContain(`Before editing, save this whole Proposal to a file, then run \`loupe locate "<file>"\` from ${install?.app ?? "the app folder Loupe is installed in"} (`);
      expect(rules).toContain("(with the repo's own package manager, adding `--out <dir>` when the Product layer isn't packages/loupe), with that file's absolute path");
      expect(rules).not.toContain("npm");
    }
  });
});
