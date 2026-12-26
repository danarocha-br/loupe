// `loupe doctor --json` (ADR 0014), through the CLI's own `run`: one Result on standard output for every way doctor
// ends, and on standard error exactly the lines the same doctor prints without it (`resultJson`).

import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { editLedger, installable, installedRepo, LEDGER, link, linkAppOut, makeRepo, recordTouchPointFile } from "../compat/repo.fixture.js";
import { NOT_INITS } from "../init/ledger.js";
import { failedJson, resultJson, type RunOptions } from "../json.fixture.js";
import { PNPM_INSTALL } from "../result.fixture.js";
import { version } from "../version.js";
import type { BuildRunner } from "./build.js";

/** `loupe doctor --json <argv>` at `root`, held to the same doctor at `twin` without it. */
const doctorJson = (root: string, argv: readonly string[], twin: string, options?: RunOptions) =>
  resultJson("doctor", root, argv, twin, options);

/** Two copies of one repo with Loupe installed, linked and committed, each changed by `change`. */
async function installed(change: (root: string) => void = () => {}): Promise<[string, string]> {
  const pair = [(await installedRepo({ link: true })).root, (await installedRepo({ link: true })).root] as [string, string];
  for (const root of pair) change(root);
  return pair;
}

const LAYOUT = "apps/web/app/layout.tsx";
const ANSWERS = ["--app", "apps/web", "--design-system", "packages/design-system"];

