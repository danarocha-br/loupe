// @vitest-environment jsdom
// The shell's store (`store.ts`, the Save map's S3): after a refresh with a file's new text, and
// `@loupe/ui`'s token module loaded anew where its `tokens.ts` is among them, every reader that read
// them at import reads the new ones: Tweak mode's `from` values and scales, a colour's steps and
// source text, the copy engine's base text, the explain layer's `.css` and the Part panel's token
// lines, the page's font stacks. Text and values change in one step, never half; a refresh from the
// text the store has changes nothing.
//
// The module is loaded by a stand-in here, the real one's values with the test's change in; that a
// fresh `?t=` evaluates the real file again is `store.browser.test.ts`'s.

import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as TOKENS from "../../../src/tokens.js";
import { copyChanges } from "./copy/index.js";
import type { TokenValueTweak } from "./copy/record.js";
import { UI_TOKENS } from "./copy/tokens-source.js";
import { resolveSources, tokenLocation } from "./sources.js";
import { fileText, liveSources, refresh, revision, subscribe, type TokenValues, tokenValues, useRevision } from "./store.js";
import { editableOf, hostValues, isEditable } from "./tweaks/editable.js";
import { isThemedEditable, themedOf } from "./tweaks/themed.js";
import { UI_SOURCES } from "./ui-sources.js";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** `@loupe/ui`'s `tokens.ts` as Vite served it. */
const SERVED = fileText(UI_TOKENS) as string;

/** `text` with the first `find` after the line that opens `block` replaced: `SPACE`'s `lg: 10,`. */
function within(text: string, block: string, find: string, put: string): string {
  const at = text.indexOf(block);
  const found = text.indexOf(find, at);
  if (at < 0 || found < 0) throw new Error(`No ${find} in ${block}`);
  return text.slice(0, found) + put + text.slice(found + find.length);
}

/** A loader that gives `values`, counting its loads. */
const loading = (values: TokenValues) => {
  const load = vi.fn(async () => values);
  return load;
};

/** `space-lg` at 12, in the file and the module. */
const SPACE_LG_12 = {
  text: within(SERVED, "export const SPACE", "  lg: 10,", "  lg: 12,"),
  values: { ...TOKENS, SPACE: { ...TOKENS.SPACE, lg: 12 } } as unknown as TokenValues,
};

/** The dark `well` at `grey[24]`, and `grey[24]` itself `oklch(0.2478 0 0)`, in the file and the module: every value drawn from it with it. */
function greyMoved(): { text: string; values: TokenValues } {
  const text = within(within(SERVED, "export const RAMPS", '24: "oklch(0.2435 0 0)"', '24: "oklch(0.2478 0 0)"'), "export const COLOR", "    well: grey[20],", "    well: grey[24],");
  const moved = (block: Readonly<Record<string, string>>) => Object.fromEntries(Object.entries(block).map(([name, value]) => [name, value.replace("oklch(0.2435 0 0)", "oklch(0.2478 0 0)")]));
  const values = {
    ...TOKENS,
    RAMPS: { ...TOKENS.RAMPS, grey: { ...TOKENS.RAMPS.grey, 24: "oklch(0.2478 0 0)" } },
    COLOR: { light: moved(TOKENS.COLOR.light), dark: { ...moved(TOKENS.COLOR.dark), well: "oklch(0.2478 0 0)" } },
    SHADOW: { light: moved(TOKENS.SHADOW.light), dark: moved(TOKENS.SHADOW.dark) },
  } as unknown as TokenValues;
  return { text, values };
}

/** Back to the files as Vite served them, the real module's values. */
afterEach(async () => {
  const sources = resolveSources([UI_SOURCES]);
  // Seen first, so the store knows their text as served.
  liveSources(sources);
  const { css } = sources;
  await refresh({ [UI_TOKENS]: SERVED, ...Object.fromEntries(css.map(({ file, text }) => [file, text])) }, async () => TOKENS);
});

