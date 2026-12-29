// The patterns' sample words against panel-view's own (ADR 0012): the samples spell the
// words out, so the patterns, their tests and their workbench import nothing from
// panel-view. This keeps the copy honest: each bundle equals the constant `panelView()`'s
// views pass, value for value, and each of its functions says the same for the same input.

import { describe, expect, it } from "vitest";
import { STATUSES, STRIP_COVERED, STRIP_MARKS_HIDDEN, STRIP_PICK_MANY, STRIP_PICK_ONE, TAGS, TO_READ_PROPS, WORDS } from "@loupe/patterns/testing";
import { REPO_ROOT } from "../../command-line.js";
import { LAUNCHER_WORDS, OUTLINE_WORDS, SHEET_WORDS } from "./chrome.js";
import type { StripState } from "./types.js";
import { COMMAND_WORDS, COPY_WORDS, FOOTER_WORDS, HEADER_WORDS, INSPECTOR_WORDS, inspectOnlyTag, LIST_WORDS, NOT_GENERATED, TAGS as PANEL_TAGS, stripView, SUPPORTED, toReadProps } from "./words.js";

const REAL: Record<keyof typeof WORDS, unknown> = {
  inspector: INSPECTOR_WORDS,
  list: LIST_WORDS,
  header: HEADER_WORDS,
  footer: FOOTER_WORDS,
  copy: COPY_WORDS,
  command: COMMAND_WORDS,
  launcher: LAUNCHER_WORDS,
  sheet: SHEET_WORDS,
  outline: OUTLINE_WORDS,
};

/** What each function in the words is called with, by its path: every one needs a probe, or the test fails. */
const PROBES: Record<string, unknown[][]> = {
  "inspector.change": [[1], [12]],
  "list.change": [[1], [12]],
  "inspector.hold": [["open"]],
  "inspector.was": [['"ghost"'], ["mixed"], ["not set"]],
  "footer.offer.reset": [[1], [2]],
  "footer.offer.discard": [[1], [3]],
  "footer.offer.keep": [[1], [3]],
  "footer.confirm.heading": [["/billing"], [null]],
  "footer.confirm.elsewhere": [["/settings"]],
  "footer.confirm.sentence": [
    [{ changes: 1, heldOpen: 0, review: 0 }],
    [{ changes: 0, heldOpen: 1, review: 0 }],
    [{ changes: 0, heldOpen: 0, review: 1 }],
    [{ changes: 2, heldOpen: 1, review: 0 }],
    [{ changes: 2, heldOpen: 1, review: 1 }],
    [{ changes: 0, heldOpen: 2, review: 3 }],
  ],
  "copy.copiedText": [["Quieter menus"]],
  "command.copiedText": [["pnpm exec loupe generate"]],
  "list.held.keepName": [["All from app/billing/invite-form.tsx › InviteForm › Button[1]"]],
  "list.held.discardName": [["All from app/billing/invite-form.tsx › InviteForm › Button[1]"]],
  "copy.notCopiedText": [
    ["The page isn’t focused.", true],
    ["The page isn’t focused.", false],
  ],
  "launcher.title": [["⌘."]],
  "outline.size": [[32, 32]],
};

/**
 * The words as plain data: each function replaced by what it returns for its probes, so two
 * bundles compare by what they say. A function with no probe throws: both sides would
 * otherwise read the same and pass, whatever the functions said (review of #91).
 */
function said(value: unknown, at: string, probes: Record<string, unknown[][]> = PROBES): unknown {
  if (typeof value === "function") {
    const calls = probes[at];
    if (!calls?.length) throw new Error(`no probe for ${at}`);
    return calls.map((args) => (value as (...args: unknown[]) => unknown)(...args));
  }
  if (Array.isArray(value)) return value.map((item, index) => said(item, `${at}.${index}`, probes));
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, said(item, `${at}.${key}`, probes)]));
  }
  return value;
}

describe("the patterns' sample words", () => {
  it("say where to run a command as panel-view does", () => {
    expect(TO_READ_PROPS).toBe(toReadProps({ text: "pnpm exec loupe generate", from: REPO_ROOT }));
  });

  it("spell out a bundle for each of panel-view's", () => {
    expect(Object.keys(WORDS).sort()).toEqual(Object.keys(REAL).sort());
  });

  it.each(Object.keys(REAL) as (keyof typeof WORDS)[])("say what panel-view's %s words say", (name) => {
    expect(said(WORDS[name], name)).toEqual(said(REAL[name], name));
  });

  it("refuses a function it has no probe for, rather than passing it unread", () => {
    const words = { title: (name: string) => `Show ${name}` };
    expect(() => said(words, "probe", {})).toThrow("no probe for probe.title");
    expect(() => said(words, "probe", { "probe.title": [] })).toThrow("no probe for probe.title");
    expect(said(words, "probe", { "probe.title": [["Loupe"]] })).toEqual({ title: ["Show Loupe"] });
  });

  it("spell out every tag panel-view writes, and each status verdict, as the Marks page draws them", () => {
    expect(TAGS).toEqual(Object.values(PANEL_TAGS));
    expect(STATUSES.slice(0, 3)).toEqual([SUPPORTED, inspectOnlyTag("no-adapter"), NOT_GENERATED]);
  });

  it("spell out each strip as panel-view's `stripView()` builds it: its kind, its line, its aside and its second line", () => {
    const still: StripState = { picking: false, mode: "one", covered: false, marksHidden: false };
    expect(stripView({ ...still, picking: true })).toEqual(STRIP_PICK_ONE);
    expect(stripView({ ...still, picking: true, mode: "many" })).toEqual(STRIP_PICK_MANY);
    expect(stripView({ ...still, covered: true })).toEqual(STRIP_COVERED);
    expect(stripView({ ...still, marksHidden: true })).toEqual(STRIP_MARKS_HIDDEN);
  });

  it("would catch a word that drifted", () => {
    const stale = { ...WORDS.footer, offer: { ...WORDS.footer.offer, reset: (count: number) => `Reset ${count}` } };
    expect(said(stale, "footer")).not.toEqual(said(FOOTER_WORDS, "footer"));
  });
});
