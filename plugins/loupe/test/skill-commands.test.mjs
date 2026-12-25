import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

// The command an `install` step runs is the Result's, chosen by the repo's package manager. A skill names one
// only for a Loupe too old to carry the command.

const plugin = fileURLToPath(new URL("..", import.meta.url));
const SKILLS = ["install", "upgrade", "remove", "doctor"];
const FALLBACK = "with none, or one without `next[].argv` (from a Loupe too old to carry it), it is `pnpm install` at the repo root.";
/** Lines wrap in the file; a quote is one run of words. */
const text = (skill) => readFileSync(path.join(plugin, "skills", skill, "SKILL.md"), "utf8").replace(/\s+/g, " ");

describe("the skills' install", () => {
  it("runs the Result's command where the Result says, with one fallback", () => {
    for (const skill of SKILLS) {
      assert.ok(text(skill).includes("run `next[].argv` (the program, then its arguments) in `next[].cwd`"), skill);
      assert.ok(text(skill).includes(FALLBACK), `${skill}: the fallback`);
    }
  });

  it("names no package manager but in that fallback", () => {
    for (const skill of SKILLS) {
      // A file's name is not a command: pnpm's lockfile and workspace file keep theirs.
      const rest = text(skill).replace(FALLBACK, "").replace(/pnpm-(lock|workspace)\.yaml/g, "");
      assert.deepEqual(rest.match(/\b(pnpm|npm|npx|yarn|bun)\b.{0,40}/gi) ?? [], [], skill);
    }
  });
});
