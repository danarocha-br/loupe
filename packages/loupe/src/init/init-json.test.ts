// `loupe init --json` (ADR 0014), through the CLI's own `run`: one Result on standard output for every way init ends,
// and on standard error exactly the lines the same init prints without it (`resultJson`).

import { chmodSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  bump,
  commit,
  git,
  committedRepo,
  installedRepo,
  LEDGER,
  linkAppOut,
  makeRepo,
  installable,
  NOT_INITS,
  noDesignSystemRepo,
  severalAppsRepo,
  snapshot,
} from "../compat/repo.fixture.js";
import { failedJson, loupe, resultJson } from "../json.fixture.js";
import { PNPM_INSTALL, resultSchema } from "../result.fixture.js";
import { version } from "../version.js";
import { EXIT_MANUAL } from "./command.js";

const validate = resultSchema();

/** `loupe init --json <argv>` at `root`, held to the same init at `twin` without it. */
const initJson = (root: string, argv: readonly string[], twin: string) => resultJson("init", root, argv, twin);

/** Two copies of one committed repo: the one `--json` runs on, and its twin. */
function repos(files: Parameters<typeof makeRepo>[0] = {}, base = installable): [string, string] {
  return [committedRepo(files, base), committedRepo(files, base)];
}

/** Two copies of one repo with init run on it and committed. */
async function installed(options: Parameters<typeof installedRepo>[0] = {}): Promise<[string, string]> {
  return [(await installedRepo(options)).root, (await installedRepo(options)).root];
}

const ANSWERS = ["--app", "apps/web", "--design-system", "packages/design-system"];
const UNTESTED = { "apps/web/.babelrc": "{}\n", "apps/web/pages/index.tsx": "" };
const LAYOUT = "apps/web/app/layout.tsx";

