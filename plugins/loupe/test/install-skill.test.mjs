import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

// What the install skill promises to leave to the designer. The words it branches on are `result-words.test.mjs`'s.

const plugin = fileURLToPath(new URL("..", import.meta.url));
const read = (skill) => readFileSync(path.join(plugin, "skills", skill, "SKILL.md"), "utf8").replace(/\s+/g, " ");
const install = read("install");

describe("the install skill", () => {
  it("leaves a conflict inside the Product layer to the designer", () => {
    assert.match(install, /`details\.generate\.refused` inside `<layer>` .{0,120}is the designer's to restore with git or move aside, and you edit nothing there/);
  });

  it("says what each kind of repo gets: a package in a workspace, a folder and one devDependency in a single app", () => {
    const step3 = install.slice(install.indexOf("## 3."), install.indexOf("## 4."));
    assert.ok(step3.includes("in a workspace, create `packages/loupe` (`@repo/loupe`), a committed workspace package"));
    assert.ok(step3.includes("in a single app, instead create `loupe/` in the app, a committed folder that `loupe init` and `loupe generate` write"));
    assert.ok(step3.includes("one devDependency, `@danarocha/loupe` at exactly the pinned version. A production-only install gets nothing of Loupe."));
  });

  it("keeps the dirty-tree rule: --allow-dirty only when asked by name or offered, and on a yes", () => {
    for (const skill of ["install", "upgrade"]) {
      assert.match(read(skill), /Never pass `--allow-dirty` unless the designer asks for it by name/, skill);
    }
    assert.match(install, /include `--allow-dirty`, ask first/);
  });
});
