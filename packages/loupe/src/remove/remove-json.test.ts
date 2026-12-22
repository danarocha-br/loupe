// `loupe remove --json` (ADR 0014), through the CLI's own `run`: one Result on standard output for every way remove
// ends, and on standard error exactly the lines the same remove prints without it (`resultJson`). Its `pnpm install`
// is a stand-in that records whether it ran under `--json`, where pnpm's output must go to standard error.

import { chmodSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { commit, editLedger, git, installable, installedRepo, LEDGER, linkAppOut, makeRepo } from "../compat/repo.fixture.js";
import { failedJson, loupe, resultJson } from "../json.fixture.js";
import { resultSchema } from "../result.fixture.js";
import { version } from "../version.js";

const validate = resultSchema();

/** A `pnpm install` that exits with `status`, and records for each run whether it ran under `--json`. */
function installer(status = 0) {
  const runs: boolean[] = [];
  const install = (_root: string, json: boolean) => {
    runs.push(json);
    return status;
  };
  return { runs, install };
}

/** `loupe remove --json <argv>` at `root`, held to the same remove at `twin` without it. */
const removeJson = (root: string, argv: readonly string[], twin: string, install = installer().install) =>
  resultJson("remove", root, argv, twin, { install });

/** Two copies of one repo with Loupe installed and committed, each changed by `change` (and committed). */
async function installed(change: (root: string) => void = () => {}): Promise<[string, string]> {
  const pair = [(await installedRepo()).root, (await installedRepo()).root] as [string, string];
  for (const root of pair) {
    change(root);
    commit(root, "change");
  }
  return pair;
}

describe("loupe remove --json", () => {
  it("says ok once Loupe is gone, with what it undid and deleted, running pnpm install under --json", async () => {
    const [root, twin] = await installed();
    const { runs, install } = installer();
    const { code, result } = await removeJson(root, [], twin, install);
    expect(code).toBe(0);
    expect(runs).toEqual([false, true]);
    expect(result).toMatchObject({
      outcome: "ok",
      questions: [],
      next: [],
      details: { app: "apps/web", kept: [], install: 0, uncommitted: [] },
    });
    expect(result.details?.reverted).toEqual(expect.arrayContaining(["apps/web/app/layout.tsx", "apps/web/package.json"]));
    expect(result.details?.deleted).toEqual(expect.arrayContaining(["packages/loupe/mount.tsx", LEDGER]));
    expect(existsSync(join(root, LEDGER))).toBe(false);
  });

  it("says ok when there is nothing to remove", async () => {
    const root = makeRepo({}, installable);
    const twin = makeRepo({}, installable);
    for (const repo of [root, twin]) git(repo, "init", "-q");
    const { code, result } = await removeJson(root, [], twin);
    expect(code).toBe(0);
    expect(result).toMatchObject({ outcome: "ok", next: [], details: { app: null, reverted: [], deleted: [], install: null } });
  });

  it("says needs-attention for a file it keeps, with why, and a rerun that allows what it changed", async () => {
    const [root, twin] = await installed((root) => writeFileSync(join(root, "packages/loupe/notes.md"), "mine\n"));
    const { code, result } = await removeJson(root, [], twin);
    expect(code).toBe(1);
    expect(result).toMatchObject({ outcome: "needs-attention", next: [{ kind: "loupe", args: ["remove", "--allow-dirty"] }] });
    expect(result.details?.kept).toContainEqual({ file: "packages/loupe/notes.md", why: expect.stringContaining("not written by Loupe") });
    expect(result.details?.deleted).not.toContain(LEDGER);
  });

  it("says needs-attention when pnpm install fails, and lists the package.json files it put back as not reverted", async () => {
    const [root, twin] = await installed();
    const { code, result } = await removeJson(root, [], twin, installer(1).install);
    expect(code).toBe(1);
    expect(result).toMatchObject({
      outcome: "needs-attention",
      details: { install: 1 },
      next: [{ kind: "loupe", args: ["remove", "--allow-dirty"] }],
    });
    expect(result.details?.reverted).not.toContain("apps/web/package.json");
    expect(result.details?.deleted).not.toContain(LEDGER);
  });

  it("refuses uncommitted changes in a file it would change, naming it, with the commit and the rerun", async () => {
    const [root, twin] = await installed();
    for (const repo of [root, twin]) {
      const file = join(repo, "apps/web/next.config.ts");
      writeFileSync(file, `${readFileSync(file, "utf8")}// wip\n`);
    }
    const { code, result } = await removeJson(root, [], twin);
    expect(code).toBe(1);
    expect(result).toMatchObject({
      outcome: "refused",
      reason: "uncommitted-files",
      details: { uncommitted: ["apps/web/next.config.ts"], reverted: [], deleted: [], install: null },
    });
    expect(result.next).toEqual([{ kind: "commit", files: ["apps/web/next.config.ts"] }, { kind: "loupe", args: ["remove"] }]);
  });

  it("refuses outside a git repository", async () => {
    const root = makeRepo({}, installable);
    const { code, result } = await removeJson(root, [], makeRepo({}, installable));
    expect(code).toBe(1);
    expect(result).toMatchObject({ outcome: "refused", reason: "outside-git", details: { uncommitted: null } });
  });

  it("refuses a ledger a newer Loupe wrote", async () => {
    const [root, twin] = await installed((root) =>
      editLedger(root, (l) => {
        l.formatVersion = 2;
      }),
    );
    const { result } = await removeJson(root, [], twin);
    expect(result).toMatchObject({ outcome: "refused", reason: "other-version" });
  });

  it("refuses a ledger no init wrote", async () => {
    const [root, twin] = await installed((root) =>
      editLedger(root, (l) => {
        l.productLayer.path = ".";
      }),
    );
    const { result } = await removeJson(root, [], twin);
    expect(result).toMatchObject({ outcome: "refused", reason: "unusable-ledger" });
  });

  it("refuses an app that is a link out of the repo", async () => {
    const [root, twin] = await installed();
    linkAppOut(root);
    linkAppOut(twin);
    const { result } = await removeJson(root, [], twin);
    expect(result).toMatchObject({ outcome: "refused", reason: "outside-repo" });
  });

  it("refuses a flag it doesn't know before it reads the repo", async () => {
    const root = makeRepo({}, installable);
    const plain = await loupe(root, ["remove", "--bogus"]);
    const json = await loupe(root, ["remove", "--bogus", "--json"]);
    expect(json.code).toBe(plain.code);
    expect(json.err).toEqual(plain.printed);
    const result = JSON.parse(json.out.join("\n"));
    expect(validate(result)).toBe(true);
    expect(result).toMatchObject({ command: "remove", loupeVersion: version, outcome: "refused", reason: "bad-flag", details: null });
  });

  it("fails with one Result, and the message once, when a folder it deletes from can't be written", async () => {
    // The superuser writes anywhere.
    if (process.getuid?.() === 0) return;
    const [root, twin] = await installed();
    try {
      for (const repo of [root, twin]) chmodSync(join(repo, "packages/loupe"), 0o555);
      await failedJson("remove", root, [], twin, { install: installer().install });
    } finally {
      for (const repo of [root, twin]) chmodSync(join(repo, "packages/loupe"), 0o755);
    }
  });
});
