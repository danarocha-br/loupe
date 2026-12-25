import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, describe, it } from "node:test";
import { findRoot } from "../scripts/ledger.mjs";
import { chooseCommand, inspectRepo, splitApp } from "../scripts/loupe.mjs";
import { LOUPE_VERSION } from "../scripts/pin.mjs";

const repo = realpathSync(mkdtempSync(path.join(tmpdir(), "loupe-runner-")));
after(() => rmSync(repo, { recursive: true, force: true }));

function write(rel, value) {
  const file = path.join(repo, rel);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, typeof value === "string" ? value : JSON.stringify(value));
}

write("pnpm-workspace.yaml", "packages:\n  - apps/*\n");
mkdirSync(path.join(repo, "apps/app/app"), { recursive: true });

describe("the loupe runner", () => {
  it("finds the workspace root from below it", () => {
    assert.equal(findRoot(path.join(repo, "apps/app/app")), repo);
  });

  it("reads --app in both spellings, the last one and its value, as loupe's parsers do, and keeps the rest", () => {
    assert.equal(splitApp(["init", "--app", "apps/app"]).app, "apps/app");
    assert.equal(splitApp(["init", "--app=apps/web"]).app, "apps/web");
    assert.equal(splitApp(["doctor"]).app, undefined);
    assert.deepEqual(splitApp(["check", "--app", "apps/a", "--app=apps/b", "--x"]), { app: "apps/b", others: ["check", "--x"] });
    assert.deepEqual(splitApp(["status", "--app", "--app", "apps/c"]), { app: "--app", others: ["status", "apps/c"] });
    assert.deepEqual(splitApp(["bump", "--app", "apps/a", "--app"]), { app: "", others: ["bump"] });
  });

  it("fetches the pinned release with pnpm before anything is installed, never latest", () => {
    const choice = chooseCommand({ args: ["check"], pinned: true, packageManager: "pnpm", ...inspectRepo(repo, ["check"]) });
    assert.equal(choice.tool, "pnpm");
    assert.equal(choice.fetch, `@danarocha/loupe@${LOUPE_VERSION}`);
    assert.deepEqual(choice.argv, ["check"]);
  });

  it("runs the app's own copy once it is installed, found through the ledger's app", () => {
    write("packages/loupe/loupe.ledger.json", { loupe: { version: "0.0.1" }, productLayer: { app: "apps/app" } });
    write("apps/app/node_modules/@danarocha/loupe/package.json", { name: "@danarocha/loupe", version: "0.0.1", bin: { loupe: "dist/bin.js" } });
    write("apps/app/node_modules/@danarocha/loupe/dist/bin.js", "");
    const seen = inspectRepo(repo, ["doctor"]);
    assert.equal(seen.app, "apps/app");
    assert.deepEqual(seen.local, {
      version: "0.0.1",
      bin: path.join(repo, "apps/app/node_modules/@danarocha/loupe/dist/bin.js"),
    });
    const choice = chooseCommand({ args: ["doctor"], pinned: false, ...seen });
    assert.equal(choice.command, process.execPath);
    assert.deepEqual(choice.argv, [seen.local.bin, "doctor"]);
  });

  it("refuses, under --pinned, a copy of another version", () => {
    const choice = chooseCommand({
      args: ["init"],
      pinned: true,
      app: "apps/app",
      local: { version: "0.0.1", bin: "/x/bin.js" },
      pin: "0.0.2",
    });
    assert.match(choice.refuse, /already has @danarocha\/loupe 0\.0\.1; this plugin installs 0\.0\.2/);
  });

  it("reads a copy whose package.json was saved with a byte order mark", () => {
    const manifest = "apps/app/node_modules/@danarocha/loupe/package.json";
    write("packages/loupe/loupe.ledger.json", { loupe: { version: "0.0.1" }, productLayer: { app: "apps/app" } });
    write("apps/app/node_modules/@danarocha/loupe/dist/bin.js", "");
    write(manifest, `\uFEFF${JSON.stringify({ name: "@danarocha/loupe", version: "0.0.1", bin: { loupe: "dist/bin.js" } })}`);
    assert.equal(inspectRepo(repo, ["doctor"]).local.version, "0.0.1");
  });

  it("falls back to the ledger's version, not the pin, when the copy is missing", () => {
    const choice = chooseCommand({
      args: ["remove"],
      pinned: false,
      app: "apps/app",
      ledgerVersion: "0.0.1",
      packageManager: "pnpm",
      pin: "0.0.2",
    });
    assert.equal(choice.fetch, "@danarocha/loupe@0.0.1");
    assert.deepEqual(choice.argv, ["remove"]);
  });
});
