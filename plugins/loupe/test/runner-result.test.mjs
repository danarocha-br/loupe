import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, describe, it } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { FIRST_JSON_VERSION, predatesJson } from "../scripts/loupe.mjs";

// What the runner leaves on each stream, run as a process: one Result on standard output or nothing, and the CLI's
// lines on standard error. The app's copy is a stand-in, or the CLI built in this workspace behind one.

const workspace = fileURLToPath(new URL("../../..", import.meta.url));
const runner = fileURLToPath(new URL("../scripts/loupe.mjs", import.meta.url));
const built = path.join(workspace, "packages/loupe/dist/bin.js");
const cliVersion = JSON.parse(readFileSync(path.join(workspace, "packages/loupe/package.json"), "utf8")).version;

// The plugin has no dependencies, so the schema is read with the CLI package's Ajv.
const require = createRequire(path.join(workspace, "packages/loupe/package.json"));
const Ajv = require("ajv/dist/2020.js").default;
const validate = new Ajv({ allErrors: true, strict: true, strictRequired: false, allowUnionTypes: true }).compile(
  JSON.parse(readFileSync(path.join(workspace, "packages/loupe/result.schema.json"), "utf8")),
);

const temporary = [];
after(() => temporary.forEach((dir) => rmSync(dir, { recursive: true, force: true })));

/** A pnpm workspace whose app `apps/web` has a copy of Loupe at `version`, run from the source `bin`. */
function repoWith(version, bin, { ledger } = {}) {
  const repo = realpathSync(mkdtempSync(path.join(tmpdir(), "loupe-result-")));
  temporary.push(repo);
  const write = (rel, value) => {
    const file = path.join(repo, rel);
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, typeof value === "string" ? value : JSON.stringify(value));
  };
  write("pnpm-workspace.yaml", "packages:\n  - apps/*\n");
  write("apps/web/package.json", { name: "web", type: "module", dependencies: { next: "16.3.6" } });
  write("apps/web/app/page.tsx", "export default function Page() {}\n");
  const copy = "apps/web/node_modules/@danarocha/loupe";
  write(`${copy}/package.json`, { name: "@danarocha/loupe", version, type: "module", bin: { loupe: "bin.js" } });
  write(`${copy}/bin.js`, bin);
  if (ledger) write("packages/loupe/loupe.ledger.json", ledger);
  return repo;
}

const run = (repo, args, env = {}) =>
  spawnSync(process.execPath, [runner, ...args], { cwd: repo, encoding: "utf8", env: { ...process.env, ...env } });

/** Standard output as the one Result it has to be. */
function result(ran) {
  const json = JSON.parse(ran.stdout);
  assert.ok(validate(json), JSON.stringify(validate.errors));
  return json;
}

const installed = { loupe: { version: "0.0.1" }, productLayer: { app: "apps/web" } };

describe("the runner with the CLI built in this workspace", () => {
  const bin = () => {
    assert.ok(existsSync(built), "build the CLI first: pnpm --filter @danarocha/loupe build");
    return `await import(${JSON.stringify(pathToFileURL(built).href)});\n`;
  };

  it("passes --json and hands on the one Result, with the CLI's lines on standard error", () => {
    const ran = run(repoWith(FIRST_JSON_VERSION, bin()), ["check", "--app", "apps/web"]);
    const json = result(ran);
    assert.equal(json.command, "check");
    assert.equal(json.loupeVersion, cliVersion);
    assert.equal(json.olderCopy, undefined);
    // A bare app, with no design system, is one Loupe can't be installed on.
    assert.equal(json.outcome, "unsupported");
    assert.equal(ran.status, 1);
    assert.match(ran.stderr, /✗/);
  });

  it("does not double a --json the caller gave", () => {
    const json = result(run(repoWith(FIRST_JSON_VERSION, bin()), ["check", "--json", "--app", "apps/web"]));
    assert.equal(json.outcome, "unsupported");
  });
});

