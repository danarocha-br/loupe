import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

// What the install skill promises about its own text: the words it branches on are the ones `loupe init` prints.

const plugin = fileURLToPath(new URL("..", import.meta.url));
const repo = path.resolve(plugin, "../..");
// Lines wrap in the file; a quote is one run of words.
const skill = readFileSync(path.join(plugin, "skills/install/SKILL.md"), "utf8").replace(/\s+/g, " ");
const init = readFileSync(path.join(repo, "packages/loupe/src/init/command.ts"), "utf8");

describe("the install skill", () => {
  it("says what to do when `loupe init` stops at generate, in the words init prints", () => {
    for (const words of ["loupe generate failed.", "it picks up where it stopped", "--allow-dirty"]) {
      assert.ok(skill.includes(words), `the skill no longer says: ${words}`);
      assert.ok(init.includes(words), `loupe init no longer prints "${words}", which the skill depends on`);
    }
  });

  it("hands a conflict inside packages/loupe to the designer, and takes the retry's flag from init's last line", () => {
    for (const words of ["is the designer's to restore with git or move aside", "exactly the flag it names", "keep the dirty-tree rule"]) {
      assert.ok(skill.includes(words), `the skill no longer says: ${words}`);
    }
    // The flags it may name are the ones init puts on that line.
    for (const flag of ["--allow-dirty", "--adopt"]) assert.ok(init.includes(`" ${flag}"`), `loupe init no longer names ${flag}`);
    assert.ok(init.includes("run loupe init${flag} again"), "loupe init no longer ends with its retry line");
  });
});
