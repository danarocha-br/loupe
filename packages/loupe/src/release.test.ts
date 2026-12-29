// What a release is held to (`release.ts`), and the two workflows that ask it: `publish.yml`, which publishes to npm,
// and `pin.yml`. No test publishes anything or asks GitHub or npm: each answer is written here.

import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
import { commitProblems, ENVIRONMENT, packageProblems, packageSummary, packedFiles, pinProblems, REQUIRED_JOBS } from "../release.js";
import { posix, readLf } from "../test/any-system.mjs";

const pkg = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const scratch = mkdtempSync(path.join(tmpdir(), "loupe-release-"));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

const COMMIT = "a".repeat(40);
const NAME = "@danarocha/loupe";

/** A `fetch` that answers from `answers`, by the end of the URL's path. A number is a status with no body. */
function answering(answers: Record<string, unknown>) {
  const asked: string[] = [];
  const fetch = async (url: string) => {
    asked.push(url);
    const key = Object.keys(answers).find((end) => new URL(url).pathname.endsWith(end));
    const answer = key === undefined ? 404 : answers[key];
    const status = typeof answer === "number" ? answer : 200;
    return { ok: status === 200, status, json: async () => answer };
  };
  return { asked, fetch };
}

const npmHas = (...versions: string[]) => ({
  versions: Object.fromEntries(versions.map((version) => [version, {}])),
  time: Object.fromEntries(versions.map((version) => [version, "2026-12-28T00:00:00.000Z"])),
});
const passed = REQUIRED_JOBS.map((name) => ({ name, status: "completed", conclusion: "success" }));
const reviewed = { protection_rules: [{ type: "required_reviewers", reviewers: [{ type: "User" }] }] };

/** GitHub and npm as they are when a commit can be published, and what a test changes in them. */
const ready = {
  "/actions/workflows/ci.yml/runs": { workflow_runs: [{ id: 7, run_number: 7 }] },
  "/actions/runs/7/jobs": { jobs: passed },
  "/environments/npm": reviewed,
  "/@danarocha%2floupe": npmHas("0.2.2"),
};
function problems(answers: Record<string, unknown> = {}, options: { named?: string; running?: string; version?: string } = {}) {
  const { fetch } = answering({ ...ready, ...answers });
  return commitProblems({ named: COMMIT, running: COMMIT, repository: "o/r", token: "t", name: NAME, version: "0.3.0", fetch, ...options });
}