describe("loupe doctor --json", () => {
  it("says ok on a healthy install, with what the check found and no problems", async () => {
    const [root, twin] = await installed();
    const { code, result } = await doctorJson(root, [], twin);
    expect(code).toBe(0);
    expect(result).toMatchObject({
      outcome: "ok",
      questions: [],
      next: [],
      details: { app: "apps/web", problems: [], build: false },
    });
    expect(result.details?.items.map((i) => i.key)).toContain("next");
  });

  it("says needs-attention for a hand edit to a touch point, with the area it was found in", async () => {
    const [root, twin] = await installed((root) => {
      const file = join(root, LAYOUT);
      writeFileSync(file, readFileSync(file, "utf8").replace("<LoupeMount />", "<LoupeMount debug />"));
    });
    const { code, result } = await doctorJson(root, [], twin);
    expect(code).toBe(1);
    expect(result).toMatchObject({ outcome: "needs-attention" });
    expect(result.details?.problems).toContainEqual({ area: "touch-points", text: expect.stringContaining(LAYOUT) });
  });

  it("says needs-attention with pnpm install next for packages that don't resolve", async () => {
    const [root, twin] = await installed((root) => {
      rmSync(join(root, "packages/loupe/node_modules"), { recursive: true });
      rmSync(join(root, "apps/web/node_modules/@repo"), { recursive: true });
    });
    const { result } = await doctorJson(root, [], twin);
    expect(result).toMatchObject({ outcome: "needs-attention", next: [PNPM_INSTALL] });
    expect(result.details?.problems.every((p) => p.area === "resolution")).toBe(true);
  });

  it("points to loupe init when only the ledger is behind", async () => {
    const [root, twin] = await installed((root) =>
      editLedger(root, (ledger) => {
        ledger.loupe = { package: "@danarocha/loupe", version: "0.0.1" };
      }),
    );
    const { result } = await doctorJson(root, [], twin);
    expect(result).toMatchObject({ outcome: "needs-attention", next: [{ kind: "loupe", args: ["init", ...ANSWERS] }] });
    expect(result.details?.problems).toContainEqual(expect.objectContaining({ area: "versions" }));
  });

  it("reports versions that differ, with install and the lockfile's commit next", async () => {
    const [root, twin] = await installed((root) => link(root, { app: "9.9.9", layer: "9.9.9" }));
    const { result } = await doctorJson(root, [], twin);
    expect(result).toMatchObject({ outcome: "needs-attention" });
    expect(result.next).toEqual([PNPM_INSTALL, { kind: "commit", files: ["pnpm-lock.yaml"] }]);
    expect(result.details?.problems).toEqual([
      { area: "versions", text: "Loupe versions differ" },
      { area: "resolution", text: `packages/loupe pins Loupe ${version} in peerDependencies, and resolves 9.9.9` },
    ]);
  });

  it("returns an untested item not accepted yet as a problem of the check, with init next, asking nothing", async () => {
    const [root, twin] = await installed((root) => writeFileSync(join(root, "apps/web/.babelrc"), "{}\n"));
    const { result } = await doctorJson(root, [], twin);
    expect(result).toMatchObject({ outcome: "needs-attention", questions: [] });
    expect(result.details?.problems).toContainEqual({ area: "check", text: "1 untested item not accepted yet" });
    expect(result.next[0]).toMatchObject({ kind: "loupe", args: expect.arrayContaining(["init"]) });
  });

  it("refuses where Loupe isn't installed, with init next", async () => {
    const root = makeRepo({}, installable);
    const { code, result } = await doctorJson(root, [], makeRepo({}, installable));
    expect(code).toBe(1);
    expect(result).toMatchObject({ outcome: "refused", reason: "not-installed", next: [{ kind: "loupe", args: ["init"] }] });
  });

  it("reports a ledger a newer Loupe wrote as a problem of the versions", async () => {
    const [root, twin] = await installed((root) =>
      editLedger(root, (ledger) => {
        ledger.formatVersion = 2;
      }),
    );
    const { result } = await doctorJson(root, [], twin);
    expect(result).toMatchObject({ outcome: "needs-attention" });
    expect(result.details?.problems).toContainEqual(expect.objectContaining({ area: "versions" }));
  });

  it("refuses a ledger a newer Loupe wrote whose app this one can't place", async () => {
    const [root, twin] = await installed((root) =>
      editLedger(root, (ledger) => {
        ledger.formatVersion = 2;
        ledger.productLayer.app = "/elsewhere";
      }),
    );
    const { result } = await doctorJson(root, [], twin);
    expect(result).toMatchObject({ outcome: "refused", reason: "other-version", next: [] });
  });

  it("refuses a ledger no init wrote", async () => {
    const [root, twin] = await installed((root) => recordTouchPointFile(root, null));
    const { result } = await doctorJson(root, [], twin);
    expect(result).toMatchObject({ outcome: "refused", reason: "unusable-ledger" });
  });

  it.each(["app", "path"])("refuses a ledger whose install records no %s, saying what is wrong and what to do", async (field) => {
    const [root, twin] = await installed((root) =>
      editLedger(root, (ledger) => {
        Reflect.deleteProperty(ledger.productLayer, field);
      }),
    );
    const { code, result, text } = await doctorJson(root, [], twin);
    expect(code).toBe(1);
    expect(result).toMatchObject({ outcome: "refused", reason: "unusable-ledger", next: [], details: { app: null } });
    expect(text).toBe(NOT_INITS);
  });

  it.each(["app", "path"])("says to upgrade for a newer Loupe's ledger that records no %s", async (field) => {
    const [root, twin] = await installed((root) =>
      editLedger(root, (ledger) => {
        ledger.formatVersion = 2;
        Reflect.deleteProperty(ledger.productLayer, field);
      }),
    );
    const { result, text } = await doctorJson(root, [], twin);
    expect(result).toMatchObject({ outcome: "refused", reason: "other-version" });
    expect(text).toContain("Upgrade Loupe.");
  });

  it("refuses an app that is a link out of the repo", async () => {
    const [root, twin] = await installed((root) => {
      linkAppOut(root);
    });
    const { result } = await doctorJson(root, [], twin);
    expect(result).toMatchObject({ outcome: "refused", reason: "outside-repo" });
  });

  it("runs the build with its output on standard error, and says so", async () => {
    const asked: boolean[] = [];
    const build: BuildRunner = async (app, io) => {
      asked.push(io.json === true);
      mkdirSync(join(app, ".next"), { recursive: true });
      writeFileSync(join(app, ".next/required-server-files.json"), '{"config":{}}');
      return { code: 0, describe: "fake" };
    };
    const [root, twin] = await installed();
    const { code, result } = await doctorJson(root, ["--build"], twin, { build });
    expect(code).toBe(0);
    expect(result).toMatchObject({ outcome: "ok", details: { build: true } });
    // Once without --json, once with it.
    expect(asked).toEqual([false, true]);
  });

  it("reports a build that fails as a problem of the build", async () => {
    const build: BuildRunner = async () => ({ code: 1, describe: "fake" });
    const [root, twin] = await installed();
    const { result } = await doctorJson(root, ["--build"], twin, { build });
    expect(result).toMatchObject({ outcome: "needs-attention", details: { build: true } });
    expect(result.details?.problems).toContainEqual({ area: "build", text: expect.stringContaining("next build failed") });
  });

  it("fails with one Result, and the message once, when it can't read a file it checks", async () => {
    const [root, twin] = await installed((root) => {
      const list = join(root, "packages/loupe/adapt-list.json");
      rmSync(list);
      mkdirSync(list);
      writeFileSync(join(list, "keep"), "");
    });
    await failedJson("doctor", root, [], twin);
  });

  it("names this Loupe as the one that ran", async () => {
    const [root, twin] = await installed();
    const { result } = await doctorJson(root, [], twin);
    expect(result.loupeVersion).toBe(version);
    expect(JSON.parse(readFileSync(join(root, LEDGER), "utf8")).loupe.version).toBe(version);
  });
});
