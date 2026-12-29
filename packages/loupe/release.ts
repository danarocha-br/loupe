// What a release is held to, before npm has it and after (`plugins/loupe/README.md`, Releasing):
// - `commit`: the commit `.github/workflows/publish.yml` is asked to publish. It is the one the run is on, `ci`
//   passed on it, a reviewer has to approve the publish, and npm doesn't have its version.
// - `package <tarball>`: the tarball that workflow packed, and later publishes as it is.
// - `pin`: the Loupe release the plugin pins is on npm (`.github/workflows/pin.yml`).
//
// `node --experimental-strip-types packages/loupe/release.ts <command>`. `commit` runs before anything is installed, so
// this imports Node's own modules, and the plugin's pin for `pin`. Each command prints the problems it finds and exits 1,
// or says what it checked.

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(fileURLToPath(import.meta.url));

/** The jobs of `.github/workflows/ci.yml` that have to pass on a commit before it is published. */
export const REQUIRED_JOBS = ["verify", "visual"];
/** The GitHub environment the publish waits in, which npm's trusted publisher names too. */
export const ENVIRONMENT = "npm";
/** What npm packs whatever `files` says. */
const ALWAYS_PACKED = ["package.json", "README.md", "LICENSE"];

type Fetch = (url: string, init?: { headers: Record<string, string> }) => Promise<Pick<Response, "ok" | "status" | "json">>;

interface Manifest {
  name: string;
  version: string;
  bin: Record<string, string>;
  exports: Record<string, unknown>;
  files: string[];
  scripts?: Record<string, string>;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  optionalDependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
}

interface Run {
  id: number;
  run_number: number;
}
interface Job {
  name: string;
  status: string;
  conclusion: string | null;
}
interface Environment {
  protection_rules?: { type: string; reviewers?: unknown[] }[];
}

/** Whether npm has `name` at `version` to install, and whether it ever had it: an unpublished version is never taken again. */
export async function onNpm(name: string, version: string, fetch: Fetch): Promise<{ now: boolean; ever: boolean }> {
  const response = await fetch(`https://registry.npmjs.org/${name.replace("/", "%2f")}`);
  if (!response.ok) throw new Error(`npm answered ${response.status} for ${name}`);
  const { versions, time } = (await response.json()) as { versions: Record<string, unknown>; time: Record<string, string> };
  const now = Object.hasOwn(versions, version);
  return { now, ever: now || Object.hasOwn(time, version) };
}

/** Why `named`, the commit the workflow was asked to publish, can't be published. Empty when it can. */
export async function commitProblems(options: {
  named: string;
  /** The commit the workflow runs on, which is what npm's provenance names as the source. */
  running: string;
  repository: string;
  token: string;
  name: string;
  version: string;
  fetch: Fetch;
}): Promise<string[]> {
  const { named, running, repository, token, name, version, fetch } = options;
  if (!/^[0-9a-f]{40}$/.test(named)) return ["The commit to publish has to be a full SHA: 40 characters, 0-9 and a-f."];
  if (named !== running) {
    return [`This run is on ${running}, not on ${named}. Run the workflow on the branch whose last commit is the one to publish.`];
  }
  const github = async (path: string): Promise<unknown> => {
    const response = await fetch(`https://api.github.com/repos/${repository}/${path}`, {
      headers: { accept: "application/vnd.github+json", authorization: `Bearer ${token}`, "x-github-api-version": "2022-11-28" },
    });
    if (response.status === 404) return undefined;
    if (!response.ok) throw new Error(`GitHub answered ${response.status} for ${path}`);
    return response.json();
  };

  const problems: string[] = [];

  // `visual` runs on a pull request alone, so the run on a push to main is never the one to go by.
  const runs = (await github(`actions/workflows/ci.yml/runs?event=pull_request&head_sha=${named}&per_page=100`)) as { workflow_runs: Run[] } | undefined;
  const newest = runs?.workflow_runs.reduce<Run | undefined>((a, b) => (a && a.run_number > b.run_number ? a : b), undefined);
  if (!newest) {
    problems.push(`ci has not run on ${named} in a pull request.`);
  } else {
    const { jobs } = (await github(`actions/runs/${newest.id}/jobs?filter=latest&per_page=100`)) as { jobs: Job[] };
    for (const required of REQUIRED_JOBS) {
      const job = jobs.find((candidate) => candidate.name === required);
      if (job?.conclusion !== "success") problems.push(`${required} has not passed on ${named}: ${job ? (job.conclusion ?? job.status) : "it did not run"}.`);
    }
  }

  // GitHub creates an environment a job names and the repository doesn't have, with no rules: nobody would be asked.
  const environment = (await github(`environments/${ENVIRONMENT}`)) as Environment | undefined;
  if (!environment?.protection_rules?.some((rule) => rule.type === "required_reviewers" && rule.reviewers?.length)) {
    problems.push(`The GitHub environment "${ENVIRONMENT}" has no required reviewer, so nobody would approve the publish.`);
  }

  if (!/^\d+\.\d+\.\d+$/.test(version)) {
    problems.push(`${version} is not a plain release. The workflow publishes to npm's "latest", which a prerelease must not take.`);
  } else if ((await onNpm(name, version, fetch)).ever) {
    problems.push(`npm already has ${name}@${version}, or had it.`);
  }
  return problems;
}

/** Every path an `exports` value names, whatever its conditions. */
function targets(value: unknown): string[] {
  if (typeof value === "string") return [value];
  return value && typeof value === "object" ? Object.values(value).flatMap(targets) : [];
}