describe("the commit to publish", () => {
  it("can be published when ci passed on it, a reviewer has to approve, and npm doesn't have its version", async () => {
    expect(await problems()).toEqual([]);
  });

  it.each(["", "main", "abc1234", COMMIT.toUpperCase(), `${COMMIT}\n`, `${COMMIT} `, `$(id)`, `../${COMMIT}`])("is refused as %j, before anything is asked", async (named) => {
    const { asked, fetch } = answering(ready);
    const found = await commitProblems({ named, running: named, repository: "o/r", token: "t", name: NAME, version: "0.3.0", fetch });
    expect(found).toEqual([expect.stringContaining("full SHA")]);
    expect(asked).toEqual([]);
  });

  it("is refused when the run is on another commit, which npm's provenance would name", async () => {
    expect(await problems({}, { running: "b".repeat(40) })).toEqual([expect.stringContaining(`This run is on ${"b".repeat(40)}`)]);
  });

  it("is refused when ci never ran on it in a pull request", async () => {
    expect(await problems({ "/actions/workflows/ci.yml/runs": { workflow_runs: [] } })).toEqual([expect.stringContaining("ci has not run")]);
  });

  it("asks for the pull request's runs on that commit, not the push's", async () => {
    const { asked, fetch } = answering(ready);
    await commitProblems({ named: COMMIT, running: COMMIT, repository: "o/r", token: "t", name: NAME, version: "0.3.0", fetch });
    const runs = new URL(asked.find((url) => url.includes("/ci.yml/runs"))!);
    expect(runs.pathname).toBe("/repos/o/r/actions/workflows/ci.yml/runs");
    expect(Object.fromEntries(runs.searchParams)).toMatchObject({ event: "pull_request", head_sha: COMMIT });
  });

  it.each([
    ["failed", [{ name: "verify", status: "completed", conclusion: "failure" }, passed[1]], "verify has not passed", "failure"],
    ["was skipped", [passed[0], { name: "visual", status: "completed", conclusion: "skipped" }], "visual has not passed", "skipped"],
    ["is still running", [passed[0], { name: "visual", status: "in_progress", conclusion: null }], "visual has not passed", "in_progress"],
    ["is missing", [passed[0]], "visual has not passed", "it did not run"],
  ])("is refused when a required job %s", async (_, jobs, job, why) => {
    const found = await problems({ "/actions/runs/7/jobs": { jobs } });
    expect(found).toEqual([expect.stringContaining(job)]);
    expect(found[0]).toContain(why);
  });

  it("goes by the newest run, whatever the order GitHub lists them in", async () => {
    const answers = {
      "/actions/workflows/ci.yml/runs": { workflow_runs: [{ id: 7, run_number: 7 }, { id: 8, run_number: 8 }] },
      "/actions/runs/8/jobs": { jobs: [{ name: "verify", status: "completed", conclusion: "failure" }, passed[1]] },
    };
    expect(await problems(answers)).toEqual([expect.stringContaining("verify has not passed")]);
  });

  it.each([
    ["doesn't exist, so GitHub would create it with no rules", 404],
    ["has no rules", { protection_rules: [] }],
    ["only waits", { protection_rules: [{ type: "wait_timer" }] }],
    ["asks for a reviewer and names none", { protection_rules: [{ type: "required_reviewers", reviewers: [] }] }],
  ])("is refused when the environment %s", async (_, environment) => {
    expect(await problems({ "/environments/npm": environment })).toEqual([expect.stringContaining("no required reviewer")]);
  });

  it("is refused when npm has its version", async () => {
    expect(await problems({ "/@danarocha%2floupe": npmHas("0.2.2", "0.3.0") })).toEqual([expect.stringContaining("npm already has")]);
  });

  it("is refused when npm had its version and it was unpublished, since npm never takes it again", async () => {
    expect(await problems({ "/@danarocha%2floupe": { ...npmHas("0.3.0"), versions: {} } })).toEqual([expect.stringContaining("npm already has")]);
  });

  it("is refused at a prerelease, which would take npm's latest", async () => {
    expect(await problems({}, { version: "0.3.0-beta.1" })).toEqual([expect.stringContaining("not a plain release")]);
  });

  it.each(["/actions/workflows/ci.yml/runs", "/environments/npm", "/@danarocha%2floupe"])("stops with an error when %s can't be read", async (end) => {
    await expect(problems({ [end]: 503 })).rejects.toThrow("503");
  });

  it("names every problem at once", async () => {
    expect(await problems({ "/actions/workflows/ci.yml/runs": { workflow_runs: [] }, "/environments/npm": 404, "/@danarocha%2floupe": npmHas("0.3.0") })).toHaveLength(3);
  });
});

const manifest = {
  name: NAME,
  version: "0.3.0",
  exports: { "./next": { types: "./dist/next.d.cts", default: "./dist/next.cjs" }, "./result.schema.json": "./result.schema.json" },
  bin: { loupe: "dist/bin.js" },
  files: ["dist", "result.schema.json"],
  scripts: { prepack: "pnpm run build" },
  dependencies: { "magic-string": "^0.30.21", typescript: "npm:@typescript/typescript6@6.0.2" },
  peerDependencies: { react: "^19.0.0 || ^20" },
};
const contents: Record<string, string | null> = {
  "README.md": "# Loupe\n",
  LICENSE: "MIT\n",
  "result.schema.json": "{}\n",
  "dist/bin.js": "#!/usr/bin/env node\n",
  "dist/next.cjs": "",
  "dist/next.d.cts": "",
};

