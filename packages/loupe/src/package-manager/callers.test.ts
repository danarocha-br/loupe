// Every command and sentence that names a package manager comes from the Package manager (ADR 0015). pnpm's words
// are held by the tests of what each command prints. This one puts a second, made-up adapter behind a repo that
// declares it, so anything still spelled "pnpm" by hand shows up.

import { chmodSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { afterAll, afterEach, describe, expect, it, vi } from "vitest";
import {
  bump,
  cli,
  commit,
  committedRepo,
  editLedger,
  type Files,
  installable,
  installedRepo,
  link,
  makeRepo,
} from "../compat/repo.fixture.js";
import { generateCommand } from "../layer-status.js";
import { howToApply } from "../proposal/types.js";
import { loupe } from "../json.fixture.js";
import { readProjectContext } from "../toolbar/project-server.js";
import type { PackageManager } from "./package-manager.js";

vi.mock("./package-manager.js", async (original) => {
  const real = await original<typeof import("./package-manager.js")>();
  const npm: PackageManager = {
    name: "npm",
    lockfile: "package-lock.json",
    install: ({ rewritesLockfile = false } = {}) => ({ argv: ["npm", "install", ...(rewritesLockfile ? ["--rewrite"] : [])], cwd: "." }),
    runBin: (app, bin, args) => ({ argv: ["npm", "exec", "-w", app, "--", bin, ...args], cwd: "." }),
    runRelease: (name, version, args) => ({ argv: ["npx", `${name}@${version}`, ...args], cwd: "." }),
    workspaceRange: () => "*",
  };
  return { ...real, packageManagerFor: (detected: Parameters<typeof real.packageManagerFor>[0]) => (detected.name === "npm" ? npm : real.packageManagerFor(detected)) };
});
// The guard reads Next's request, which there is none of here.
vi.mock("../toolbar/server-guard.js", () => ({ refusal: async () => null }));

/** pnpm's words. A "pnpm workspace" is what Loupe supports, whatever runs the install, so it isn't one of them. */
const PNPMS = /pnpm (install|exec|dlx|-C)\b|pnpm-lock\.yaml|Fix pnpm/;

// The workspace Loupe installs into, in a repo that says it uses npm.
const npmRepo: Files = {
  "package.json": { name: "root", private: true, packageManager: "npm@11.6.0" },
  "pnpm-lock.yaml": null,
  "package-lock.json": "{}\n",
};

const temps: string[] = [];
afterAll(() => {
  for (const dir of temps) rmSync(dir, { recursive: true, force: true });
});
afterEach(() => {
  vi.unstubAllEnvs();
});

const installed = () => installedRepo({ files: npmRepo });

describe("a second package manager, behind the same interface", () => {
  it("is what init links with and reports as its install step", async () => {
    const run = await cli(committedRepo(npmRepo), ["init"]);
    expect(run.code, run.text).toBe(0);
    expect(run.text).toContain("Next: run npm install to link @repo/loupe.");
    expect(run.text).not.toMatch(PNPMS);

    const json = await loupe(committedRepo(npmRepo), ["init", "--json"]);
    expect(JSON.parse(json.out[0] ?? "").next).toContainEqual({ kind: "install", argv: ["npm", "install", "--rewrite"], cwd: "." });
  });

  it("is what init asks an upgrade to be installed with, before the check and after it", async () => {
    const { root } = await installed();
    const refused = await cli(root, ["init"], { version: "9.9.9" });
    expect(refused.text).toContain("To upgrade, set it to 9.9.9, run npm install, commit, then rerun loupe init.");
    expect(refused.text).not.toMatch(PNPMS);

    bump(root, "9.9.9");
    commit(root);
    const upgraded = await cli(root, ["init"], { version: "9.9.9" });
    expect(upgraded.text).toContain("Next: run npm install so @repo/loupe resolves Loupe 9.9.9, then commit package-lock.json.");
    expect(upgraded.text).not.toMatch(PNPMS);
  });

  it("names the lockfile init and remove guard", async () => {
    const changed = (root: string) => writeFileSync(join(root, "package-lock.json"), '{ "lockfileVersion": 3 }\n');
    const before = committedRepo(npmRepo);
    changed(before);
    const init = await cli(before, ["init"]);
    expect(init.code).toBe(1);
    expect(init.text).toContain("package-lock.json");

    const { root } = await installed();
    changed(root);
    const remove = await cli(root, ["remove"]);
    expect(remove.code).toBe(1);
    expect(remove.text).toContain("package-lock.json");
  });

  it("is what doctor tells a person to run", async () => {
    const { root } = await installed();
    const bare = await cli(root, ["doctor"]);
    expect(bare.text).toContain("Run npm install.");
    expect(bare.text).toContain("run npm install, and run the CLI from that copy.");
    expect(bare.text).not.toMatch(PNPMS);

    link(root, { app: "9.9.9", layer: "0.0.1" });
    const stale = await cli(root, ["doctor"], { version: "9.9.9" });
    expect(stale.text).toContain("Run npm install, then commit package-lock.json.");
    expect(stale.text).not.toMatch(PNPMS);

    // The `loupe` commands it prints are run by the same one.
    rmSync(join(root, "packages/loupe/adapt-list.json"));
    const missing = await cli(root, ["doctor"]);
    expect(missing.text).toContain("npm exec -w apps/web -- loupe generate");
    expect(missing.text).not.toMatch(PNPMS);
  });

  it("is what the check says to install a missing Next with", async () => {
    const root = committedRepo({ ...npmRepo, "apps/web/node_modules/next/package.json": null });
    const run = await cli(root, ["check"]);
    expect(run.text).toContain("run `npm install`.");
    expect(run.text).not.toMatch(PNPMS);
  });

  it("is what remove runs, rewriting the lockfile, and names when the install fails", async () => {
    const { root } = await installed();
    commit(root);
    // `remove` spawns the install itself: a stand-in `npm` on the PATH says how it was run, and fails.
    const bin = mkdtempSync(join(tmpdir(), "loupe-npm-"));
    temps.push(bin);
    writeFileSync(join(bin, "npm"), `#!/bin/sh\necho "$PWD: $*" > "${join(bin, "ran")}"\nexit 3\n`);
    chmodSync(join(bin, "npm"), 0o755);
    vi.stubEnv("PATH", `${bin}${delimiter}${process.env.PATH}`);

    const run = await cli(root, ["remove"]);
    expect(run.code, run.text).toBe(1);
    expect(readFileSync(join(bin, "ran"), "utf8")).toBe(`${realpathSync(root)}: install --rewrite\n`);
    expect(run.text).toContain("Running npm install, which updates the lockfile…");
    expect(run.text).toMatch(/npm install exited with 3, so .* the Loupe dependencies\. Fix npm, then rerun loupe remove\./);
    expect(run.text).not.toMatch(PNPMS);
  });

  it("is what remove's usage names, and how it says to finish a hand removal", async () => {
    const { root } = await installed();
    const usage = await cli(root, ["remove", "--help"]);
    expect(usage.text).toContain("followed by\nnpm install.");
    expect(usage.text).toContain("npm install's included, to standard error");
    expect(usage.text).not.toMatch(PNPMS);

    // A hash that isn't the file's: `remove` then leaves the edit for a person.
    editLedger(root, (ledger) => {
      for (const entry of ledger.touchPoints) if (entry.id === "package-json") entry.sha256 = "0".repeat(64);
    });
    commit(root);
    const run = await cli(root, ["remove"], { install: () => 0 });
    expect(run.text).toContain('from "devDependencies", then run npm install; then rerun loupe remove.');
    expect(run.text).not.toMatch(PNPMS);
  });

  it("is what the commands the Toolbar shows are run by", async () => {
    const root = makeRepo(npmRepo, installable);
    const adaptList = join(root, "packages/loupe/adapt-list.json");
    expect(generateCommand({ root, adaptList, app: join(root, "apps/web") })).toBe("npm exec -w apps/web -- loupe generate");

    vi.stubEnv("LOUPE_ROOT", root);
    const { packageManager } = await readProjectContext();
    expect(packageManager).toBe("npm");
    const install = { app: "apps/web", layer: "packages/loupe" };
    expect(howToApply(install, packageManager)).toContain("run `npm exec -w apps/web -- loupe locate` with this whole Proposal");
    expect(howToApply(null, packageManager)).toContain("`npm exec -w <app> -- loupe locate < file`");
  });
});