/** Whether a dependency's range is one the npm registry resolves: no `workspace:`, `file:`, `catalog:`, URL or git repository. */
function fromRegistry(range: string): boolean {
  return !/[:/]/.test(range.replace(/^npm:(?:@[^/@]+\/)?[^/@]+@/, ""));
}

const tar = (...args: string[]) => execFileSync("tar", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });

/** The files in an npm tarball, relative to the package. */
export function packedFiles(tarball: string): string[] {
  return tar("-tzf", tarball)
    .split(/\r?\n/)
    .filter(Boolean)
    .map((entry) => entry.replace(/^package\//, ""));
}

/** Why `tarball` isn't the package that `packageJson`, the commit's own, describes. Empty when it is. */
export function packageProblems(tarball: string, packageJson: string): string[] {
  const files = packedFiles(tarball);
  if (!files.includes("package.json")) return ["It has no package.json."];
  // npm packs `package.json` as it is, so any difference was made after the checkout.
  if (tar("-xzOf", tarball, "package/package.json") !== packageJson) return ["Its package.json is not the commit's."];

  const problems: string[] = [];
  const manifest = JSON.parse(packageJson) as Manifest;

  const allowed = [...ALWAYS_PACKED, ...manifest.files];
  for (const file of files) {
    if (!allowed.some((entry) => file === entry || file.startsWith(`${entry}/`))) problems.push(`It has a file package.json doesn't list: ${file}`);
  }
  for (const file of ALWAYS_PACKED) if (!files.includes(file)) problems.push(`It has no ${file}.`);
  for (const target of targets(manifest.exports)) {
    if (!files.includes(target.replace(/^\.\//, ""))) problems.push(`exports names ${target}, which it doesn't have.`);
  }
  for (const [command, target] of Object.entries(manifest.bin)) {
    const file = target.replace(/^\.\//, "");
    if (!files.includes(file)) problems.push(`The bin "${command}" is ${target}, which it doesn't have.`);
    else if (!tar("-xzOf", tarball, `package/${file}`).startsWith("#!/usr/bin/env node\n")) problems.push(`The bin "${command}" doesn't start with Node's shebang.`);
  }

  for (const field of ["dependencies", "devDependencies", "optionalDependencies", "peerDependencies"] as const) {
    for (const [name, range] of Object.entries(manifest[field] ?? {})) {
      if (!fromRegistry(range)) problems.push(`${field} has ${name} at ${range}, which npm can't resolve.`);
    }
  }
  for (const script of ["preinstall", "install", "postinstall"]) {
    if (manifest.scripts?.[script]) problems.push(`It has a ${script} script, which would run in every product that installs it.`);
  }
  return problems;
}

/** What the reviewer reads before approving, in Markdown. npm shows the same shasum and integrity once it is published. */
export function packageSummary(tarball: string, manifest: Pick<Manifest, "name" | "version" | "dependencies">, commit: string): string {
  const bytes = readFileSync(tarball);
  const hash = (algorithm: string, encoding: "hex" | "base64") => createHash(algorithm).update(bytes).digest(encoding);
  return [
    `## ${manifest.name} ${manifest.version}`,
    "",
    "| | |",
    "| -- | -- |",
    `| Commit | \`${commit}\` |`,
    `| Files | ${packedFiles(tarball).length} |`,
    `| shasum | \`${hash("sha1", "hex")}\` |`,
    `| integrity | \`sha512-${hash("sha512", "base64")}\` |`,
    `| dependencies | ${Object.entries(manifest.dependencies ?? {}).map(([name, range]) => `\`${name}\` ${range}`).join(", ")} |`,
    "",
  ].join("\n");
}

/** Why the plugin can't be merged with this pin. Empty when npm has the release it pins. */
export async function pinProblems(name: string, version: string, fetch: Fetch): Promise<string[]> {
  if ((await onNpm(name, version, fetch)).now) return [];
  return [`npm doesn't have ${name}@${version}, which the plugin pins. Publish it, then run this check again: merged before that, every install fails.`];
}

async function main(command: string | undefined, argument: string | undefined): Promise<string[]> {
  const packageJson = readFileSync(join(root, "package.json"), "utf8");
  const manifest = JSON.parse(packageJson) as Manifest;
  const env = (name: string) => process.env[name] ?? "";
  if (command === "commit") {
    const problems = await commitProblems({
      named: env("COMMIT"),
      running: env("GITHUB_SHA"),
      repository: env("GITHUB_REPOSITORY"),
      token: env("GH_TOKEN"),
      name: manifest.name,
      version: manifest.version,
      fetch,
    });
    if (!problems.length) console.log(`${manifest.name}@${manifest.version} can be published from ${env("COMMIT")}.`);
    return problems;
  }
  if (command === "package" && argument) {
    const problems = packageProblems(argument, packageJson);
    if (!problems.length) console.log(packageSummary(argument, manifest, env("GITHUB_SHA")));
    return problems;
  }
  if (command === "pin") {
    const pin = (await import(new URL("../../plugins/loupe/scripts/pin.mjs", import.meta.url).href)) as { LOUPE_PACKAGE: string; LOUPE_VERSION: string };
    const problems = await pinProblems(pin.LOUPE_PACKAGE, pin.LOUPE_VERSION, fetch);
    if (!problems.length) console.log(`npm has ${pin.LOUPE_PACKAGE}@${pin.LOUPE_VERSION}, which the plugin pins.`);
    return problems;
  }
  return ["Usage: release.ts commit | package <tarball> | pin"];
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const problems = await main(process.argv[2], process.argv[3]);
  for (const problem of problems) console.error(problem);
  if (problems.length) process.exitCode = 1;
}