let packages = 0;
/** A tarball as npm packs one, of a package with `changes` made to it (`null` leaves a file out), and its `package.json`. */
function tarballOf(changes: Record<string, string | null> = {}, manifestChanges: object = {}) {
  const dir = path.join(scratch, String(packages++));
  const packageJson = JSON.stringify({ ...manifest, ...manifestChanges }, null, 2);
  for (const [file, text] of Object.entries({ "package.json": packageJson, ...contents, ...changes })) {
    if (text === null) continue;
    mkdirSync(path.dirname(path.join(dir, "package", file)), { recursive: true });
    writeFileSync(path.join(dir, "package", file), text);
  }
  const files = readdirSync(path.join(dir, "package"), { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => posix(path.relative(dir, path.join(entry.parentPath, entry.name))));
  execFileSync("tar", ["-czf", "loupe.tgz", ...files], { cwd: dir });
  return { tarball: path.join(dir, "loupe.tgz"), packageJson };
}
const problemsOf = (...changes: Parameters<typeof tarballOf>) => {
  const { tarball, packageJson } = tarballOf(...changes);
  return packageProblems(tarball, packageJson);
};

describe("the packed package", () => {
  it("passes when it holds what its package.json describes", () => {
    expect(problemsOf()).toEqual([]);
  });

  it("is refused when its package.json isn't the commit's", () => {
    const { tarball } = tarballOf();
    expect(packageProblems(tarball, JSON.stringify({ ...manifest, version: "0.3.1" }))).toEqual([expect.stringContaining("not the commit's")]);
  });

  it.each([".env", "src/index.ts", "distant/file.js", "result.schema.json.bak"])("is refused with %s, which package.json doesn't list", (file) => {
    expect(problemsOf({ [file]: "" })).toEqual([expect.stringContaining(file)]);
  });

  it.each([
    ["the README", "README.md", "README.md"],
    ["the licence", "LICENSE", "LICENSE"],
    ["a file exports names", "dist/next.d.cts", "exports names"],
    ["the bin", "dist/bin.js", 'The bin "loupe"'],
  ])("is refused without %s", (_, file, why) => {
    expect(problemsOf({ [file]: null })).toEqual([expect.stringContaining(why)]);
  });

  it("is refused when the bin doesn't start with Node's shebang", () => {
    expect(problemsOf({ "dist/bin.js": "import './cli.js';\n" })).toEqual([expect.stringContaining("shebang")]);
  });

  it.each(["workspace:*", "workspace:^1.0.0", "catalog:", "file:../ui", "link:../ui", "github:o/r", "o/r", "git+https://github.com/o/r.git", "https://example.com/a.tgz", "npm:a@file:../ui"])(
    "is refused with a dependency at %s",
    (range) => {
      const fields = ["dependencies", "devDependencies", "optionalDependencies", "peerDependencies"];
      const everywhere = Object.fromEntries(fields.map((field) => [field, { a: range }]));
      expect(problemsOf({}, everywhere)).toEqual(fields.map((field) => expect.stringContaining(`${field} has a at ${range}`)));
    },
  );

  it.each(["preinstall", "install", "postinstall"])("is refused with a %s script", (script) => {
    expect(problemsOf({}, { scripts: { [script]: "node x.js" } })).toEqual([expect.stringContaining(script)]);
  });

  it("is summed up for the reviewer with the commit, the file count and the hashes npm shows", () => {
    const { tarball } = tarballOf();
    const summary = packageSummary(tarball, manifest, COMMIT);
    expect(packedFiles(tarball)).toHaveLength(7);
    expect(summary).toContain("## @danarocha/loupe 0.3.0");
    expect(summary).toContain(COMMIT);
    expect(summary).toContain("| Files | 7 |");
    expect(summary).toMatch(/shasum \| `[0-9a-f]{40}`/);
    expect(summary).toMatch(/integrity \| `sha512-[\w+/]{86}==`/);
  });
});

describe("the plugin's pin", () => {
  it("passes once npm has the release", async () => {
    expect(await pinProblems(NAME, "0.2.2", answering(ready).fetch)).toEqual([]);
  });

  it("is refused before that", async () => {
    expect(await pinProblems(NAME, "0.3.0", answering(ready).fetch)).toEqual([expect.stringContaining("Publish it")]);
  });

  it("is refused at a version that was unpublished, which npm has a date for and nobody can install", async () => {
    const { fetch } = answering({ "/@danarocha%2floupe": { ...npmHas("0.3.0"), versions: {} } });
    expect(await pinProblems(NAME, "0.3.0", fetch)).toHaveLength(1);
  });
});

// Read as text, since the repo has no YAML parser. The files are the repo's own, so their indentation is known.
describe("the workflows", () => {
  const workflow = (name: string) => readLf(path.resolve(pkg, "../../.github/workflows", name)).replace(/^\s*#.*\n/gm, "");
  /** The lines under `key`, a key at `indent` spaces, up to the next one at that depth. */
  const under = (text: string, key: string, indent = 0) => {
    const pad = " ".repeat(indent);
    const found = new RegExp(`^${pad}${key}:.*\\n((?:${pad} .*\\n|\\n)*)`, "m").exec(text);
    if (!found) throw new Error(`no ${key}`);
    return found[1]!;
  };
  const keys = (text: string, indent: number) => [...text.matchAll(new RegExp(`^ {${indent}}([\\w-]+):`, "gm"))].map((match) => match[1]);
  const publish = workflow("publish.yml");
  const jobs = under(publish, "jobs");

  it.each(["publish.yml", "pin.yml"])("%s pins every action to a commit and restores no cache", (name) => {
    const uses = [...workflow(name).matchAll(/uses: (.*)$/gm)].map((match) => match[1]);
    expect(uses.length).toBeGreaterThan(0);
    for (const action of uses) expect(action).toMatch(/^[\w-]+\/[\w-]+@[0-9a-f]{40} # v\d+\.\d+\.\d+$/);
    expect(workflow(name)).not.toMatch(/^\s+cache: |actions\/cache/m);
    expect(workflow(name).match(/package-manager-cache: false/g)).toHaveLength(uses.filter((action) => action!.startsWith("actions/setup-node@")).length);
  });

  it.each(["publish.yml", "pin.yml"])("%s puts no expression in a shell script", (name) => {
    // An expression is a value of its own (an `env`, an output, an input of an action), never part of a `run`.
    for (const line of workflow(name).split("\n").filter((line) => line.includes("${{"))) {
      expect(line).toMatch(/^\s+(?!run:)[\w-]+: \$\{\{ [\w.]+ \}\}(?:\/(?:loupe\.tgz|package))?$/);
    }
  });

  it("publish.yml starts by hand alone", () => {
    expect(keys(under(publish, "on"), 2)).toEqual(["workflow_dispatch"]);
  });

  it("publish.yml gives nothing by default, and id-token to the job that publishes alone", () => {
    expect(publish).toMatch(/^permissions: \{\}$/m);
    expect(keys(jobs, 2)).toEqual(["pack", "publish"]);
    expect(under(under(jobs, "pack", 2), "permissions", 4).trim().split(/\n\s*/)).toEqual(["actions: read", "contents: read"]);
    expect(under(under(jobs, "publish", 2), "permissions", 4).trim().split(/\n\s*/)).toEqual(["id-token: write"]);
  });

  it("publish.yml publishes behind the environment whose reviewer it checks, and runs no code of the repo's there", () => {
    const job = under(jobs, "publish", 2);
    expect(job).toContain(`environment: ${ENVIRONMENT}\n`);
    expect(job).toContain("needs: pack\n");
    expect(job).not.toMatch(/checkout|pnpm|release\.ts|npm (?:ci|install|exec)/);
    expect(publish.match(/npm publish/g)).toHaveLength(1);
    expect(job).toContain("run: npm publish ./release.tgz --provenance");
  });

  it("publish.yml takes the checked tarball alone out of the artifact, and nothing beside it that would configure npm", () => {
    const job = under(jobs, "publish", 2);
    const steps = ["skip-decompress: true", 'unzip -p "$RUNNER_TEMP"/package/* loupe.tgz > release.tgz', "sha512sum --check --strict", "npm publish ./release.tgz"];
    const places = steps.map((step) => job.indexOf(step));
    expect(places).not.toContain(-1);
    expect(places).toEqual([...places].sort((a, b) => a - b));
    expect(job).toContain("path: ${{ runner.temp }}/package\n");
  });

  it("publish.yml checks the commit before it installs or runs anything of a dependency's", () => {
    const pack = under(jobs, "pack", 2);
    expect(pack.indexOf("release.ts commit")).toBeGreaterThan(0);
    expect(pack.indexOf("release.ts commit")).toBeLessThan(pack.indexOf("pnpm install --frozen-lockfile"));
  });

  it("ci.yml has the jobs a commit is held to", () => {
    expect(keys(under(workflow("ci.yml"), "jobs"), 2)).toEqual(expect.arrayContaining(REQUIRED_JOBS));
  });
});
