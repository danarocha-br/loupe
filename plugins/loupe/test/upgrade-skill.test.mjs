import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { readLf } from "../../../packages/loupe/test/any-system.mjs";

// What the upgrade skill promises to do: it runs the CLI only through the runner, installs again after `init` in a
// workspace, and makes no commit but the version bump. The words it branches on are `result-words.test.mjs`'s.

const plugin = fileURLToPath(new URL("..", import.meta.url));
const repo = path.resolve(plugin, "../..");
const raw = (skill) => readFileSync(path.join(plugin, "skills", skill, "SKILL.md"), "utf8");
const upgrade = raw("upgrade");
// Lines wrap in the file; a quote is one run of words.
const text = upgrade.replace(/\s+/g, " ");
const step6 = text.slice(text.indexOf("## 6."), text.indexOf("## 7."));

/** Every non-test source file of the CLI, whichever module holds the message today. */
function cliSource() {
  const out = [];
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const file = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(file);
      else if (entry.name.endsWith(".ts") && !entry.name.endsWith(".test.ts")) out.push(readLf(file));
    }
  };
  walk(path.join(repo, "packages/loupe/src"));
  return out.join("\n");
}

describe("the upgrade skill", () => {
  it("runs the CLI only through the pinned runner, and the two scripts it names", () => {
    for (const run of [
      "UPGRADE status",
      "UPGRADE bump",
      "LOUPE --pinned check --app <app>",
      "LOUPE --pinned init --app <app>",
      "LOUPE doctor",
      'lockfile.mjs" report --base HEAD',
    ]) {
      assert.ok(text.includes(run), `the skill doesn't run: ${run}`);
    }
    assert.ok(text.includes('node "${CLAUDE_PLUGIN_ROOT}/scripts/upgrade.mjs"'));
    assert.ok(text.includes('node "${CLAUDE_PLUGIN_ROOT}/scripts/loupe.mjs"'));
  });

  it("installs again after init, before doctor, because init pins the version in the layer's devDependencies", () => {
    // The premise, in the CLI: init writes the Product layer's package.json with the version in devDependencies,
    // and never runs the package manager. If either changes, step 8.1 needs another look.
    const cli = cliSource();
    assert.match(cli, /devDependencies: \{\s*\[NPM_PACKAGE\]: input\.version/);
    assert.ok(cli.includes("It never runs the package manager"), "init no longer says it never runs the package manager");
    const step8 = upgrade.split(/^## 8\./m)[1];
    assert.ok(step8.includes("`devDependencies`"));
    assert.ok(step8.indexOf("Run the install") !== -1 && step8.indexOf("Run the install") < step8.indexOf("`LOUPE doctor`"));
  });

  it("asks for no second install in a single app, whose folder pins nothing, unless init's Result does", () => {
    // The premise, in the CLI: after an upgrade only a package needs one.
    assert.ok(cliSource().includes('const layerToInstall = upgraded && this.place.kind === "package";'));
    const step8 = text.slice(text.indexOf("## 8."));
    assert.ok(step8.includes("In a workspace, `init` rewrote `<layer>/package.json`"));
    assert.ok(step8.includes("run the install only when the last `init`'s `next` has a `step: install`"));
  });

  it("makes one commit, of the files the bump changes", () => {
    const commits = text.match(/git commit [^`]*/g) ?? [];
    assert.deepEqual(commits, ['git commit -m "chore: upgrade Loupe to <new>" -- <app>/package.json <lockfile>']);
    // pnpm can write its release-age exclusion there during the install, so the commit takes it then.
    assert.ok(text.includes("with `pnpm-workspace.yaml` added at the end when that `git status` listed it"));
    assert.ok(text.includes("`git add pnpm-workspace.yaml` first when it is new"));
    const step2 = upgrade.split(/^## 2\./m)[1].split(/^## /m)[0];
    assert.ok(step2.includes("`pnpm-workspace.yaml` has changes"), "the file is clean before the bump");
    const skip = upgrade.split(/^## 6\./m)[1].split(/^1\. /m)[0];
    assert.ok(skip.includes("`pnpm-workspace.yaml` have no uncommitted changes"), "a resume still commits the file");
  });

  it("previews the commit against HEAD, since a staged change goes into it too", () => {
    assert.deepEqual(step6.match(/git diff [^`]*/g), [
      "git diff HEAD -- <app>/package.json",
      "git diff --stat HEAD -- <lockfile>",
      "git diff HEAD -- pnpm-workspace.yaml",
      "git diff HEAD -- <layer>/package.json",
    ]);
  });

  it("commits the layer's package.json with the lockfile, so a resumed run's commit installs on its own", () => {
    // The premise, in the CLI: init rewrites the layer's package.json (after generate succeeds) before it can stop for
    // a manual step or drift, and the resumed run's install puts that in the lockfile.
    assert.match(cliSource(), /run\.releaseHeld\(\);\s+return end\(\.\.\.run\.finish\(\)\);/, "init no longer writes it before it can stop");
    assert.ok(step6.includes("so does `<layer>/package.json` when listed"));
    assert.ok(step6.includes("`<layer>/package.json` added when it was listed above"));
    assert.ok(step6.includes("a commit without it would fail a frozen install"));
  });

  it("lists every changed or new package.json before committing the lockfile", (t) => {
    const command = text.match(/`git (status [^`]*'\*package\.json')`/)[1];
    const root = mkdtempSync(path.join(tmpdir(), "loupe-upgrade-skill-"));
    t.after(() => rmSync(root, { recursive: true, force: true }));
    const write = (file, body) => {
      mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
      writeFileSync(path.join(root, file), body);
    };
    // Without the machine's own git config, whose hooks, signing or ignore file would change what this sees.
    const env = { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1" };
    const git = (...args) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", ...args], { cwd: root, encoding: "utf8", env });
    write(".gitignore", "node_modules\n");
    for (const file of ["package.json", "apps/web/package.json", "packages/loupe/package.json"]) write(file, "{}\n");
    git("init", "-q");
    git("add", "-A");
    git("commit", "-q", "-m", "start");
    for (const file of ["apps/web/package.json", "packages/loupe/package.json", "packages/new/package.json", "node_modules/x/package.json"]) write(file, '{ "private": true }\n');
    const listed = git(...command.replaceAll("'", "").split(" ")).split("\n").filter(Boolean).map((line) => line.slice(3));
    assert.deepEqual(listed.sort(), ["apps/web/package.json", "packages/loupe/package.json", "packages/new/package.json"]);
  });

  it("offers to move aside only a file init writes whole, never one it edits in the repo", () => {
    // The premise, in the CLI: a file left as is is one of the Product layer's, listed under its folder, or a touch
    // point, listed by its own path. No touch point writes a file back that isn't there, and `init` writes a missing
    // Product layer file again. `generate` refuses only files of the layer's.
    const cli = cliSource();
    for (const folder of ["packages/loupe", "loupe"]) assert.ok(cli.includes(`path: "${folder}"`), folder);
    assert.deepEqual(cli.match(/found\.leftAsIs\.push\([^)]*\)/g), ["found.leftAsIs.push(repoPath)", "found.leftAsIs.push(tp.file)"]);
    assert.ok(cli.includes("const repoPath = `${this.place.path}/${file}`;"));
    assert.ok(cli.includes('if (verdict.kind !== "missing" && !(verdict.kind === "intact" && verdict.by === "init")) {'));
    assert.ok(cli.includes('line("+", verdict.kind === "missing" ? (entry ? "restored" : "written") : "updated");'));
    assert.ok(cli.includes("const fromRoot = (f: { file: string }) => `${place.path}/${f.file}`;"));
    const points = path.join(repo, "packages/loupe/src/init/touch-points");
    const modules = readdirSync(points).filter((file) => !["list.ts", "shared.ts"].includes(file));
    assert.deepEqual(modules.sort(), ["biome-config.ts", "next-config.ts", "package-json.ts", "root-layout.ts"], "a touch point the skill may not name");
    for (const file of modules) {
      assert.ok(readFileSync(path.join(points, file), "utf8").includes("{ unexpected: `${file} doesn't exist.` }"), `${file} writes a missing file`);
    }

    const step7 = text.slice(text.indexOf("## 7."), text.indexOf("## 8."));
    const drift = step7.slice(step7.indexOf("`outcome: needs-attention`"), step7.indexOf("`outcome: generate-failed`"));
    const [layer, edited] = drift.slice(drift.indexOf("- under `<layer>/`"), drift.indexOf("- To restore a file")).split("- any other,");
    assert.ok(layer.includes("restore it, or move it aside themselves"));
    assert.ok(edited.includes("the app's root layout, Next config or `package.json`, or the Biome config"));
    assert.ok(edited.includes("restore it, or keep the edit. Never offer to move it aside"));
    assert.equal(drift.match(/move it aside/g).length, 2, "offered for a file of the layer, and refused for the rest");
    assert.ok(step7.slice(step7.indexOf("`outcome: generate-failed`")).includes("Each is under `<layer>/`"));
  });

  it("restores a whole file only when the hand edit is all it would undo", () => {
    const step7 = text.slice(text.indexOf("## 7."), text.indexOf("## 8."));
    const [show, ask] = ["`git diff <commit>^ -- <file>`", "`git restore --source=<commit>^ -- <file>`"].map((s) => step7.indexOf(s));
    assert.ok(show !== -1 && show < ask, `${show}, ${ask}`);
    assert.ok(step7.includes("When that holds the hand edit alone, run"));
    assert.ok(step7.includes("don't restore the whole file: in `<app>/package.json` that takes the version bump back too"));
  });

  it("offers only to restore the one generated file generate says not to delete", () => {
    assert.ok(cliSource().includes('const fix = file === "adapt-list.json"\n    ? "edited by hand since loupe generate wrote it. Restore it with git"'));
    const failed = text.slice(text.indexOf("`outcome: generate-failed`"), text.indexOf("## 8."));
    assert.ok(failed.includes("except `<layer>/adapt-list.json`: offer to restore that one only"));
    // Neither of the other ways is open to it, so a restore that undoes more is still the whole file.
    assert.ok(failed.includes("Restore it whole, as above, even when that undoes more than the hand edit, after saying what else goes."));
  });

  it("points only at steps that exist, in itself and in the install skill", () => {
    const headings = [...upgrade.matchAll(/^## (\d+)\./gm)].map((m) => Number(m[1]));
    assert.deepEqual(headings, headings.map((_, i) => i + 1));
    const own = text.replace(/step \d+ of the install skill/g, "");
    for (const m of own.matchAll(/\bstep (\d+)/g)) assert.ok(headings.includes(Number(m[1])), `step ${m[1]} doesn't exist`);
    assert.match(raw("install"), /^## 7\. Check in the browser/m);
    const install = [...raw("install").matchAll(/^## (\d+)\./gm)].map((m) => Number(m[1]));
    for (const skill of ["upgrade", "doctor"]) {
      for (const m of raw(skill).replace(/\s+/g, " ").matchAll(/\bstep (\d+) of the install skill/g)) {
        assert.ok(install.includes(Number(m[1])), `${skill}: the install skill has no step ${m[1]}`);
      }
    }
  });

  it("sends the designer to the plugin update, not an npm lookup, for a newer Loupe", () => {
    assert.ok(text.includes("claude plugin marketplace update loupe"));
    assert.ok(text.includes("claude plugin update loupe@loupe"));
    for (const lookup of ["npm view", "npm outdated", "npm info"]) assert.equal(text.includes(lookup), false, lookup);
  });
});
