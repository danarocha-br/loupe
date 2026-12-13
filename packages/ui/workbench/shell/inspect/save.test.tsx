// @vitest-environment jsdom
// Save in Tweak mode (save.tsx, the Save map's S4), as a reader uses it, the server's token in the
// page: "Save…" first in the tweak list's actions, named with its count, `aria-disabled` with its
// reason where nothing can be saved, a copy-only row tagged; its confirm popover, focus on its Save,
// Esc, Cancel and a press outside; "Saving…"; every refusal in its words under `role="alert"`, a moved
// file's text rebasing the tweaks; and once saved, the tweaks cleared, other frames rebased, the list's
// status line and focus back on "Save…". A swap (S5): each one it leaves to copy tagged with why, the
// popover saying what else a saved one moves, a saved one held on its boards and every other frame's
// rebased on what Save wrote. The server is a stubbed `fetch`, answering as `../../save.ts` does; what it
// writes is `save.test.ts`'s, beside it.

import { within } from "@testing-library/dom";
import { userEvent } from "@testing-library/user-event";
import axe from "axe-core";
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Button } from "../../../src/index.js";
import * as TOKENS from "../../../src/tokens.js";
import { SAVE_HEADER, SAVE_PATH, SAVE_TOKEN_META, type SaveAnswer } from "../hot.js";
import { Example, type Page, Workbench } from "../index.js";
import { lineAt } from "./copy/index.js";
import type { TokenSwapTweak, TweakRecord } from "./copy/record.js";
import { UI_TOKENS } from "./copy/tokens-source.js";
import { PartPanel } from "./panel.js";
import type { Part } from "./parts.js";
import type { Read } from "./reading.js";
import { nothingWords, refusalOf, type SaveTweaking, saveToken } from "./save.js";
import { resolveSources } from "./sources.js";
import { fileText, refresh, type TokenValues } from "./store.js";
import type { Formula, TracedValue } from "./trace.js";
import type { Tweaking } from "./tweak.js";
import { forgetHeld, heldSwaps, HOLD_MS, holdSwap, noteStylesheet, stylesheetDrawn } from "./tweaks/held.js";
import { forgetTweaks, resetAll, resetTweak, setPropTweak, setSwapTweak, setTweak, tweaksOf, useTweaks } from "./tweaks/state.js";
import { freshView } from "./view.fixture.js";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** `@loupe/ui`'s `tokens.ts` as Vite served it. */
const SERVED = fileText(UI_TOKENS) as string;
const SOURCES = resolveSources([{ from: "packages/ui/workbench/", tokens: { "../src/tokens.ts": SERVED } }]);
const FRAME = "button/variants";
const OTHER = "button/sizes";
const PART = { name: "Button", theme: "light" as const, path: [0] };
const TOKEN = "f".repeat(64);
const BUTTON_CSS = "packages/ui/src/button/button.css";
const BUTTON_TEXT = Object.values(import.meta.glob<string>("../../../src/button/button.css", { query: "?raw", import: "default", eager: true }))[0] as string;
/** `button.css`'s md rule, whose corners the swaps below write. */
const MD_LINE = BUTTON_TEXT.split("\n").findIndex((line) => line.startsWith('[data-button][data-size="md"]')) + 1;

/** `tokens.ts` with `HEIGHT`'s `lg` at `now`, and the module's values with it. */
function heightAt(now: number): { text: string; values: TokenValues } {
  const at = SERVED.indexOf("export const HEIGHT");
  const found = SERVED.indexOf("  lg: 36,", at);
  if (at < 0 || found < 0) throw new Error("No HEIGHT's lg in tokens.ts");
  const text = `${SERVED.slice(0, found)}  lg: ${now},${SERVED.slice(found + "  lg: 36,".length)}`;
  return { text, values: { ...TOKENS, HEIGHT: { ...TOKENS.HEIGHT, lg: now } } as unknown as TokenValues };
}

const one = (token: string): Formula => ({ terms: [{ token, times: 1 }], constant: 0 });
/** A Button's reading: 36 high, by `height-lg`. */
const READ: Read = {
  trace: { values: [{ property: "height", value: "36px", tokens: ["height-lg"], formula: one("height-lg"), literal: false } satisfies TracedValue], tokens: {}, animating: false },
  explained: [],
};

HTMLDialogElement.prototype.showModal ??= () => {};
HTMLDialogElement.prototype.close ??= () => {};

let container: HTMLElement | undefined;
let root: Root | undefined;
let said: string[] = [];
let opened: { file: string; line: number }[] = [];
let held: (() => void) | undefined;
let writeText = vi.fn(async (_text: string) => {});
/** The values the store's next load of `tokens.ts` gives: what the test's answer wrote. */
let loaded: TokenValues = TOKENS as unknown as TokenValues;

const SAVE: SaveTweaking = {
  token: TOKEN,
  frame: "button/variants",
  workbench: "@loupe/ui",
  refresh: (files) => refresh(files, async () => loaded),
  open: (where) => opened.push(where),
  holdEscape: (close) => {
    held = close;
  },
};

