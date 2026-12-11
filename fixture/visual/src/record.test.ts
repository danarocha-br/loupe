// What a lenient recording (the base's) does with a step that throws: a missing control skips
// the flow's later scenes as new to the diff; a wait that ran out once its control was there
// (`Unsettled`, Copy Proposal's suggested title) stops the run, so no existing scene goes
// uncompared. No browser: `undriven` decides from the error alone.
// `pnpm --filter @fixture/visual test`.

import assert from "node:assert/strict";
import { test } from "node:test";
import type { Browser } from "playwright";
import { Recorder, Unsettled } from "./record.ts";

const SCENES = ["toolbar/dark/09-details", "toolbar/dark/10-marks-hidden"];
const recorder = (lenient: boolean) => new Recorder({} as Browser, "/nowhere", undefined, lenient, "/nowhere");

test("leniently, a control the base predates skips the flow's later scenes", () => {
  const r = recorder(true);
  r.undriven(SCENES[0]!, SCENES, new Error('the Toolbar has no button "Copy with details"'));
  assert.deepEqual(Object.keys(r.skipped), SCENES);
});

test("leniently, a wait that ran out once its control was there stops the run", () => {
  const r = recorder(true);
  const unsettled = new Unsettled("the suggested title never arrived in 30s");
  assert.throws(() => r.undriven(SCENES[0]!, SCENES, unsettled), (error) => error === unsettled);
  assert.deepEqual(r.skipped, {});
});

test("strictly, every error stands", () => {
  const missing = new Error("no such control");
  assert.throws(() => recorder(false).undriven(SCENES[0]!, SCENES, missing), (error) => error === missing);
});