describe("loupe init --json", () => {
  it("says ok on a first install, with what it wrote, what generate did, and pnpm install next", async () => {
    const [root, twin] = repos();
    const { code, result } = await initJson(root, [], twin);
    expect(code).toBe(0);
    expect(result).toMatchObject({
      outcome: "ok",
      questions: [],
      next: [PNPM_INSTALL],
      details: {
        app: "apps/web",
        designSystem: "packages/design-system",
        ledgerVersion: null,
        upgrade: null,
        uncommitted: [],
        leftAsIs: [],
        generate: { ok: true, refused: [] },
      },
    });
    expect(result).not.toHaveProperty("reason");
    expect(result.details?.items.length).toBeGreaterThan(0);
    expect(result.details?.written).toEqual(expect.arrayContaining([LAYOUT, "apps/web/next.config.ts", LEDGER]));
    expect(result.details?.generate?.changed).toContain("packages/loupe/adapt-list.json");

    commit(root);
    commit(twin);
    const again = await initJson(root, [], twin);
    expect(again.result).toMatchObject({ outcome: "ok", next: [], details: { ledgerVersion: version, written: [] } });
  });

  it("returns the app as an open question when there are several, and writes nothing", async () => {
    const [root, twin] = repos({}, severalAppsRepo);
    const before = snapshot(root);
    const { code, result } = await initJson(root, [], twin);
    expect(code).toBe(1);
    expect(result).toMatchObject({
      outcome: "needs-answer",
      questions: [{ id: "app", flag: "--app", options: [{ value: "apps/admin" }, { value: "apps/web", likeliest: true }] }],
      next: [],
      details: { app: null, written: [] },
    });
    expect(snapshot(root)).toEqual(before);
  });

  it("returns untested items not accepted yet as an open question, and writes nothing", async () => {
    const [root, twin] = repos(UNTESTED);
    const before = snapshot(root);
    const { code, result } = await initJson(root, [], twin);
    expect(code).toBe(1);
    expect(result).toMatchObject({
      outcome: "needs-answer",
      questions: [{ id: "untested", flag: "--accept-untested", options: [{ value: "router" }, { value: "bundler" }] }],
      details: { app: "apps/web", written: [] },
    });
    expect(snapshot(root)).toEqual(before);

    const accepted = await initJson(root, ["--accept-untested", "router,bundler"], twin);
    expect(accepted.result).toMatchObject({ outcome: "ok", details: { written: expect.arrayContaining([LEDGER]) } });
  });

  it("says unsupported where Loupe can't be installed", async () => {
    const [root, twin] = repos({ "apps/web/node_modules/next/package.json": { version: "15.5.0" } });
    const { code, result } = await initJson(root, [], twin);
    expect(code).toBe(1);
    expect(result).toMatchObject({ outcome: "unsupported", questions: [], next: [], details: { written: [] } });
    expect(result.details?.items[0]).toMatchObject({ key: "next", grade: "unsupported" });
  });

  it("says unsupported where the app depends on no design system it can read", async () => {
    const [root, twin] = repos({}, noDesignSystemRepo);
    const { result } = await initJson(root, [], twin);
    expect(result).toMatchObject({ outcome: "unsupported", details: { designSystem: null, written: [] } });
  });

  it("refuses an uncommitted tree, naming the files and the commit before a rerun", async () => {
    const [root, twin] = repos();
    for (const repo of [root, twin]) writeFileSync(join(repo, "apps/web/next.config.ts"), "export default {};\n");
    const { code, result } = await initJson(root, [], twin);
    expect(code).toBe(1);
    expect(result).toMatchObject({
      outcome: "refused",
      reason: "uncommitted-files",
      details: { uncommitted: ["apps/web/next.config.ts"], written: [] },
    });
    expect(result.next).toEqual([{ kind: "commit", files: ["apps/web/next.config.ts"] }, { kind: "loupe", args: ["init", ...ANSWERS] }]);
  });

  it("refuses outside a git repository, with no list", async () => {
    const root = makeRepo({}, installable);
    const { code, result } = await initJson(root, [], makeRepo({}, installable));
    expect(code).toBe(1);
    expect(result).toMatchObject({ outcome: "refused", reason: "outside-git", next: [], details: { uncommitted: null } });
  });

  it("refuses an unusable ledger", async () => {
    const [root, twin] = repos({ [LEDGER]: "not json" });
    const { code, result } = await initJson(root, [], twin);
    expect(code).toBe(1);
    expect(result).toMatchObject({ outcome: "refused", reason: "unusable-ledger", next: [] });
  });

  it("refuses a ledger a newer Loupe wrote", async () => {
    const [root, twin] = await installed({ at: "9.9.9" });
    const { code, result } = await initJson(root, [], twin);
    expect(code).toBe(1);
    expect(result).toMatchObject({ outcome: "refused", reason: "other-version", details: { ledgerVersion: "9.9.9" } });
  });

  it("refuses an upgrade while the app still pins the old version, with the bump, install, commit and rerun", async () => {
    const [root, twin] = await installed({ at: "0.0.4", older: "0.0.4" });
    const { code, result } = await initJson(root, [], twin);
    expect(code).toBe(1);
    expect(result).toMatchObject({ outcome: "refused", reason: "other-version", details: { ledgerVersion: "0.0.4" } });
    expect(result.next).toEqual([
      { kind: "edit", file: "apps/web/package.json", snippet: `"@danarocha/loupe": "${version}"` },
      PNPM_INSTALL,
      { kind: "commit", files: ["apps/web/package.json", "pnpm-lock.yaml"] },
      expect.objectContaining({ kind: "loupe", args: expect.arrayContaining(["init"]) }),
    ]);
  });

  it("says ok on an upgrade, finished, with install and the lockfile's commit next", async () => {
    const [root, twin] = await installed({ at: "0.0.4", older: "0.0.4" });
    for (const repo of [root, twin]) {
      bump(repo, version);
      commit(repo);
    }
    const { code, result } = await initJson(root, [], twin);
    expect(code).toBe(0);
    expect(result).toMatchObject({
      outcome: "ok",
      details: { ledgerVersion: "0.0.4", upgrade: { from: "0.0.4", to: version, finished: true } },
    });
    const left = git(root, "status", "--porcelain", "-z", "--untracked-files=all").split("\0").filter(Boolean).map((entry) => entry.slice(3));
    expect(left).toContain("apps/web/package.json");
    expect(result.next).toEqual([PNPM_INSTALL, { kind: "commit", files: [...left, "pnpm-lock.yaml"].sort() }]);
  });

  it("refuses an app that is a link out of the repo", async () => {
    const [root, twin] = await installed();
    linkAppOut(root);
    linkAppOut(twin);
    const { code, result } = await initJson(root, [], twin);
    expect(code).toBe(1);
    expect(result).toMatchObject({ outcome: "refused", reason: "outside-repo" });
  });

  it("says manual-step for a touch point it can't edit, with the edit and init --adopt next", async () => {
    const fnConfig = 'import type { NextConfig } from "next";\n\nexport default (phase: string): NextConfig => ({});\n';
    const [root, twin] = repos({ "apps/web/next.config.ts": fnConfig });
    const { code, result } = await initJson(root, [], twin);
    expect(code).toBe(EXIT_MANUAL);
    expect(result).toMatchObject({ outcome: "manual-step" });
    expect(result.next).toContainEqual(expect.objectContaining({ kind: "edit", file: "apps/web/next.config.ts" }));
    expect(result.next.at(-1)).toEqual({ kind: "loupe", args: ["init", ...ANSWERS, "--adopt"] });
  });

  it("says needs-attention for a file changed since init recorded it, which it leaves as is", async () => {
    const [root, twin] = await installed();
    for (const repo of [root, twin]) {
      const file = join(repo, LAYOUT);
      writeFileSync(file, readFileSync(file, "utf8").replace("<LoupeMount />", "<LoupeMount debug />"));
      commit(repo);
    }
    const { code, result } = await initJson(root, [], twin);
    expect(code).toBe(1);
    expect(result).toMatchObject({ outcome: "needs-attention", details: { leftAsIs: [LAYOUT] } });
    // Once the edit is dealt with, a rerun.
    expect(result.next).toEqual([{ kind: "loupe", args: ["init", ...ANSWERS] }]);
  });

  it("says generate-failed when generate throws, with what init wrote and the rerun", async () => {
    const [root, twin] = repos({ "packages/loupe/adapt-list.json/keep": "" });
    const { code, result } = await initJson(root, [], twin);
    expect(code).toBe(1);
    expect(result).toMatchObject({ outcome: "generate-failed", details: { generate: { ok: false, changed: [], refused: [] } } });
    expect(result.details?.written).toContain(LEDGER);
    // The rerun, then the install this run made necessary, which the rerun won't say again.
    expect(result.next).toEqual([{ kind: "loupe", args: ["init", ...ANSWERS, "--allow-dirty"] }, PNPM_INSTALL]);
  });

  it("says generate-failed when generate refuses, naming the file in the way", async () => {
    const [root, twin] = repos({ "packages/loupe/adapt-list.json": "{}\n" });
    const { result } = await initJson(root, [], twin);
    expect(result).toMatchObject({
      outcome: "generate-failed",
      details: { generate: { ok: false, refused: ["packages/loupe/adapt-list.json"] } },
    });
  });

  it("refuses after check --json --accept-untested, whose yes is left uncommitted, naming the ledger", async () => {
    const [root, twin] = repos(UNTESTED);
    for (const repo of [root, twin]) await loupe(repo, ["check", "--json", "--accept-untested", "router,bundler"]);
    const { result } = await initJson(root, [], twin);
    expect(result).toMatchObject({ outcome: "refused", reason: "uncommitted-files", details: { uncommitted: [LEDGER] } });
    expect(result.next[0]).toEqual({ kind: "commit", files: [LEDGER] });
  });

  // A branch switched as the check finishes replaces the ledger init read first. `proceed` reads it again, and its
  // refusal stops the check there: said once, nothing written, the yes not recorded.
  const LEDGER_OUT = `${LEDGER} records the app at apps/other, which leads out of the repo through a link.`;
  const replaced: [string, (repo: string) => void, string, "unusable-ledger" | "outside-repo"][] = [
    ["unreadable", (repo) => writeFileSync(join(repo, LEDGER), "not json\n"), `${LEDGER} isn't valid JSON`, "unusable-ledger"],
    [
      "recording an app outside the repo by its path",
      (repo) => writeFileSync(join(repo, LEDGER), `${JSON.stringify({ formatVersion: 1, productLayer: { app: "../elsewhere" } })}\n`),
      NOT_INITS,
      "unusable-ledger",
    ],
    [
      "recording an app a link leads out of the repo",
      (repo) => {
        symlinkSync(mkdtempSync(join(tmpdir(), "loupe-outside-")), join(repo, "apps/other"));
        writeFileSync(join(repo, LEDGER), `${JSON.stringify({ formatVersion: 1, productLayer: { app: "apps/other" } })}\n`);
      },
      LEDGER_OUT,
      "outside-repo",
    ],
  ];
  it.each(replaced)("stops at a ledger replaced, %s, as the check finishes", async (_name, replace, words, reason) => {
    const [root, twin] = repos(UNTESTED);
    const switched: Record<string, string> = {};
    /** On the check's result line, just before `proceed`: the other branch's ledger, committed. */
    const onLine = (repo: string) => (line: string) => {
      if (!line.startsWith("Result: works here") || switched[repo] !== undefined) return;
      mkdirSync(join(repo, "packages/loupe"), { recursive: true });
      replace(repo);
      commit(repo, "another branch");
      switched[repo] = readFileSync(join(repo, LEDGER), "utf8");
    };
    const plain = await loupe(twin, ["init", "--accept-untested", "router,bundler"], { onLine: onLine(twin) });
    const json = await loupe(root, ["init", "--json", "--accept-untested", "router,bundler"], { onLine: onLine(root) });
    expect(json.err).toEqual(plain.printed.map((line) => line.replaceAll(twin, root)));
    expect(json.code).toBe(1);
    expect(plain.code).toBe(1);
    const said = plain.printed.filter((line) => line.includes(words));
    expect(said).toHaveLength(1);
    expect(plain.printed.at(-1)).toBe("Nothing was written.");
    expect(plain.printed.some((line) => line.startsWith("Recorded"))).toBe(false);
    for (const repo of [root, twin]) {
      expect(readFileSync(join(repo, LEDGER), "utf8")).toBe(switched[repo]);
      expect(git(repo, "status", "--porcelain")).toBe("");
    }
    const result = JSON.parse(json.out.join("\n"));
    expect(validate(result)).toBe(true);
    expect(result).toMatchObject({ outcome: "refused", reason, details: { written: [] } });
  });

  it("refuses a design system the app doesn't depend on", async () => {
    const [root, twin] = repos();
    const { code, result } = await initJson(root, ["--design-system", "packages/nope"], twin);
    expect(code).toBe(1);
    expect(result).toMatchObject({ outcome: "refused", reason: "bad-flag" });
  });

  it("refuses a flag it doesn't know before it reads the repo", async () => {
    const root = makeRepo({}, installable);
    const plain = await loupe(root, ["init", "--bogus"]);
    const json = await loupe(root, ["init", "--bogus", "--json"]);
    expect(json.code).toBe(plain.code);
    expect(json.err).toEqual(plain.printed);
    const result = JSON.parse(json.out.join("\n"));
    expect(validate(result)).toBe(true);
    expect(result).toEqual({
      formatVersion: 1,
      loupeVersion: version,
      command: "init",
      outcome: "refused",
      reason: "bad-flag",
      questions: [],
      next: [],
      details: null,
    });
  });

  it("fails with one Result, and the message once, when a folder it writes can't be written", async () => {
    // The superuser writes anywhere.
    if (process.getuid?.() === 0) return;
    const [root, twin] = repos();
    try {
      for (const repo of [root, twin]) {
        mkdirSync(join(repo, "packages/loupe"), { recursive: true });
        chmodSync(join(repo, "packages/loupe"), 0o555);
      }
      await failedJson("init", root, [], twin);
    } finally {
      for (const repo of [root, twin]) chmodSync(join(repo, "packages/loupe"), 0o755);
    }
  });
});
