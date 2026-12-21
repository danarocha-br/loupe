// What a lenient recording (the base's) does with a step that throws: a missing control skips
// the flow's later scenes as new to the diff; a wait that ran out once its control was there
// (`Unsettled`, Copy Proposal's suggested title) stops the run, so no existing scene goes
// uncompared. No browser: `undriven` decides from the error alone.
// And what the front page's frame wait (`drawn`) fails with: `Unsettled` when the wait ran out,
// Playwright's own error when the browser went from under it. A page of the test's own stands
// in for Playwright's, failing the wait as Playwright does.
// `pnpm --filter @fixture/visual test`.

import assert from "node:assert/strict";
import { test } from "node:test";
import { type Browser, errors, type Page } from "playwright";
import { drawn, Recorder, Unsettled } from "./record.ts";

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

/** A page whose frame wait fails with `error`, as Playwright's `waitForFunction` rejects. */
const failing = (error: Error) => ({ url: () => "http://127.0.0.1:3300/#all", evaluate: async () => undefined, waitForFunction: () => Promise.reject(error) }) as unknown as Page;

test("a frame wait that ran out is `Unsettled`, and names the page", async () => {
  const timeout = new errors.TimeoutError("page.waitForFunction: Timeout 6000ms exceeded.");
  await assert.rejects(drawn(failing(timeout)), (error) => error instanceof Unsettled && error.message === "http://127.0.0.1:3300/#all drew no frame in 6s");
});

test("a browser that went under the frame wait is reported as Playwright said it", async () => {
  const gone = new Error("page.waitForFunction: Target page, context or browser has been closed");
  await assert.rejects(drawn(failing(gone)), (error) => error === gone);
});