describe("the shell's store, refreshed", () => {
  it("gives Tweak mode a token's value as the file has it now", async () => {
    expect(editableOf("space-lg", "")).toMatchObject({ kind: "number", from: 10 });
    expect(await refresh({ [UI_TOKENS]: SPACE_LG_12.text }, loading(SPACE_LG_12.values))).toBe(true);
    expect(editableOf("space-lg", "")).toMatchObject({ kind: "number", from: 12 });
    expect(hostValues([{ token: "space-lg", to: 14 }], "light")).toEqual({ "--space-lg": "14px" });
    expect(isEditable("space-lg")).toBe(true);
    expect(tokenValues().SPACE.lg).toBe(12);
  });

  it("gives a colour its new steps and source text together, and keeps a token the text keeps editable", async () => {
    const before = themedOf("well", "dark");
    expect(before).toMatchObject({ from: "grey[20]" });
    expect(before?.steps.find((step) => step.name === "grey[24]")?.value).toBe("oklch(0.2435 0 0)");
    const { text, values } = greyMoved();
    await refresh({ [UI_TOKENS]: text }, loading(values));
    const after = themedOf("well", "dark");
    expect(after).toMatchObject({ kind: "colour", from: "grey[24]" });
    expect(after?.steps.find((step) => step.name === "grey[24]")?.value).toBe("oklch(0.2478 0 0)");
    expect(hostValues([{ token: "well", theme: "dark", to: "grey[24]" }], "dark")).toEqual({ "--well": "oklch(0.2478 0 0)" });
    for (const token of ["well", "ink", "card", "lift-card"]) expect(isThemedEditable(token), token).toBe(true);
  });

  it("never shows one half new: the text waits for its module, and both change in one step", async () => {
    let loaded: (values: TokenValues) => void = () => undefined;
    const pending = refresh({ [UI_TOKENS]: SPACE_LG_12.text }, () => new Promise<TokenValues>((resolve) => (loaded = resolve)));
    const at = revision();
    await Promise.resolve();
    // Read while the module loads: both old, and a colour's read is the old file's.
    expect(fileText(UI_TOKENS)).toBe(SERVED);
    expect(editableOf("space-lg", "")).toMatchObject({ from: 10 });
    expect(themedOf("well", "light")?.from).toBe("stone[98]");
    expect(revision()).toBe(at);
    loaded(SPACE_LG_12.values);
    await pending;
    expect(fileText(UI_TOKENS)).toBe(SPACE_LG_12.text);
    expect(editableOf("space-lg", "")).toMatchObject({ from: 12 });
    expect(revision()).toBe(at + 1);
  });

  it("changes nothing for the text it already has, and loads nothing", async () => {
    await refresh({ [UI_TOKENS]: SPACE_LG_12.text }, loading(SPACE_LG_12.values));
    const at = revision();
    const heard = vi.fn();
    const stop = subscribe(heard);
    const load = loading(TOKENS);
    expect(await refresh({ [UI_TOKENS]: SPACE_LG_12.text }, load)).toBe(false);
    expect(await refresh({}, load)).toBe(false);
    stop();
    expect(load).not.toHaveBeenCalled();
    expect(heard).not.toHaveBeenCalled();
    expect(revision()).toBe(at);
    expect(editableOf("space-lg", "")).toMatchObject({ from: 12 });
  });

  it("changes nothing where the module doesn't load", async () => {
    const at = revision();
    await expect(refresh({ [UI_TOKENS]: SPACE_LG_12.text }, async () => Promise.reject(new Error("offline")))).rejects.toThrow("offline");
    expect(revision()).toBe(at);
    expect(fileText(UI_TOKENS)).toBe(SERVED);
    expect(editableOf("space-lg", "")).toMatchObject({ from: 10 });
    // The next refresh still runs.
    expect(await refresh({ [UI_TOKENS]: SPACE_LG_12.text }, loading(SPACE_LG_12.values))).toBe(true);
  });

  it("loads again while Vite still serves the old file, until the new values come", async () => {
    // A Save's answer before Vite's watcher has seen the write: the first loads give the values the store has.
    const load = vi.fn<() => Promise<TokenValues>>().mockResolvedValueOnce(TOKENS).mockResolvedValueOnce(TOKENS).mockResolvedValue(SPACE_LG_12.values);
    expect(await refresh({ [UI_TOKENS]: SPACE_LG_12.text }, load)).toBe(true);
    expect(load).toHaveBeenCalledTimes(3);
    expect(editableOf("space-lg", "")).toMatchObject({ from: 12 });
    // The event with the same text after it changes nothing: the store is already right.
    expect(await refresh({ [UI_TOKENS]: SPACE_LG_12.text }, load)).toBe(false);
  });

  it("takes refreshes in the order they were asked for", async () => {
    let first: (values: TokenValues) => void = () => undefined;
    const one = refresh({ [UI_TOKENS]: SPACE_LG_12.text }, () => new Promise<TokenValues>((resolve) => (first = resolve)));
    const two = refresh({ [UI_TOKENS]: SERVED }, loading(TOKENS));
    await Promise.resolve();
    first(SPACE_LG_12.values);
    await Promise.all([one, two]);
    expect(fileText(UI_TOKENS)).toBe(SERVED);
    expect(editableOf("space-lg", "")).toMatchObject({ from: 10 });
  });

  it("reads a `.css` refresh without loading the token module", async () => {
    const load = loading(TOKENS);
    const sources = resolveSources([UI_SOURCES]);
    const [css] = sources.css;
    if (!css) throw new Error("No .css in UI_SOURCES");
    expect(liveSources(sources)).toBe(sources);
    await refresh({ [css.file]: `${css.text}\n/* edited */\n` }, load);
    expect(load).not.toHaveBeenCalled();
    expect(fileText(css.file)).toBe(`${css.text}\n/* edited */\n`);
    const live = liveSources(sources);
    // New arrays, so the explain layer indexes the `.css` again; the same until the next refresh.
    expect(live.css).not.toBe(sources.css);
    expect(live.css.find(({ file }) => file === css.file)?.text).toContain("/* edited */");
    expect(liveSources(sources)).toBe(live);
  });
});

