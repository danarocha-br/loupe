// The recorder's canned Save (`save.ts`): a 409 built from the checkout's `tokens.ts`, a scale's step
// moved 4 up from what it was tweaked from, and nothing written; a Save it can't move is a 423.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { cannedSave, moveStep, SAVE_PATH } from "./save.ts";

/** This checkout, two folders up from `fixture/visual`. */
const ROOT = join(import.meta.dirname, "../../..");
const TOKENS = readFileSync(join(ROOT, "packages/ui/src/tokens.ts"), "utf8");

test("routes the path the shell sends a Save to, so no run's Save reaches the server", () => {
  const hot = readFileSync(join(ROOT, "packages/ui/workbench/shell/hot.ts"), "utf8");
  assert.match(hot, new RegExp(`export const SAVE_PATH = "${SAVE_PATH}";`));
});

test("moves a scale's step in its own block, and only there", () => {
  const moved = moveStep(TOKENS, "space-lg", 10, 14);
  assert.ok(moved);
  const space = moved.slice(moved.indexOf("export const SPACE = {"));
  assert.match(space.slice(0, space.indexOf("};")), /\n {2}lg: 14,/);
  assert.equal(moved.split("\n").length, TOKENS.split("\n").length);
  assert.equal(moveStep(TOKENS, "space-lg", 11, 15), null);
  assert.equal(moveStep(TOKENS, "nothing-lg", 10, 14), null);
});

test("answers a Save of a step 409, with the file's text and the value there now", () => {
  const records = [{ kind: "token-value", target: "height-lg", theme: null, from: 36, to: 44 }];
  const { status, body } = cannedSave(ROOT, JSON.stringify({ records }));
  assert.equal(status, 409);
  const answer = body as { outcome: string; moved: unknown[]; files: { file: string; text: string }[] };
  assert.equal(answer.outcome, "moved");
  assert.deepEqual(answer.moved, [{ file: "packages/ui/src/tokens.ts", token: "height-lg", now: "40" }]);
  assert.equal(answer.files[0]?.text, moveStep(TOKENS, "height-lg", 36, 40));
  // Nothing written.
  assert.equal(readFileSync(join(ROOT, "packages/ui/src/tokens.ts"), "utf8"), TOKENS);
});

test("answers a Save it can't move 423, and a body that isn't one too", () => {
  assert.deepEqual(cannedSave(ROOT, JSON.stringify({ records: [{ kind: "prop", target: "size", from: "md" }] })), { status: 423, body: { outcome: "busy" } });
  assert.deepEqual(cannedSave(ROOT, "nope"), { status: 423, body: { outcome: "busy" } });
});