/** The panel of a Button, as the view makes it, with Save where `save` is given. */
function Harness({ save }: { save?: SaveTweaking }) {
  const tweaks = useTweaks(FRAME);
  const [on, setOn] = useState(false);
  const [part] = useState<Part>({ name: "Button", kind: "Primitive", builtFrom: [], element: document.createElement("button"), children: [] });
  const tweaking: Tweaking = {
    on,
    onSwitch: setOn,
    tweaks,
    users: new Map([["height-lg", 2]]),
    set: (edit, to) => setTweak(FRAME, { token: edit.token, field: edit.field, from: edit.from, to, part: PART }),
    setStep: () => {},
    reset: (key) => resetTweak(FRAME, key),
    resetAll: () => resetAll(FRAME),
    choose: () => {},
    onActive: () => {},
    context: { files: { [UI_TOKENS]: fileText(UI_TOKENS) as string, [BUTTON_CSS]: BUTTON_TEXT }, title: "Button, Variants" },
    ...(save ? { save } : {}),
  };
  return <PartPanel part={part} light={READ} dark={READ} sources={SOURCES} say={(words) => said.push(words)} tweaking={tweaking} />;
}

async function drawPanel(save: SaveTweaking | null = SAVE) {
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  await act(async () => root?.render(<Harness save={save ?? undefined} />));
  return within(container);
}

/** The panel, its list of tweaks open. */
async function drawList(save?: SaveTweaking | null) {
  const panel = await drawPanel(save);
  await userEvent.click(panel.getByRole("button", { name: /^\d+ tweaks?$/ }));
  return panel;
}

/** The server answering every Save with `answer`, at `status`; the requests it took. */
function answering(status: number, answer: SaveAnswer) {
  const fetch = vi.fn(async (_url: string, _init?: RequestInit) => Response.json(answer, { status }));
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

/** The records a request sent. */
const sentIn = (fetch: ReturnType<typeof answering>, at = 0) => (JSON.parse(fetch.mock.calls[at]?.[1]?.body as string) as { records: TweakRecord[] }).records;

const tweakHeight = (frame = FRAME, to = 40) => setTweak(frame, { token: "height-lg", from: 36, to, part: PART });
const tweakSize = () => setPropTweak(FRAME, { prop: "size", from: "md", to: "sm", part: PART });

const popover = (panel: ReturnType<typeof within>) => panel.getByRole("dialog");
const saveButton = (panel: ReturnType<typeof within>) => panel.getByRole("button", { name: /^Save( \d+ (of \d+ )?tweaks?)?…$/ });

async function noAxe() {
  const results = await axe.run(container as HTMLElement, { rules: { "color-contrast": { enabled: false } } });
  expect(results.violations).toEqual([]);
}

beforeEach(() => {
  freshView();
  said = [];
  opened = [];
  held = undefined;
  loaded = TOKENS as unknown as TokenValues;
  writeText = vi.fn(async (_text: string) => {});
  Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
  vi.stubGlobal("matchMedia", (query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} }));
});

afterEach(async () => {
  act(() => root?.unmount());
  container?.remove();
  act(() => forgetTweaks());
  act(() => forgetHeld());
  vi.unstubAllGlobals();
  vi.useRealTimers();
  // The store as the page loaded it, for the next test.
  await refresh({ [UI_TOKENS]: SERVED, [BUTTON_CSS]: BUTTON_TEXT }, async () => TOKENS as unknown as TokenValues);
});

