// `loupe check --json` and the answer flags (ADR 0014), through the CLI's own `run`. Each run with `--json` puts one
// Result on standard output, which must parse and pass `result.schema.json`, and on standard error exactly the lines
// the same check prints without it, answering nothing. With `--json` the check never asks.

import { chmodSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { errorText, run } from "../cli.js";
import type { CheckResultData } from "../result.js";
import { resultSchema } from "../result.fixture.js";
import { version } from "../version.js";
import { cli, commit, committedRepo, installable, LEDGER, makeRepo, rootAppRepo, severalAppsRepo, snapshot } from "./repo.fixture.js";

const validate = resultSchema();

/** `printed` is every line in the order it came, whichever stream it went to. */
type Run = { code: number; out: string[]; err: string[]; printed: string[]; questions: string[] };

async function loupe(root: string, argv: readonly string[], answers: string[] = []): Promise<Run> {
  const out: string[] = [];
  const err: string[] = [];
  const printed: string[] = [];
  const questions: string[] = [];
  const code = await run(argv, {
    out: (line) => out.push(line) && printed.push(line),
    err: (line) => err.push(line) && printed.push(line),
    ask: async (question) => {
      questions.push(question);
      return answers.shift() ?? "";
    },
    cwd: root,
    nodeVersion: "22.22.2",
  });
  return { code, out, err, printed, questions };
}

/**
 * `loupe check --json <argv>` at `root`: its Result, which passed the schema, and what it printed. Before it, at
 * `twin` (a copy of the repo, since a run may write) the same check without `--json`, answering nothing: standard
 * error must hold exactly its lines, in their order.
 */
async function checkJson(root: string, argv: readonly string[], twin: string): Promise<Run & { result: CheckResultData; text: string }> {
  const plain = await loupe(twin, ["check", ...argv]);
  // Whatever it would be asked, nobody answers.
  const json = await loupe(root, ["check", "--json", ...argv], ["1", "yes"]);
  expect(json.questions).toEqual([]);
  expect(json.out).toHaveLength(1);
  const result = JSON.parse(json.out[0] ?? "") as CheckResultData;
  expect(validate(result), JSON.stringify(validate.errors)).toBe(true);
  expect(result).toMatchObject({ formatVersion: 1, loupeVersion: version, command: "check" });
  expect(json.err).toEqual(plain.printed);
  expect(json.code).toBe(plain.code);
  return { ...json, result, text: json.err.join("\n") };
}

/** Two copies of one repo, committed alike: the one `--json` runs on, and its twin. */
function repos(files: Parameters<typeof makeRepo>[0] = {}, base = installable): [string, string] {
  return [committedRepo(files, base), committedRepo(files, base)];
}

const ITEMS = "The items are next, router, bundler, runtime, workspace, typescript, designSystem.";

/** Two untested items `run` can't avoid at Node 22: a Babel config, and the Pages Router beside the App Router. */
const UNTESTED = { "apps/web/.babelrc": "{}\n", "apps/web/pages/index.tsx": "" };

describe("loupe check --json", () => {
  it("says ok where Loupe works, with init as the next step", async () => {
    const [root, twin] = repos();
    const { code, result, text } = await checkJson(root, [], twin);
    expect(code).toBe(0);
    expect(text).toContain("Result: works here.");
    expect(result).toMatchObject({
      outcome: "ok",
      questions: [],
      next: [{ kind: "loupe", args: ["init", "--app", "apps/web", "--design-system", "packages/design-system"] }],
      details: { app: "apps/web", designSystem: "packages/design-system", react: expect.any(String), uncommitted: [], written: [] },
    });
    expect(result).not.toHaveProperty("reason");
    expect(result.details?.items.map((i) => [i.key, i.grade])).toEqual([
      ["next", "supported"],
      ["router", "supported"],
      ["bundler", "supported"],
      ["workspace", "supported"],
      ["designSystem", "supported"],
      ["typescript", "supported"],
      ["runtime", "supported"],
    ]);
  });

  it("lists the uncommitted files that would stop init, and the commit before it", async () => {
    const [root, twin] = repos();
    for (const repo of [root, twin]) {
      writeFileSync(join(repo, "biome.jsonc"), "{}\n");
      writeFileSync(join(repo, "apps/web/next.config.ts"), "export default {};\n");
      // Not a file init writes, so not in the list.
      writeFileSync(join(repo, "README.md"), "notes\n");
    }
    const { result } = await checkJson(root, [], twin);
    expect(result.details?.uncommitted).toEqual(["apps/web/next.config.ts", "biome.jsonc"]);
    expect(result.next).toEqual([
      { kind: "commit", files: ["apps/web/next.config.ts", "biome.jsonc"] },
      { kind: "loupe", args: ["init", "--app", "apps/web", "--design-system", "packages/design-system"] },
    ]);
  });

  it("names no list and no step outside a git repository, where init refuses", async () => {
    const root = makeRepo({}, installable);
    const { result } = await checkJson(root, [], makeRepo({}, installable));
    expect(result).toMatchObject({ outcome: "ok", next: [], details: { uncommitted: null } });
  });

  it("returns the app as an open question when there are several, marked as the list marks it", async () => {
    const [root, twin] = repos({}, severalAppsRepo);
    const before = snapshot(root);
    const { code, result, text } = await checkJson(root, [], twin);
    expect(code).toBe(1);
    expect(text).toContain("  2. apps/web  (imports @repo/design-system most)");
    expect(text).toContain("No app was chosen. Nothing was written.");
    expect(result).toMatchObject({
      outcome: "needs-answer",
      next: [],
      questions: [
        {
          id: "app",
          flag: "--app",
          options: [
            { value: "apps/admin", label: "apps/admin" },
            { value: "apps/web", label: "apps/web", likeliest: true },
          ],
        },
      ],
      details: { app: null, designSystem: null, items: [], react: null, written: [] },
    });
    expect(result.questions[0]?.options[0]).not.toHaveProperty("likeliest");
    // Until the app is known, init guards only the root's files.
    expect(result.details?.uncommitted).toEqual([]);
    expect(snapshot(root)).toEqual(before);
  });

  it("takes the app from --app, so nothing is open", async () => {
    const [root, twin] = repos({}, severalAppsRepo);
    const { code, result } = await checkJson(root, ["--app", "apps/admin"], twin);
    expect(code).toBe(0);
    expect(result).toMatchObject({ outcome: "ok", details: { app: "apps/admin" } });
  });

  const twoDesignSystems = {
    "apps/web/package.json": {
      name: "web",
      scripts: { dev: "next dev" },
      dependencies: { next: "16.3.6", react: "19.2.4", "@repo/design-system": "workspace:*", "@repo/ui": "workspace:*" },
    },
    "packages/ui/package.json": { name: "@repo/ui", dependencies: { "@base-ui/react": "^1.6.0" } },
    "packages/ui/components.json": { aliases: { ui: "@repo/ui/components" } },
    "packages/ui/tsconfig.json": {},
    "packages/ui/components/card.tsx": "export function Card() {}\n",
  };

  it("returns the design system as an open question when the app depends on several", async () => {
    const [root, twin] = repos(twoDesignSystems);
    const { code, result, text } = await checkJson(root, [], twin);
    expect(code).toBe(1);
    expect(text).toContain("No design system was chosen. Nothing was written.");
    expect(result).toMatchObject({
      outcome: "needs-answer",
      questions: [
        {
          id: "design-system",
          flag: "--design-system",
          options: [
            { value: "packages/design-system", label: "@repo/design-system" },
            { value: "packages/ui", label: "@repo/ui" },
          ],
        },
      ],
      details: { app: "apps/web", designSystem: null, items: [] },
    });
  });

  it("takes the design system from --design-system, with or without --json, asking nothing", async () => {
    const [root, twin] = repos(twoDesignSystems);
    const { code, result } = await checkJson(root, ["--design-system", "packages/ui"], twin);
    expect(code).toBe(0);
    expect(result).toMatchObject({
      outcome: "ok",
      details: { designSystem: "packages/ui" },
      next: [{ kind: "loupe", args: ["init", "--app", "apps/web", "--design-system", "packages/ui"] }],
    });
    const plain = await loupe(twin, ["check", "--design-system=packages/ui/"]);
    expect(plain.code).toBe(0);
    expect(plain.questions).toEqual([]);
    expect(plain.out).toContain("Compatibility check — apps/web");
  });

  it("returns untested items not accepted yet as an open question, and writes nothing", async () => {
    const [root, twin] = repos(UNTESTED);
    const before = snapshot(root);
    const { code, result, text } = await checkJson(root, [], twin);
    expect(code).toBe(1);
    expect(text).toContain("Result: works here, with 2 untested items.");
    expect(text.split("\n").at(-1)).toBe("Nothing was written.");
    expect(result).toMatchObject({
      outcome: "needs-answer",
      next: [],
      questions: [
        {
          id: "untested",
          flag: "--accept-untested",
          options: [
            { value: "router", label: "App Router and Pages Router" },
            { value: "bundler", label: "Babel config (apps/web/.babelrc)" },
          ],
        },
      ],
      details: { app: "apps/web", written: [] },
    });
    const untested = result.details?.items.filter((i) => i.grade === "untested");
    expect(untested).toEqual([
      expect.objectContaining({ key: "router", seen: "app+pages", detail: expect.any(String), acceptedBefore: false }),
      expect.objectContaining({ key: "bundler", seen: ".babelrc", detail: expect.any(String), acceptedBefore: false }),
    ]);
    expect(snapshot(root)).toEqual(before);
  });

  it("records the yes --accept-untested names, as the prompt's yes does, and lists the ledger as written", async () => {
    const [root, twin] = repos(UNTESTED);
    const { code, result, text } = await checkJson(root, ["--accept-untested", "bundler,router"], twin);
    expect(code).toBe(0);
    expect(text).toContain(`Recorded your yes in ${LEDGER}.`);
    expect(result).toMatchObject({ outcome: "ok", questions: [], details: { written: [LEDGER] } });
    // The yes is uncommitted, and init guards the Product layer it is in.
    expect(result.details?.uncommitted).toEqual([LEDGER]);
    expect(result.next[0]).toEqual({ kind: "commit", files: [LEDGER] });

    const prompted = committedRepo(UNTESTED);
    await loupe(prompted, ["check"], ["yes"]);
    const recorded = (repo: string) =>
      (JSON.parse(readFileSync(join(repo, LEDGER), "utf8")) as { untestedAccepted: Record<string, unknown>[] }).untestedAccepted.map(
        ({ acceptedAt: _, ...rest }) => rest,
      );
    expect(recorded(root)).toEqual(recorded(prompted));
    expect(recorded(twin)).toEqual(recorded(prompted));

    // Accepted before: the next check reads it from the ledger, and writes nothing.
    commit(root);
    const again = await checkJson(root, [], twin);
    expect(again.result).toMatchObject({ outcome: "ok", details: { written: [] } });
    expect(again.result.details?.items.filter((i) => i.grade === "untested").every((i) => i.acceptedBefore)).toBe(true);
    expect(again.text).toContain("Result: works here, with 2 untested items, accepted before.");
  });

  it("stops at an untested item the list leaves out, and writes nothing", async () => {
    const [root, twin] = repos(UNTESTED);
    const before = snapshot(root);
    const { code, result, text } = await checkJson(root, ["--accept-untested", "bundler"], twin);
    expect(code).toBe(1);
    expect(text).toContain("Result: works here, with 2 untested items; 2 not accepted yet.");
    expect(text).toContain("--accept-untested doesn't name router. Nothing was written.");
    // The question lists every item still to accept, since the yes must name each.
    expect(result).toMatchObject({
      outcome: "needs-answer",
      questions: [{ id: "untested", options: [{ value: "router" }, { value: "bundler" }] }],
      details: { written: [] },
    });
    expect(snapshot(root)).toEqual(before);
    expect(snapshot(twin)).toEqual(before);
  });

  it("leaves out a key for an item that isn't untested here, records nothing for it, and says so", async () => {
    const [root, twin] = repos(UNTESTED);
    // runtime is supported at Node 22: named, it is left out, and router and bundler are recorded as before.
    const { code, result, text } = await checkJson(root, ["--accept-untested", "router,bundler,runtime"], twin);
    expect(code).toBe(0);
    expect(text).toContain("--accept-untested names runtime, which isn't untested here: nothing to accept, so it is left out.");
    expect(text).toContain(`Recorded your yes in ${LEDGER}.`);
    expect(result).toMatchObject({ outcome: "ok", details: { written: [LEDGER] } });
    const ledger = JSON.parse(readFileSync(join(root, LEDGER), "utf8")) as { untestedAccepted: { item: string }[] };
    expect(ledger.untestedAccepted.map((a) => a.item)).toEqual(["router", "bundler"]);

    // Nothing untested at all: every key is left out, and nothing is written.
    const [clean, cleanTwin] = repos();
    const before = snapshot(clean);
    const none = await checkJson(clean, ["--accept-untested", "runtime,next"], cleanTwin);
    expect(none.code).toBe(0);
    expect(none.text).toContain("--accept-untested names runtime, next, which aren't untested here: nothing to accept, so it is left out.");
    expect(none.result).toMatchObject({ outcome: "ok", details: { written: [] } });
    expect(snapshot(clean)).toEqual(before);
  });

  it("still stops at an untested item the list leaves out, whatever else it names", async () => {
    const [root, twin] = repos(UNTESTED);
    const before = snapshot(root);
    const { code, result } = await checkJson(root, ["--accept-untested", "router,runtime"], twin);
    expect(code).toBe(1);
    expect(result).toMatchObject({ outcome: "needs-answer", questions: [{ id: "untested" }], details: { written: [] } });
    expect(snapshot(root)).toEqual(before);
  });

  it("says unsupported where Loupe can't be installed, with what it found", async () => {
    const [root, twin] = repos({ "apps/web/node_modules/next/package.json": { version: "15.5.0" } });
    const { code, result, text } = await checkJson(root, [], twin);
    expect(code).toBe(1);
    expect(text).toContain("Result: Loupe can't be installed here.");
    expect(result).toMatchObject({ outcome: "unsupported", questions: [], next: [] });
    expect(result.details?.items[0]).toEqual({
      key: "next",
      grade: "unsupported",
      label: "Next.js 15.5.0",
      seen: "15.5.0",
      detail: expect.stringContaining("Loupe needs Next.js 16.3"),
      fix: "upgrade to Next.js 16.3.",
    });
  });

  it("keeps its Result and its exit code when git can't list the changes, and says what it wrote", async () => {
    const [root, twin] = repos(UNTESTED);
    // An index git can't read: the repo is still found, its status isn't.
    for (const repo of [root, twin]) writeFileSync(join(repo, ".git/index"), "not an index");
    const { code, result, text } = await checkJson(root, ["--accept-untested", "bundler,router"], twin);
    expect(code).toBe(0);
    expect(text).toContain(`Recorded your yes in ${LEDGER}.`);
    expect(result).toMatchObject({ outcome: "ok", next: [], details: { uncommitted: null, written: [LEDGER] } });
  });

  it("lists the changes of a tree whose status passes git's default 1 MiB", async () => {
    // About 1.2 MB of status: every untracked file is listed.
    const many = Object.fromEntries(
      Array.from({ length: 9000 }, (_, i) => [`packages/loupe/${"x".repeat(110)}-${i}.ts`, ""]),
    );
    const root = committedRepo();
    const twin = committedRepo();
    for (const repo of [root, twin]) {
      mkdirSync(join(repo, "packages/loupe"), { recursive: true });
      for (const file of Object.keys(many)) writeFileSync(join(repo, file), "");
    }
    const { code, result } = await checkJson(root, [], twin);
    expect(code).toBe(0);
    expect(result.details?.uncommitted).toHaveLength(9000);
    expect(result.next[0]).toMatchObject({ kind: "commit" });
  });

  it.each([
    ["the ledger's folder is a file", (repo: string) => writeFileSync(join(repo, "packages/loupe"), "not a folder\n")],
    [
      "the ledger's folder can't be written",
      (repo: string) => {
        mkdirSync(join(repo, "packages/loupe"), { recursive: true });
        chmodSync(join(repo, "packages/loupe"), 0o555);
      },
    ],
  ])("fails with one Result, and the message once, when %s", async (name, unwritable) => {
    // The superuser writes anywhere.
    if (name.includes("can't be written") && process.getuid?.() === 0) return;
    const [root, twin] = repos(UNTESTED);
    try {
      for (const repo of [root, twin]) unwritable(repo);
      const argv = ["--accept-untested", "router,bundler"];

      // Without --json the run throws, as before, and the bin prints its message.
      const printed: string[] = [];
      const plain = run(["check", ...argv], {
        out: (line) => printed.push(line),
        err: (line) => printed.push(line),
        cwd: twin,
        nodeVersion: "22.22.2",
      });
      const thrown = await plain.then(
        () => undefined,
        (error: unknown) => error,
      );
      expect(thrown).toBeInstanceOf(Error);
      // The same error, named in the repo --json ran in.
      const message = errorText(thrown).replaceAll(twin, root);

      const json = await loupe(root, ["check", "--json", ...argv]);
      expect(json.code).toBe(1);
      expect(json.out).toHaveLength(1);
      const result = JSON.parse(json.out[0] ?? "");
      expect(validate(result), JSON.stringify(validate.errors)).toBe(true);
      expect(result).toEqual({
        formatVersion: 1,
        loupeVersion: version,
        command: "check",
        outcome: "failed",
        questions: [],
        next: [],
        details: null,
      });
      expect(json.err).toEqual([...printed, message]);
    } finally {
      for (const repo of [root, twin]) {
        try {
          chmodSync(join(repo, "packages/loupe"), 0o755);
        } catch {}
      }
    }
  });

  it("names an app at the workspace root as ., and init takes the next step it gives", async () => {
    const [root, twin] = repos({}, rootAppRepo);
    const first = await checkJson(root, [], twin);
    expect(first.result).toMatchObject({ outcome: "needs-answer", details: { app: "." }, questions: [{ id: "untested" }] });
    const keys = first.result.questions[0]?.options.map((o) => o.value) ?? [];

    const [named, namedTwin] = repos({}, rootAppRepo);
    const { code, result } = await checkJson(named, ["--app", ".", "--accept-untested", keys.join(",")], namedTwin);
    expect(code).toBe(0);
    expect(result).toMatchObject({ outcome: "ok", details: { app: ".", designSystem: "packages/design-system" } });
    const step = result.next.at(-1);
    expect(step).toEqual({ kind: "loupe", args: ["init", "--app", ".", "--design-system", "packages/design-system"] });

    commit(named);
    const init = await cli(named, step?.kind === "loupe" ? step.args : []);
    expect(init.questions).toEqual([]);
    expect(init.code).toBe(0);
  });

  it("refuses an unusable ledger", async () => {
    const [root, twin] = repos({ [LEDGER]: "[]" });
    const { code, result, text } = await checkJson(root, [], twin);
    expect(code).toBe(1);
    expect(text).toContain(`${LEDGER} isn't a Loupe ledger. Fix or delete it, then rerun.`);
    expect(result).toMatchObject({ outcome: "refused", reason: "unusable-ledger", details: { app: "apps/web", items: [] } });
  });

  it.each([
    ["an app that isn't one", ["--app", "apps/nope"], "apps/nope is not a Next.js app in this workspace."],
    ["a design system the app doesn't depend on", ["--design-system", "packages/nope"], "packages/nope isn't a design system apps/web depends on."],
  ])("refuses %s", async (_, argv, words) => {
    const [root, twin] = repos();
    const { code, result, text } = await checkJson(root, argv, twin);
    expect(code).toBe(1);
    expect(text).toContain(words);
    expect(result).toMatchObject({ outcome: "refused", reason: "bad-flag" });
  });

  it.each([
    [["--bogus"], ["Unknown option: --bogus", expect.stringContaining("Usage: loupe <command>")]],
    [["--app"], ["--app needs a directory, such as --app apps/app."]],
    [["--design-system", "--app", "apps/web"], ["--design-system needs a directory, such as --design-system packages/design-system."]],
    [["--accept-untested=,"], ["--accept-untested needs the untested items' keys, such as --accept-untested runtime,bundler."]],
    [["--app="], ["--app needs a directory, such as --app apps/app."]],
    [["--app", ""], ["--app needs a directory, such as --app apps/app."]],
    [["--design-system= "], ["--design-system needs a directory, such as --design-system packages/design-system."]],
    [["--accept-untested", "runtme"], [`--accept-untested names runtme, which isn't an item Loupe checks. ${ITEMS}`]],
    [["--accept-untested", "router,runtme,bundel"], [`--accept-untested names runtme, bundel, which aren't an item Loupe checks. ${ITEMS}`]],
  ])("refuses %j before it reads the repo", async (argv, words) => {
    const root = makeRepo({}, installable);
    const plain = await loupe(root, ["check", ...argv]);
    const json = await loupe(root, ["check", ...argv, "--json"]);
    expect(plain.code).toBe(1);
    expect(plain.out).toEqual([]);
    expect(plain.err).toEqual(words);
    expect(json.code).toBe(1);
    expect(json.err).toEqual(plain.err);
    const result = JSON.parse(json.out.join("\n"));
    expect(validate(result)).toBe(true);
    expect(result).toEqual({
      formatVersion: 1,
      loupeVersion: version,
      command: "check",
      outcome: "refused",
      reason: "bad-flag",
      questions: [],
      next: [],
      details: null,
    });
  });
});

describe("the answer flags without --json", () => {
  it("accept untested items without asking, and record the yes", async () => {
    const root = committedRepo(UNTESTED);
    const { code, questions, out } = await loupe(root, ["check", "--accept-untested", "router", "--accept-untested", "bundler"]);
    expect(code).toBe(0);
    expect(questions).toEqual([]);
    expect(out).toContain(`Recorded your yes in ${LEDGER}.`);
  });

  it("stop at an item the list leaves out, asking nothing", async () => {
    const root = committedRepo(UNTESTED);
    const before = snapshot(root);
    const { code, questions, out } = await loupe(root, ["check", "--accept-untested", "router"], ["yes"]);
    expect(code).toBe(1);
    expect(questions).toEqual([]);
    expect(out.slice(-2)).toEqual([
      "Result: works here, with 2 untested items; 2 not accepted yet.",
      "--accept-untested doesn't name bundler. Nothing was written.",
    ]);
    expect(snapshot(root)).toEqual(before);
  });

  it("answer init's questions too, so it installs asking nothing", async () => {
    const root = committedRepo({ ...UNTESTED, ...twoDesignSystemsForInit });
    const { code, text, questions } = await cli(root, [
      "init",
      "--design-system",
      "packages/design-system",
      "--accept-untested=router,bundler",
    ]);
    expect(questions).toEqual([]);
    expect(text).toContain(`Recorded your yes in ${LEDGER}.`);
    expect(code).toBe(0);
    const ledger = JSON.parse(readFileSync(join(root, LEDGER), "utf8")) as { untestedAccepted: { item: string }[] };
    expect(ledger.untestedAccepted.map((a) => a.item)).toEqual(["router", "bundler"]);
  });

  it("stop init at an untested item the list leaves out, writing nothing", async () => {
    const root = committedRepo(UNTESTED);
    const before = snapshot(root);
    const { code, text, questions } = await cli(root, ["init", "--accept-untested", "bundler"], { answers: ["yes"] });
    expect(code).toBe(1);
    expect(questions).toEqual([]);
    expect(text).toContain("--accept-untested doesn't name router. Nothing was written.");
    expect(snapshot(root)).toEqual(before);
  });

  it.each([["check"], ["init"]])(
    "take a value after = as written, refuse an empty one, and after a space refuse one that starts with --, on %s",
    async (command) => {
      const root = committedRepo();
      const before = snapshot(root);
      const written = await cli(root, [command, "--app=--adopt"]);
      expect(written.code).toBe(1);
      expect(written.text).toContain("--adopt is not a Next.js app in this workspace.");
      const empty = await cli(root, [command, "--app="]);
      expect(empty.code).toBe(1);
      expect(empty.text).toContain("--app needs a directory, such as --app apps/app.");
      const spaced = await cli(root, [command, "--app", "--adopt"]);
      expect(spaced.code).toBe(1);
      expect(spaced.text).toContain("--app needs a directory, such as --app apps/app.");
      expect(spaced.text).not.toContain("is not a Next.js app");
      expect(snapshot(root)).toEqual(before);
    },
  );

  it("leave out, on init, a key for an item that isn't untested here", async () => {
    const root = committedRepo(UNTESTED);
    const { code, text, questions } = await cli(root, ["init", "--accept-untested", "router,bundler,runtime"]);
    expect(questions).toEqual([]);
    expect(code).toBe(0);
    expect(text).toContain("--accept-untested names runtime, which isn't untested here: nothing to accept, so it is left out.");
    const ledger = JSON.parse(readFileSync(join(root, LEDGER), "utf8")) as { untestedAccepted: { item: string }[] };
    expect(ledger.untestedAccepted.map((a) => a.item)).toEqual(["router", "bundler"]);
  });

  it.each([
    [["runtme"], "--accept-untested names runtme, which isn't an item Loupe checks."],
    [["router,bundler,runtme"], "--accept-untested names runtme, which isn't an item Loupe checks."],
  ])("refuse, on check and init, a key %j that names no item, writing nothing", async (keys, words) => {
    for (const command of ["check", "init"]) {
      const root = committedRepo(UNTESTED);
      const before = snapshot(root);
      const { code, text, questions } = await cli(root, [command, "--accept-untested", ...keys], { answers: ["yes"] });
      expect(code).toBe(1);
      expect(questions).toEqual([]);
      expect(text).toContain(words);
      expect(text).toContain(ITEMS);
      expect(snapshot(root)).toEqual(before);
    }
  });

  it("still take init's answers from standard input when no flag answers", async () => {
    const root = committedRepo(UNTESTED);
    const { code, questions } = await cli(root, ["init"], { answers: ["yes"] });
    expect(questions).toEqual(["Continue? (yes/no)"]);
    expect(code).toBe(0);
  });
});

/** A second design system beside `installable`'s, for init: a whole package it can read. */
const twoDesignSystemsForInit = {
  "apps/web/package.json": {
    name: "web",
    scripts: { dev: "next dev -p 3000" },
    dependencies: { "@repo/design-system": "workspace:*", "@repo/ui": "workspace:*", next: "16.3.6", react: "19.2.4" },
    devDependencies: { typescript: "^5.9.3" },
  },
  "packages/ui/package.json": { name: "@repo/ui", dependencies: { "@base-ui/react": "^1.6.0" } },
  "packages/ui/components.json": { aliases: { ui: "@repo/ui/components" } },
  "packages/ui/tsconfig.json": { compilerOptions: { jsx: "preserve", strict: true } },
  "packages/ui/components/card.tsx": "export function Card() {\n  return <div />;\n}\n",
};
