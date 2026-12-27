import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

// What the remove skill tells the designer is left: `loupe remove` doesn't touch `pnpm-workspace.yaml`, so what an
// install added there for Loupe stays, and only the skill says so.

const plugin = fileURLToPath(new URL("..", import.meta.url));
const repo = path.resolve(plugin, "../..");
// Lines wrap in the file; a quote is one run of words.
const text = readFileSync(path.join(plugin, "skills", "remove", "SKILL.md"), "utf8").replace(/\s+/g, " ");

describe("the remove skill", () => {
  it("says before the yes, and after the removal, that the release-age exclusion stays, and how to take it out", () => {
    // The premise, in the CLI: nothing in it names that setting, so `loupe remove` can't take the item out.
    const source = path.join(repo, "packages/loupe/src");
    const named = readdirSync(source, { recursive: true })
      .filter((file) => file.endsWith(".ts"))
      .filter((file) => readFileSync(path.join(source, file), "utf8").includes("minimumReleaseAgeExclude"));
    assert.deepEqual(named, []);
    const step2 = text.slice(text.indexOf("## 2."), text.indexOf("## 3."));
    assert.ok(step2.includes("leaves what installing Loupe added to `pnpm-workspace.yaml`"));
    const wrapUp = text.slice(text.indexOf("## 5."));
    assert.ok(wrapUp.includes("a `minimumReleaseAgeExclude` item that names `@danarocha/loupe`"));
    assert.ok(wrapUp.includes("delete that item from the list, and the `minimumReleaseAgeExclude` key with it when no other item is left"));
  });
});