describe("Save's button", () => {
  it("reads the server's token from the page's meta, and there is none without it", () => {
    expect(saveToken()).toBeUndefined();
    const meta = Object.assign(document.createElement("meta"), { name: SAVE_TOKEN_META, content: TOKEN });
    document.head.append(meta);
    expect(saveToken()).toBe(TOKEN);
    meta.remove();
  });

  it("isn't there with no server to save through", async () => {
    tweakHeight();
    const panel = await drawList(null);
    expect(panel.queryByRole("button", { name: /^Save/ })).toBeNull();
    expect(panel.getByRole("button", { name: "Copy changes" })).toBeTruthy();
  });

  it("comes first in the list's actions, named with its count, and opens a dialog", async () => {
    tweakHeight();
    const panel = await drawList();
    const actions = [...(container?.querySelectorAll(".wb-tweak-actions > button") ?? [])].map((button) => button.textContent);
    expect(actions).toEqual(["Save…", "Copy changes", "Copy as JSON", "Reset all"]);
    const save = panel.getByRole("button", { name: "Save 1 tweak…" });
    expect(save.getAttribute("aria-haspopup")).toBe("dialog");
    expect(save.getAttribute("aria-expanded")).toBe("false");
    expect(save.hasAttribute("aria-disabled")).toBe(false);
  });

  it("counts what it saves among the tweaks, and tags a copy-only row with why, in its name", async () => {
    tweakHeight();
    tweakSize();
    const panel = await drawList();
    expect(panel.getByRole("button", { name: "Save 1 of 2 tweaks…" })).toBeTruthy();
    const list = panel.getByRole("list", { name: "Tweaks" });
    expect(within(list).getAllByRole("button").map((button) => button.textContent)).toEqual(["height-lg 36 → 40Button", "size md → smButtoncopy only: a prop"]);
  });

  it("keeps a token the tokens files don't place to copy, tagged, and saves the rest", async () => {
    tweakHeight();
    setTweak(FRAME, { token: "height-nowhere", from: 36, to: 44, part: PART });
    const fetch = answering(200, { outcome: "saved", files: [{ file: UI_TOKENS, text: heightAt(40).text, lines: 1 }], designMd: [] });
    loaded = heightAt(40).values;
    const panel = await drawList();
    const list = panel.getByRole("list", { name: "Tweaks" });
    expect(within(list).getAllByRole("button").map((button) => button.textContent)).toEqual(["height-lg 36 → 40Button", "height-nowhere 36 → 44Buttoncopy only: not in the tokens files"]);
    await userEvent.click(panel.getByRole("button", { name: "Save 1 of 2 tweaks…" }));
    expect(popover(panel).textContent).toContain("Stays to copy: height-nowhere 36 → 44 (not in the tokens files)");
    await userEvent.click(within(popover(panel)).getByRole("button", { name: "Save" }));
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
    expect(sentIn(fetch).map((record) => record.kind === "token-value" && [record.target, record.to])).toEqual([["height-lg", 40]]);
    await vi.waitFor(() => expect(tweaksOf(FRAME).map((tweak) => tweak.record.kind === "token-value" && tweak.record.target)).toEqual(["height-nowhere"]));
  });

  it("is aria-disabled with its reason where nothing can be saved, and opens nothing", async () => {
    tweakSize();
    const panel = await drawList();
    const save = panel.getByRole("button", { name: "Save…" });
    expect(save.getAttribute("aria-disabled")).toBe("true");
    const reason = document.getElementById(save.getAttribute("aria-describedby") as string);
    expect(reason?.textContent).toBe("Nothing here can be saved: a prop is copied.");
    await userEvent.click(save);
    expect(panel.queryByRole("dialog")).toBeNull();
    await noAxe();
  });

  it("says every reason a frame's tweaks stay to copy", () => {
    expect(nothingWords(["a prop", "no rule found"])).toBe("Nothing here can be saved: a prop, and a swap with no rule found, are copied.");
    expect(nothingWords(["a prop", "frame.css isn't saved", "a prop"])).toBe("Nothing here can be saved: a prop, and a swap in frame.css, are copied.");
    expect(nothingWords(["the themes' rules differ", "its rule is swapped twice", "its rule changed: swap it again"])).toBe(
      "Nothing here can be saved: a swap whose themes' rules differ, a swap whose rule is swapped twice, and a swap whose rule changed, are copied.",
    );
  });
});