describe("the view's sources, read through the store", () => {
  it("diffs a copy against the file's new text", async () => {
    const record: TokenValueTweak = { kind: "token-value", target: "space-lg", theme: null, from: 12, to: 14 };
    const copyOf = () => {
      const { tokens, css } = liveSources(resolveSources([UI_SOURCES]));
      return copyChanges([record], { files: Object.fromEntries([...tokens, ...css].map(({ file, text }) => [file, text])), title: "Button, Variants" });
    };
    expect(copyOf()).toContain("-  lg: 10,");
    await refresh({ [UI_TOKENS]: SPACE_LG_12.text }, loading(SPACE_LG_12.values));
    expect(copyOf()).toContain("-  lg: 12,");
    expect(copyOf()).toContain("+  lg: 14,");
  });

  it("points the Part panel at a token's line as the file has it now", async () => {
    const sources = resolveSources([UI_SOURCES]);
    const line = tokenLocation("space-lg", liveSources(sources).tokens)?.line as number;
    const text = within(SERVED, "export const SPACE", "  lg: 10,", "  // A line more.\n  lg: 10,");
    await refresh({ [UI_TOKENS]: text }, loading(TOKENS));
    expect(tokenLocation("space-lg", liveSources(sources).tokens)).toEqual({ file: UI_TOKENS, line: line + 1 });
  });
});

describe("a component that reads the store", () => {
  it("is drawn again by a refresh, with the new values", async () => {
    const Reads = () => {
      useRevision();
      const edit = editableOf("space-lg", "");
      return createElement("output", null, edit?.kind === "number" ? `from ${edit.from}` : "");
    };
    const host = document.createElement("div");
    document.body.append(host);
    const root = createRoot(host);
    act(() => root.render(createElement(Reads)));
    expect(host.textContent).toBe("from 10");
    await act(async () => {
      await refresh({ [UI_TOKENS]: SPACE_LG_12.text }, loading(SPACE_LG_12.values));
    });
    expect(host.textContent).toBe("from 12");
    act(() => root.unmount());
    host.remove();
  });
});

describe("a workbench drawn again with files", () => {
  beforeEach(() => {
    vi.stubGlobal("matchMedia", (query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} }));
  });
  afterEach(() => vi.unstubAllGlobals());

  it("takes them into the store, and writes the page's font stacks as tokens.ts has them now", async () => {
    const { mountWorkbench } = await import("../index.js");
    const host = document.createElement("div");
    host.id = "root";
    document.body.append(host);
    let draw: ReturnType<typeof mountWorkbench> = () => undefined;
    act(() => {
      draw = mountWorkbench({ title: "@loupe/test", intro: "Pages.", nav: "Pages", pages: [], stylesheet: "", folder: "src/", storage: "loupe-test-store" });
    });
    const page = () => [...document.head.querySelectorAll("style")].find((style) => style.textContent?.startsWith(":root { --sans:"))?.textContent ?? "";
    expect(page()).toContain(`--sans: ${TOKENS.FONT.sans};`);

    const [css] = resolveSources([UI_SOURCES]).css;
    if (!css) throw new Error("No .css in UI_SOURCES");
    await act(async () => {
      draw({ files: { [css.file]: `${css.text}\n/* drawn */\n` } });
      await refresh({});
    });
    expect(fileText(css.file)).toContain("/* drawn */");

    const values = { ...TOKENS, FONT: { ...TOKENS.FONT, sans: "Inter, sans-serif" } } as unknown as TokenValues;
    await act(async () => {
      await refresh({ [UI_TOKENS]: `${SERVED}\n// The sans moved.\n` }, loading(values));
    });
    expect(page()).toContain("--sans: Inter, sans-serif;");
    host.remove();
  });
});