describe("the runner with a copy older than --json", () => {
  // It prints as the older CLI did, on both streams, and ends as told.
  const older = [
    'console.log("ran: " + process.argv.slice(2).join(" "));',
    'console.error("a warning");',
    "process.exitCode = Number(process.env.STUB_EXIT ?? 0);",
  ].join("\n");

  it("knows which releases came before --json", () => {
    for (const version of ["0.0.1", "0.0.7", "0.0.8-beta.1"]) assert.equal(predatesJson(version), true, version);
    for (const version of ["0.0.8", "0.0.10", "0.1.0", "1.0.0-rc.1"]) assert.equal(predatesJson(version), false, version);
  });

  it("still removes: run plain, its lines passed through, and a thin Result written from how it ended", () => {
    const repo = repoWith("0.0.7", older, { ledger: installed });
    for (const [code, outcome] of [[0, "ok"], [1, "needs-attention"], [3, "failed"]]) {
      const ran = run(repo, ["remove", "--allow-dirty"], { STUB_EXIT: String(code) });
      assert.deepEqual(result(ran), {
        formatVersion: 1,
        loupeVersion: "0.0.7",
        command: "remove",
        outcome,
        questions: [],
        next: [],
        details: null,
        olderCopy: true,
      });
      assert.equal(ran.status, code);
      // No --json, which the older copy would refuse.
      assert.match(ran.stderr, /^ran: remove --allow-dirty$/m);
      assert.match(ran.stderr, /^a warning$/m);
    }
  });

  it("reads init's 2 as a manual step", () => {
    const ran = run(repoWith("0.0.7", older, { ledger: installed }), ["init"], { STUB_EXIT: "2" });
    assert.equal(result(ran).outcome, "manual-step");
    assert.equal(ran.status, 2);
  });

  it("leaves generate, which has no Result, to print as the CLI does", () => {
    const ran = run(repoWith("0.0.7", older, { ledger: installed }), ["generate"]);
    assert.equal(ran.stdout, "ran: generate\n");
  });
});

describe("the runner with standard output it won't pass on", () => {
  const prints = (text) => `process.stdout.write(${JSON.stringify(text)});\n`;
  const refused = (text) => {
    const ran = run(repoWith(FIRST_JSON_VERSION, prints(text), { ledger: installed }), ["doctor"]);
    assert.equal(ran.stdout, "", "no Result is passed on");
    assert.notEqual(ran.status, 0);
    assert.ok(ran.stderr.includes(text), "what came is shown");
    return ran;
  };

  it("says to update the plugin on a higher format", () => {
    const ran = refused('{"formatVersion":2,"outcome":"ok"}\n');
    assert.match(ran.stderr, /format 2.*Update the plugin: claude plugin marketplace update loupe/s);
    assert.equal(ran.status, 4);
  });

  it("calls anything but one JSON Result of the command it ran a bug", () => {
    const doctor = '{"formatVersion":1,"command":"doctor","outcome":"ok"}\n';
    const texts = [
      "Everything is fine\n",
      `${doctor}{}\n`,
      '{"command":"doctor","outcome":"ok"}\n',
      // Another command's Result, which the runner can't vouch for as doctor's.
      '{"formatVersion":1,"command":"check","outcome":"ok"}\n',
    ];
    for (const text of texts) assert.match(refused(text).stderr, /isn't one Result of doctor in JSON, which is a bug/);
  });
});

describe("the runner's own refusals", () => {
  const silent = 'throw new Error("ran");\n';
  const refusal = (ran, reason, code) => {
    const json = result(ran);
    assert.deepEqual([json.outcome, json.reason, ran.status], ["refused", reason, code]);
    assert.ok(ran.stderr.trim().length > 0, "says why");
    assert.doesNotMatch(ran.stderr, /Error: ran/);
    return json;
  };

  it("refuses another version under --pinned, naming the copy's", () => {
    const json = refusal(run(repoWith("9.9.9", silent), ["--pinned", "check", "--app", "apps/web"]), "other-version", 3);
    assert.equal(json.loupeVersion, "9.9.9");
  });

  it("leaves a --json that --app would take where it is, so nothing runs", () => {
    refusal(run(repoWith(FIRST_JSON_VERSION, silent), ["init", "--app", "--json", "apps/web"]), "bad-flag", 4);
  });

  it("refuses a ledger it won't run from", () => {
    const repo = repoWith(FIRST_JSON_VERSION, silent, { ledger: { ...installed, loupe: { version: "latest" } } });
    refusal(run(repo, ["doctor"]), "unusable-ledger", 4);
  });

  it("tells an --app that names no folder from one that leads out of the repo", () => {
    const repo = repoWith(FIRST_JSON_VERSION, silent);
    refusal(run(repo, ["check", "--app"]), "bad-flag", 4);
    refusal(run(repo, ["check", "--app", ".."]), "outside-repo", 4);
  });
});