describe("Save's confirm popover", () => {
  it("names what it saves and where, with Save focused, and what stays to copy", async () => {
    tweakHeight();
    tweakSize();
    const panel = await drawList();
    await userEvent.click(saveButton(panel));
    const dialog = panel.getByRole("dialog", { name: "Save 1 tweak" });
    expect(saveButton(panel).getAttribute("aria-expanded")).toBe("true");
    expect(saveButton(panel).getAttribute("aria-controls")).toBe(dialog.id);
    expect(within(dialog).getByRole("listitem").textContent).toBe("height-lg 36 → 40 (also moves 2 parts)");
    expect(dialog.textContent).toContain("To ui/src/tokens.ts");
    // `@loupe/patterns`' workbench draws `@loupe/ui`'s tokens: it reloads on a write it didn't make.
    expect(dialog.textContent).toContain("Also reloads the @loupe/patterns workbench if it's open; its unsaved tweaks there are lost.");
    expect(dialog.textContent).toContain("Stays to copy: size md → sm (a prop)");
    expect(document.activeElement).toBe(within(dialog).getByRole("button", { name: "Save" }));
    expect(within(dialog).getByRole("alert").textContent).toBe("");
    expect(held).toBeTypeOf("function");
    await noAxe();
  });

  it("closes alone by Esc, focus back on Save…, and holds the view's Esc while it stands", async () => {
    tweakHeight();
    const panel = await drawList();
    await userEvent.click(saveButton(panel));
    await userEvent.keyboard("{Escape}");
    expect(panel.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(saveButton(panel));
    expect(held).toBeUndefined();
    // The view's Esc, its dialog's `cancel`, reaches the popover through what it holds.
    await userEvent.click(saveButton(panel));
    act(() => held?.());
    expect(panel.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(saveButton(panel));
  });

  it("closes by Cancel, focus back on Save…, and by a press outside it", async () => {
    tweakHeight();
    const panel = await drawList();
    await userEvent.click(saveButton(panel));
    await userEvent.click(within(popover(panel)).getByRole("button", { name: "Cancel" }));
    expect(panel.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(saveButton(panel));
    await userEvent.click(saveButton(panel));
    await userEvent.click(panel.getByRole("list", { name: "Tweaks" }));
    expect(panel.queryByRole("dialog")).toBeNull();
    expect(tweaksOf(FRAME)).toHaveLength(1);
  });
});

describe("A Save", () => {
  it("sends the savable records alone, with the token, and clears what it saved: the status line, No tweaks, focus on Save…", async () => {
    tweakHeight();
    const saved = heightAt(40);
    loaded = saved.values;
    const fetch = answering(200, { outcome: "saved", files: [{ file: UI_TOKENS, text: saved.text, lines: 1 }], designMd: [{ token: "height-lg", entry: "height.lg" }] });
    const panel = await drawList();
    await userEvent.click(saveButton(panel));
    await userEvent.click(within(popover(panel)).getByRole("button", { name: "Save" }));
    await vi.waitFor(() => expect(panel.queryByRole("dialog")).toBeNull());

    const [url, init] = fetch.mock.calls[0] ?? [];
    expect(url).toBe(SAVE_PATH);
    expect(init?.method).toBe("POST");
    expect((init?.headers as Record<string, string>)[SAVE_HEADER]).toBe(TOKEN);
    expect(sentIn(fetch).map((record) => [record.kind, record.target, record.from, record.to])).toEqual([["token-value", "height-lg", 36, 40]]);

    expect(tweaksOf(FRAME)).toEqual([]);
    expect(panel.getByRole("button", { name: "No tweaks" }).getAttribute("aria-expanded")).toBe("true");
    expect(panel.getByRole("status").textContent).toBe("Saved 1 tweak to tokens.ts. DESIGN.md names height-lg: update it to match.");
    const save = saveButton(panel);
    expect(save.getAttribute("aria-disabled")).toBe("true");
    expect(document.activeElement).toBe(save);
    // Saving… is said only past a second: a quick Save says only what it saved.
    expect(said).not.toContain("Saving…");
    // The file's name opens it, at the line Save changed.
    await userEvent.click(panel.getByRole("button", { name: "Open tokens.ts" }));
    expect(opened).toEqual([{ file: UI_TOKENS, line: SERVED.split("\n").indexOf("  lg: 36,", SERVED.split("\n").findIndex((line) => line.startsWith("export const HEIGHT"))) + 1 }]);
    // The store has the file's text, and its values.
    expect(fileText(UI_TOKENS)).toBe(saved.text);
    await noAxe();
  });

  it("keeps copy-only tweaks, and goes with the list, a new tweak or a Save", async () => {
    tweakHeight();
    tweakSize();
    const saved = heightAt(40);
    loaded = saved.values;
    answering(200, { outcome: "saved", files: [{ file: UI_TOKENS, text: saved.text, lines: 1 }], designMd: [] });
    const panel = await drawList();
    await userEvent.click(saveButton(panel));
    await userEvent.click(within(popover(panel)).getByRole("button", { name: "Save" }));
    await vi.waitFor(() => expect(panel.getByRole("status").textContent).toBe("Saved 1 tweak to tokens.ts."));
    expect(tweaksOf(FRAME).map((tweak) => tweak.key)).toEqual(["prop:size"]);
    expect(panel.getByRole("button", { name: "1 tweak" })).toBeTruthy();
    act(() => tweakHeight(FRAME, 44));
    expect(panel.getByRole("status").textContent).toBe("");
  });

  it("rebases another frame's tweak of the token on what it saved, and clears one the file now holds", async () => {
    tweakHeight();
    tweakHeight(OTHER, 48);
    setTweak("button/other", { token: "height-lg", from: 36, to: 40, part: PART });
    const saved = heightAt(40);
    loaded = saved.values;
    answering(200, { outcome: "saved", files: [{ file: UI_TOKENS, text: saved.text, lines: 1 }], designMd: [] });
    const panel = await drawList();
    await userEvent.click(saveButton(panel));
    await userEvent.click(within(popover(panel)).getByRole("button", { name: "Save" }));
    await vi.waitFor(() => expect(tweaksOf(FRAME)).toEqual([]));
    expect(tweaksOf(OTHER).map(({ record }) => [record.from, record.to])).toEqual([[40, 48]]);
    expect(tweaksOf("button/other")).toEqual([]);
  });

  it("says Saving… past a second, its Save aria-disabled and the popover busy, and says the outcome in the status line once closed", async () => {
    tweakHeight();
    const saved = heightAt(40);
    loaded = saved.values;
    let answer: (response: Response) => void = () => {};
    vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>((resolve) => (answer = resolve))));
    const panel = await drawList();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await userEvent.click(saveButton(panel));
    const dialog = popover(panel);
    await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    const confirm = within(dialog).getByRole("button", { name: "Saving…" });
    expect(confirm.getAttribute("aria-disabled")).toBe("true");
    expect(dialog.getAttribute("aria-busy")).toBe("true");
    expect(said).not.toContain("Saving…");
    act(() => vi.advanceTimersByTime(1000));
    expect(said.at(-1)).toBe("Saving…");
    // Cancel stays live; the write goes on, and its outcome is said in the list.
    await userEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(panel.queryByRole("dialog")).toBeNull();
    await act(async () => answer(Response.json({ outcome: "busy" } satisfies SaveAnswer, { status: 423 })));
    await vi.waitFor(() => expect(panel.getByRole("status").textContent).toBe("Nothing saved: the other workbench is saving. Save again in a moment."));
    expect(tweaksOf(FRAME)).toHaveLength(1);
  });
});

describe("A Save under way", () => {
  it("sends once however many times its Save is pressed", async () => {
    tweakHeight();
    let answer: (response: Response) => void = () => {};
    const fetch = vi.fn(() => new Promise<Response>((resolve) => (answer = resolve)));
    vi.stubGlobal("fetch", fetch);
    const panel = await drawList();
    await userEvent.click(saveButton(panel));
    const confirm = within(popover(panel)).getByRole("button", { name: "Save" });
    await userEvent.click(confirm);
    await userEvent.click(confirm);
    await act(async () => answer(Response.json({ outcome: "busy" } satisfies SaveAnswer, { status: 423 })));
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("says its outcome by the view once the list has closed, and the list opens again without it", async () => {
    tweakHeight();
    let answer: (response: Response) => void = () => {};
    vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>((resolve) => (answer = resolve))));
    const panel = await drawList();
    await userEvent.click(saveButton(panel));
    await userEvent.click(within(popover(panel)).getByRole("button", { name: "Save" }));
    await userEvent.click(panel.getByRole("button", { name: "1 tweak" }));
    expect(panel.queryByRole("list", { name: "Tweaks" })).toBeNull();
    await act(async () => answer(Response.json({ outcome: "busy" } satisfies SaveAnswer, { status: 423 })));
    await vi.waitFor(() => expect(said.at(-1)).toBe("Nothing saved: the other workbench is saving. Save again in a moment."));
    await userEvent.click(panel.getByRole("button", { name: "1 tweak" }));
    expect(panel.getByRole("status").textContent).toBe("");
  });
});

describe("A Save refused", () => {
  /** The panel, its popover open and its Save pressed: the popover, standing with the refusal. */
  async function refused() {
    const panel = await drawList();
    await userEvent.click(saveButton(panel));
    const dialog = popover(panel);
    await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await vi.waitFor(() => expect(within(dialog).getByRole("alert").textContent).not.toBe(""));
    return { panel, dialog, alert: within(dialog).getByRole("alert"), confirm: within(dialog).getByRole("button", { name: "Save" }) };
  }

  it("names a file that moved and its value there now, takes its text and rebases the tweaks: Save again writes what is shown", async () => {
    tweakHeight();
    const moved = heightAt(38);
    loaded = moved.values;
    const fetch = answering(409, { outcome: "moved", moved: [{ file: UI_TOKENS, token: "height-lg", now: "38" }], files: [{ file: UI_TOKENS, text: moved.text }] });
    const { dialog, alert, confirm } = await refused();
    expect(alert.textContent).toBe("Nothing saved: tokens.ts changed since this view read it. height-lg is 38 there now, not 36.");
    expect(document.activeElement).toBe(confirm);
    expect(confirm.hasAttribute("aria-disabled")).toBe(false);
    expect(tweaksOf(FRAME).map(({ record }) => [record.from, record.to])).toEqual([[38, 40]]);
    await vi.waitFor(() => expect(within(dialog).getByRole("listitem").textContent).toBe("height-lg 38 → 40 (also moves 2 parts)"));
    await vi.waitFor(() => expect(fileText(UI_TOKENS)).toBe(moved.text));
    await noAxe();
    // Save again sends the tweak as it is now, from what the file holds.
    await userEvent.click(confirm);
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
    expect(sentIn(fetch, 1).map((record) => [record.from, record.to])).toEqual([[38, 40]]);
  });

  it("clears a tweak whose value the moved file now holds", async () => {
    tweakHeight();
    const moved = heightAt(40);
    loaded = moved.values;
    answering(409, { outcome: "moved", moved: [{ file: UI_TOKENS, token: "height-lg", now: "40" }], files: [{ file: UI_TOKENS, text: moved.text }] });
    const { confirm } = await refused();
    expect(tweaksOf(FRAME)).toEqual([]);
    expect(confirm.getAttribute("aria-disabled")).toBe("true");
  });

  it("names a file that changed as Save wrote it", () => {
    expect(refusalOf({ outcome: "moved", moved: [{ file: "packages/ui/src/button/button.css" }], files: [] }, [], "@loupe/ui")?.words).toBe(
      "Nothing saved: button.css changed as Save was writing. Save again to write what is shown.",
    );
  });

  it("says a stale token in its words, Save aria-disabled, and offers Copy changes", async () => {
    tweakHeight();
    answering(403, { outcome: "forbidden" });
    const { dialog, alert, confirm } = await refused();
    expect(alert.textContent).toBe("Nothing saved: the workbench's server has restarted since this page loaded. Copy your changes, then reload. Copy changes");
    expect(confirm.getAttribute("aria-disabled")).toBe("true");
    expect(document.activeElement).toBe(confirm);
    await userEvent.click(within(alert).getByRole("button", { name: "Copy changes" }));
    await vi.waitFor(() => expect(writeText).toHaveBeenCalledTimes(1));
    expect(writeText.mock.calls[0]?.[0]).toContain("- height-lg 36 → 40");
    expect(tweaksOf(FRAME)).toHaveLength(1);
    expect(within(dialog).queryByRole("button", { name: "Saving…" })).toBeNull();
    await noAxe();
  });

  it("says the server didn't answer, and how to start it, Save live", async () => {
    tweakHeight();
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("Failed to fetch"))));
    const { alert, confirm } = await refused();
    expect(alert.textContent).toBe("Nothing saved: the workbench's server didn't answer. Start it with pnpm --filter @loupe/ui dev, then Save again.");
    expect(confirm.hasAttribute("aria-disabled")).toBe(false);
    expect(tweaksOf(FRAME)).toHaveLength(1);
    await noAxe();
  });

  it("says the other workbench is saving, Save live", async () => {
    tweakHeight();
    answering(423, { outcome: "busy" });
    const { alert, confirm } = await refused();
    expect(alert.textContent).toBe("Nothing saved: the other workbench is saving. Save again in a moment.");
    expect(confirm.hasAttribute("aria-disabled")).toBe(false);
    await noAxe();
  });

  it("names a file the server won't write, Save aria-disabled", async () => {
    tweakHeight();
    vi.spyOn(console, "warn").mockImplementation(() => {});
    answering(422, { outcome: "not-savable", file: "packages/ui/workbench/frame.css" });
    const { alert, confirm } = await refused();
    expect(alert.textContent).toBe("Nothing saved: packages/ui/workbench/frame.css isn't a file Save writes.");
    expect(confirm.getAttribute("aria-disabled")).toBe("true");
    await noAxe();
  });

  it("says a write that failed and rolled back, in words for the OS's reason", async () => {
    tweakHeight();
    answering(500, { outcome: "unwritten", file: UI_TOKENS, reason: "EACCES" });
    const { alert } = await refused();
    expect(alert.textContent).toBe("Nothing saved: tokens.ts couldn't be written (permission denied). The files are as they were.");
    expect(tweaksOf(FRAME)).toHaveLength(1);
    await noAxe();
  });

  it("says a rollback that failed, clearing what it saved", async () => {
    tweakHeight();
    const saved = heightAt(40);
    loaded = saved.values;
    answering(500, { outcome: "partial", written: [{ file: UI_TOKENS, text: saved.text }], unwritten: "packages/ui/src/button/button.css", reason: "EACCES" });
    const { alert } = await refused();
    expect(alert.textContent).toBe("Saved tokens.ts but not button.css. Undo with git checkout, or Save again.");
    expect(tweaksOf(FRAME)).toEqual([]);
    await noAxe();
  });
});

