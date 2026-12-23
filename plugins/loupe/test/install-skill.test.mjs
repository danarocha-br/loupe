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
  it("leaves a conflict inside packages/loupe to the designer", () => {
    assert.match(install, /`details\.generate\.refused` inside `packages\/loupe` .{0,120}is the designer's to restore with git or move aside, and you edit nothing there/);
  });

  it("keeps the dirty-tree rule: --allow-dirty only when asked by name or offered, and on a yes", () => {
    for (const skill of ["install", "upgrade"]) {
      assert.match(read(skill), /Never pass `--allow-dirty` unless the designer asks for it by name/, skill);
    }
    assert.match(install, /include `--allow-dirty`, ask first/);
  });
});