describe("A swap's Save", () => {
  /** A swap of the Button at `path`'s corners, on `button.css`'s md rule, placed alike on both boards. */
  const corners = (frame: string, to: string, more: Partial<TokenSwapTweak> = {}, path = [0]) =>
    setSwapTweak(frame, {
      row: "border-radius",
      part: { ...PART, path },
      record: { kind: "token-swap", target: "Button", theme: null, property: "border-radius", from: "var(--radius-md)", to, file: BUTTON_CSS, line: MD_LINE, written: lineAt(BUTTON_TEXT, MD_LINE), alsoMoves: 4, ...more },
    });
  /** `button.css` with the md rule's corners at `to`, as Save writes it. */
  const cornersAt = (to: string) => BUTTON_TEXT.replace(lineAt(BUTTON_TEXT, MD_LINE) as string, (line) => line.replace("border-radius: var(--radius-md)", `border-radius: ${to}`));

  it("tags each swap it leaves to copy with why, and says in the popover what else a saved one moves", async () => {
    corners(FRAME, "var(--radius-full)");
    corners(FRAME, "var(--radius-full)", { target: "Toggle", from: "var(--radius-lg)", line: MD_LINE + 1, written: lineAt(BUTTON_TEXT, MD_LINE + 1), stays: "themes" }, [1]);
    // Two parts the gap's rule draws, swapped to two tokens: one rule can't be written two ways.
    for (const [path, to] of [
      [[2], "var(--space-sm)"],
      [[3], "var(--space-md)"],
    ] as const) {
      setSwapTweak(FRAME, { row: "gap", part: { ...PART, path: [...path] }, record: { kind: "token-swap", target: `Icon${path[0]}`, theme: null, property: "gap", from: "var(--space-xs)", to, file: BUTTON_CSS, line: MD_LINE, written: lineAt(BUTTON_TEXT, MD_LINE) } });
    }
    const panel = await drawList();
    const list = panel.getByRole("list", { name: "Tweaks" });
    expect(within(list).getAllByRole("button").map((button) => button.textContent)).toEqual([
      "Button: border-radius var(--radius-md) → var(--radius-full)Button",
      "Toggle: border-radius var(--radius-lg) → var(--radius-full)Buttoncopy only: the themes' rules differ",
      "Icon2: gap var(--space-xs) → var(--space-sm)Buttoncopy only: its rule is swapped twice",
      "Icon3: gap var(--space-xs) → var(--space-md)Buttoncopy only: its rule is swapped twice",
    ]);
    await userEvent.click(panel.getByRole("button", { name: "Save 1 of 4 tweaks…" }));
    const dialog = popover(panel);
    expect(within(dialog).getByRole("listitem").textContent).toBe("Button: border-radius var(--radius-md) → var(--radius-full) (also moves 4 parts)");
    expect(dialog.textContent).toContain("To ui/src/button/button.css");
    expect(dialog.textContent).not.toContain("Also reloads");
    expect(dialog.textContent).toContain("Stays to copy: Toggle: border-radius var(--radius-lg) → var(--radius-full) (also moves 4 parts) (the themes' rules differ)");
    await noAxe();
  });

  it("sends a swap with its line as placed; once saved, holds it on its boards and rebases every other frame's swap of that rule", async () => {
    const THIRD = "button/third";
    corners(FRAME, "var(--radius-full)");
    corners(OTHER, "var(--radius-lg)");
    corners(THIRD, "var(--radius-full)");
    // Another declaration on the same line keeps its value, and takes the line as written.
    setSwapTweak(OTHER, { row: "gap", part: PART, record: { kind: "token-swap", target: "Button", theme: null, property: "gap", from: "var(--space-xs)", to: "var(--space-md)", file: BUTTON_CSS, line: MD_LINE, written: lineAt(BUTTON_TEXT, MD_LINE) } });
    const text = cornersAt("var(--radius-full)");
    const fetch = answering(200, { outcome: "saved", files: [{ file: BUTTON_CSS, text, lines: 1 }], designMd: [] });
    const panel = await drawList();
    await userEvent.click(saveButton(panel));
    await userEvent.click(within(popover(panel)).getByRole("button", { name: "Save" }));
    await vi.waitFor(() => expect(panel.getByRole("status").textContent).toBe("Saved 1 tweak to button.css."));

    expect(sentIn(fetch)).toEqual([expect.objectContaining({ kind: "token-swap", target: "Button", line: MD_LINE, written: lineAt(BUTTON_TEXT, MD_LINE), alsoMoves: 4 })]);
    expect(tweaksOf(FRAME)).toEqual([]);
    // Its boards keep drawing it until the stylesheet carrying its rule is drawn.
    expect(heldSwaps(FRAME)).toEqual([{ path: [0], name: "Button", properties: ["border-top-left-radius", "border-top-right-radius", "border-bottom-right-radius", "border-bottom-left-radius"], value: "var(--radius-full)" }]);
    const now = lineAt(text, MD_LINE);
    expect(tweaksOf(OTHER).map(({ record }) => record.kind === "token-swap" && [record.property, record.from, record.to, record.written])).toEqual([
      ["border-radius", "var(--radius-full)", "var(--radius-lg)", now],
      ["gap", "var(--space-xs)", "var(--space-md)", now],
    ]);
    // The file holds the third frame's: no tweak.
    expect(tweaksOf(THIRD)).toEqual([]);

    noteStylesheet("the new sheet", { [BUTTON_CSS]: text });
    act(() => stylesheetDrawn("the old sheet"));
    expect(heldSwaps(FRAME)).toHaveLength(1);
    act(() => stylesheetDrawn("the new sheet"));
    expect(heldSwaps(FRAME)).toEqual([]);
  });

  it("counts two parts of one name swapped on one rule to one token as two tweaks, and says they are one edit", async () => {
    // Two Buttons the md rule draws, each a row of the list: one rule, written once.
    corners(FRAME, "var(--radius-full)", {}, [0]);
    corners(FRAME, "var(--radius-full)", {}, [1]);
    const text = cornersAt("var(--radius-full)");
    const fetch = answering(200, { outcome: "saved", files: [{ file: BUTTON_CSS, text, lines: 1 }], designMd: [] });
    const panel = await drawList();
    const list = panel.getByRole("list", { name: "Tweaks" });
    expect(within(list).getAllByRole("button").map((button) => button.textContent)).toEqual([
      "Button: border-radius var(--radius-md) → var(--radius-full)Button",
      "Button: border-radius var(--radius-md) → var(--radius-full)Button",
    ]);
    expect(panel.getByRole("button", { name: "2 tweaks" })).toBeTruthy();
    await userEvent.click(panel.getByRole("button", { name: "Save 2 tweaks…" }));
    const dialog = popover(panel);
    expect(dialog.getAttribute("aria-labelledby") && document.getElementById(dialog.getAttribute("aria-labelledby") as string)?.textContent).toBe("Save 2 tweaks");
    expect(within(dialog).getAllByRole("listitem").map((item) => item.textContent)).toEqual([
      "Button: border-radius var(--radius-md) → var(--radius-full) (also moves 4 parts)",
      "Button: border-radius var(--radius-md) → var(--radius-full) (also moves 4 parts)",
    ]);
    expect(dialog.textContent).toContain(`2 of these swap one rule, border-radius at button.css:${MD_LINE}: one edit.`);
    expect(dialog.textContent).toContain("To ui/src/button/button.css");
    await noAxe();

    await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await vi.waitFor(() => expect(panel.getByRole("status").textContent).toBe("Saved 2 tweaks to button.css."));
    expect(sentIn(fetch).map((record) => record.kind === "token-swap" && [record.target, record.to])).toEqual([
      ["Button", "var(--radius-full)"],
      ["Button", "var(--radius-full)"],
    ]);
    expect(tweaksOf(FRAME)).toEqual([]);
    // Both parts keep drawing it until the stylesheet carrying the rule is drawn.
    expect(heldSwaps(FRAME).map(({ path }) => path)).toEqual([[0], [1]]);
    await noAxe();
  });

  it("names a swap whose rule moved, and takes the file's text", async () => {
    corners(FRAME, "var(--radius-full)");
    const moved = `/* moved */\n${BUTTON_TEXT}`;
    answering(409, { outcome: "moved", moved: [{ file: BUTTON_CSS, token: "Button's border-radius" }], files: [{ file: BUTTON_CSS, text: moved }] });
    const panel = await drawList();
    await userEvent.click(saveButton(panel));
    await userEvent.click(within(popover(panel)).getByRole("button", { name: "Save" }));
    await vi.waitFor(() =>
      expect(within(popover(panel)).getByRole("alert").textContent).toBe("Nothing saved: button.css changed since this view read it. Button's border-radius rule changed there, and the swap is placed again."),
    );
    await vi.waitFor(() => expect(fileText(BUTTON_CSS)).toBe(moved));
    // Placed again by its frame's view, from its boards: the panel alone has none.
    expect(tweaksOf(FRAME)).toHaveLength(1);
  });
});

describe("A held swap", () => {
  const SWAP = { path: [0], name: "Button", properties: ["gap"], value: "var(--space-md)" };

  it("is let go a second after the answer, failing its stylesheet", () => {
    vi.useFakeTimers();
    holdSwap(FRAME, SWAP, BUTTON_CSS, "new");
    expect(heldSwaps(FRAME)).toEqual([SWAP]);
    expect(heldSwaps(OTHER)).toEqual([]);
    vi.advanceTimersByTime(HOLD_MS - 1);
    expect(heldSwaps(FRAME)).toEqual([SWAP]);
    vi.advanceTimersByTime(1);
    expect(heldSwaps(FRAME)).toEqual([]);
  });

  it("is held where its stylesheet came before the answer but isn't drawn yet, and let go as it is", () => {
    noteStylesheet("sheet", { [BUTTON_CSS]: "new" });
    holdSwap(FRAME, SWAP, BUTTON_CSS, "new");
    expect(heldSwaps(FRAME)).toEqual([SWAP]);
    stylesheetDrawn("sheet");
    expect(heldSwaps(FRAME)).toEqual([]);
  });

  it("isn't held where its stylesheet was drawn before the answer, nor let go by another file's", () => {
    noteStylesheet("sheet", { [BUTTON_CSS]: "new" });
    stylesheetDrawn("sheet");
    holdSwap(FRAME, SWAP, BUTTON_CSS, "new");
    expect(heldSwaps(FRAME)).toEqual([]);
    holdSwap(FRAME, SWAP, BUTTON_CSS, "newer");
    stylesheetDrawn("sheet");
    expect(heldSwaps(FRAME)).toEqual([SWAP]);
  });
});

describe("Save in the isolated view", () => {
  const PAGE: Page = {
    id: "button",
    name: "Button",
    group: "Actions",
    doc: "# Button\n\nPresses.\n",
    examples: [
      <Example key="variants" title="Variants">
        <Button>Go</Button>
      </Example>,
    ],
  };
  const dialog = () => document.querySelector("dialog") as HTMLDialogElement;
  const view = () => within(dialog());
  let meta: HTMLMetaElement | undefined;

  beforeEach(() => {
    vi.spyOn(HTMLDialogElement.prototype, "showModal").mockImplementation(function (this: HTMLDialogElement) {
      this.setAttribute("open", "");
    });
    vi.spyOn(HTMLDialogElement.prototype, "close").mockImplementation(function (this: HTMLDialogElement) {
      this.removeAttribute("open");
      this.dispatchEvent(new Event("close"));
    });
    meta = Object.assign(document.createElement("meta"), { name: SAVE_TOKEN_META, content: TOKEN });
    document.head.append(meta);
  });
  afterEach(() => {
    meta?.remove();
    history.replaceState(null, "", location.pathname);
  });

  it("closes the popover alone on the view's Esc, the part still pinned, then unpins", async () => {
    location.hash = "#button/variants/inspect";
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
    function Host() {
      const [inspect] = useState(() => [{ from: "packages/ui/workbench/", tokens: { "../src/tokens.ts": SERVED } }]);
      return <Workbench title="@loupe/test" intro="Pages." nav="Pages" pages={[PAGE]} stylesheet="" folder="src/" storage="loupe-test-save" inspect={inspect} />;
    }
    act(() => root?.render(<Host />));
    await userEvent.click(view().getByRole("button", { name: "Parts" }));
    const row = view().getByRole("treeitem", { name: /^Button/ });
    const path = (row.getAttribute("data-wb-tree-path") as string).split(".").map(Number);
    act(() => setTweak(FRAME, { token: "height-lg", from: 36, to: 40, part: { name: "Button", theme: "light", path } }));
    act(() => row.focus());
    await act(() => userEvent.keyboard("{Enter}"));
    const region = view().getByRole("region", { name: "Button" });
    await userEvent.click(within(region).getByRole("button", { name: "1 tweak" }));
    await userEvent.click(within(region).getByRole("button", { name: "Save 1 tweak…" }));
    expect(within(region).getByRole("dialog", { name: "Save 1 tweak" })).toBeTruthy();

    const cancel = new Event("cancel", { cancelable: true });
    act(() => dialog().dispatchEvent(cancel));
    expect(cancel.defaultPrevented).toBe(true);
    expect(within(region).queryByRole("dialog")).toBeNull();
    expect(view().getByRole("region", { name: "Button" })).toBe(region);
    expect(document.activeElement).toBe(within(region).getByRole("button", { name: "Save 1 tweak…" }));
    act(() => dialog().dispatchEvent(new Event("cancel", { cancelable: true })));
    expect(view().queryByRole("region")).toBeNull();
  });
});
