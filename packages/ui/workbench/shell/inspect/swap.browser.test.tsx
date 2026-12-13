// Tweak mode's token swaps (12's T3: tweak.tsx, tweaks/swaps.ts) on primitives, in Chromium: a row's
// token swapped in the Part panel draws on the pinned part alone, on both boards, read back on its
// row; Reset, or the row's first option, puts it back. Its copy is a diff of the part's `.css` where
// the explain layer finds the declaration, held to `git apply --check` on the real file, and a
// described line naming the file where the declaration is written by a shorthand. A placed swap
// carries its declaration's line as placed and the other parts its rule draws, for Save (the Save
// map's S5): copy only where the themes' rules differ, placed again where the file's text moves
// under it, and held on its boards once saved until the stylesheet carrying its rule is drawn.

import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { commands, userEvent } from "vitest/browser";
import { Button } from "../../../src/index.js";
import { copyOnly, lineAt, THEMES_DIFFER } from "./copy/index.js";
import { resolveSources } from "./sources.js";
import { placedAlike } from "./tweaks/swaps.js";
import { SAVE_TOKEN_META, type SaveAnswer } from "../hot.js";
import { refresh } from "./store.js";
import { forgetHeld, heldSwaps, noteStylesheet } from "./tweaks/held.js";
import { OPACITY, RADIUS, SPACE } from "../../../src/tokens.js";
import { WORKBENCH_STYLESHEET } from "../../stylesheet.js";
import { Example, type Page, WORKBENCH_PAGE_CSS, Workbench } from "../index.js";
import { forgetTweaks, tweaksOf } from "./tweaks/state.js";
import { UI_SOURCES } from "./ui-sources.js";
import { atRest, freshView, halfOf } from "./view.fixture.js";

declare module "vitest/browser" {
  interface BrowserCommands {
    gitApplyCheck(patch: string): Promise<string>;
  }
}

const PAGE: Page = {
  id: "button",
  name: "Button",
  group: "Actions",
  doc: "# Button\n\nPresses.\n",
  examples: [
    <Example key="variants" title="Variants">
      <Button>One</Button>
      <Button>Two</Button>
      <Button disabled>Off</Button>
    </Example>,
  ],
};

const STORAGE = "loupe-test-swap";
const BUTTON_CSS = "packages/ui/src/button/button.css";
const CSS_FILES = import.meta.glob<string>("../../../src/button/button.css", { query: "?raw", import: "default", eager: true });
const BUTTON_TEXT = Object.values(CSS_FILES)[0] as string;

/** The 1-based line of a file that holds `text`. */
const lineOf = (file: string, text: string) => (Object.entries(CSS_FILES).find(([key]) => file.endsWith(key.replace(/^(?:\.\.\/)+/, "")))?.[1] ?? "").split("\n").findIndex((line) => line.includes(text)) + 1;

beforeAll(() => {
  const style = document.createElement("style");
  style.textContent = WORKBENCH_PAGE_CSS;
  document.head.append(style);
});

let container: HTMLElement | undefined;
let root: Root | undefined;

afterEach(async () => {
  act(() => root?.unmount());
  container?.remove();
  act(() => forgetTweaks());
  forgetHeld();
  await refresh({ [BUTTON_CSS]: BUTTON_TEXT });
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  history.replaceState(null, "", location.pathname);
});

const boards = () => [...document.querySelectorAll<HTMLElement>("dialog[open] [data-wb-isolated-board]")];
const shadowOf = (board: HTMLElement) => (board.querySelector("[data-loupe-surface]") as HTMLElement).shadowRoot as ShadowRoot;
const buttonsOn = (board: HTMLElement) => [...shadowOf(board).querySelectorAll<HTMLElement>("button")];
const [light, dark] = [() => boards()[0] as HTMLElement, () => boards()[1] as HTMLElement];
const panel = () => document.querySelector("dialog[open] .wb-part-panel") as HTMLElement;
const select = (name: string) => panel()?.querySelector<HTMLSelectElement>(`select[aria-label="Swap ${name}"]`) as HTMLSelectElement;

let page = PAGE;
/** The workbench drawn, or drawn again, with `stylesheet`: as the dev server's stylesheet event draws it. */
const draw = (stylesheet = WORKBENCH_STYLESHEET) =>
  act(() => root?.render(<Workbench title="@loupe/test" intro="Pages." nav="Pages" pages={[page]} stylesheet={stylesheet} folder="src/" storage={STORAGE} inspect={[UI_SOURCES]} />));

/** The view of the Variants frame (of `on`), `pin` on the light board pinned by a click, Tweak mode on. */
async function tweaking(pin: (board: HTMLElement) => HTMLElement, swappable: string, on = PAGE) {
  freshView();
  page = on;
  location.hash = "#button/variants/inspect";
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  draw();
  await vi.waitFor(() => expect(boards().length === 2 && buttonsOn(light()).length > 0 && buttonsOn(light()).length === buttonsOn(dark()).length).toBeTruthy());
  const part = pin(light());
  // Chromium sends a disabled button no click from the pointer: the pin's click is dispatched on it.
  if (part.matches(":disabled")) part.dispatchEvent(new MouseEvent("click", { bubbles: true, composed: true, detail: 1 }));
  else await userEvent.click(part);
  await vi.waitFor(() => expect(panel()?.querySelector("table")).toBeTruthy());
  await atRest();
  await userEvent.click(panel().querySelector('[role="switch"]') as HTMLElement);
  await vi.waitFor(() => expect(select(swappable)).toBeTruthy());
}

/** What a copy button puts on the clipboard. */
async function copied(button: HTMLElement): Promise<string> {
  const write = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue();
  await userEvent.click(button);
  await vi.waitFor(() => expect(write).toHaveBeenCalled());
  return write.mock.calls.at(-1)?.[0] as string;
}

/** A row of the panel by its property: its token cell's words. */
const tokenCell = (property: string) => {
  const cell = panel().querySelector(`.wb-part-row[data-property="${property}"] .wb-part-cell-token`)?.cloneNode(true) as HTMLElement | undefined;
  // Without the chip's options, every token of the family.
  cell?.querySelector("select")?.remove();
  return cell?.textContent ?? "";
};

describe("a token swap", () => {
  it("draws on the pinned part alone, on both boards, read back on its row, and copies a diff `git apply` takes", async () => {
    await tweaking((board) => buttonsOn(board)[0] as HTMLElement, "border-radius token");
    const radius = (element: HTMLElement) => getComputedStyle(element).borderTopLeftRadius;
    expect(radius((buttonsOn(light())[0]) as HTMLElement)).toBe(`${RADIUS.md}px`);
    // Its family alone, the token it draws now chosen.
    expect([...select("border-radius token").options].map((option) => option.textContent)).toEqual(Object.keys(RADIUS).map((step) => `radius-${step}`));
    expect(select("border-radius token").value).toBe("var(--radius-md)");

    await userEvent.selectOptions(select("border-radius token"), "var(--radius-full)");
    for (const board of [light(), dark()]) {
      await vi.waitFor(() => expect(radius(buttonsOn(board)[0] as HTMLElement)).toBe(`${RADIUS.full}px`));
      // The other Button, which draws the same rule, as it was.
      expect(radius(buttonsOn(board)[1] as HTMLElement)).toBe(`${RADIUS.md}px`);
    }
    await vi.waitFor(() => expect(tokenCell("border-radius")).toContain("radius-full"));
    expect(tokenCell("border-radius")).toContain("was radius-md");
    expect(boards().map((board) => board.getAttribute("aria-label"))).toEqual(["Light board, tweaked", "Dark board, tweaked"]);
    expect(halfOf(light()).querySelector(".wb-isolated-tweaked")?.textContent).toBe("Tweaked");
    const [{ record } = { record: undefined }] = tweaksOf("button/variants");
    expect(tweaksOf("button/variants").map(({ record }) => record)).toEqual([
      {
        kind: "token-swap",
        target: record?.target,
        theme: null,
        property: "border-radius",
        from: "var(--radius-md)",
        to: "var(--radius-full)",
        file: BUTTON_CSS,
        line: lineOf(BUTTON_CSS, '[data-size="md"]'),
        // Its line as placed, for Save to check whole, and the other two Buttons the md rule draws on its board.
        written: lineAt(BUTTON_TEXT, lineOf(BUTTON_CSS, '[data-size="md"]')),
        alsoMoves: 2,
      },
    ]);

    const patch = await copied(panel().querySelector('[aria-label="Copy the change to border-radius token"]') as HTMLElement);
    expect(patch.split("\n")[0]).toBe(`- ${record?.target}: border-radius var(--radius-md) → var(--radius-full) (also moves 2 parts)`);
    expect(patch).toContain(`diff --git a/${BUTTON_CSS} b/${BUTTON_CSS}`);
    expect(patch).toContain("+[data-button][data-size=\"md\"] { gap: var(--space-xs); height: var(--height-md); padding: 0 var(--space-lg); border-radius: var(--radius-full);");
    expect(await commands.gitApplyCheck(patch)).toBe("");

    // Reset: the part as it was, with no `style` of its own again, focus back on the select.
    await userEvent.click(panel().querySelector('[aria-label="Reset border-radius token"]') as HTMLElement);
    for (const board of [light(), dark()]) await vi.waitFor(() => expect(radius(buttonsOn(board)[0] as HTMLElement)).toBe(`${RADIUS.md}px`));
    expect(buttonsOn(light())[0]?.hasAttribute("style")).toBe(false);
    expect(document.activeElement).toBe(select("border-radius token"));
    expect(tweaksOf("button/variants")).toEqual([]);
  });

  it("is a line naming its file where a shorthand writes the row's sides, never a guessed edit", async () => {
    await tweaking((board) => buttonsOn(board)[0] as HTMLElement, "padding-inline token");
    await userEvent.selectOptions(select("padding-inline token"), "var(--space-xl)");
    await vi.waitFor(() => expect(getComputedStyle(buttonsOn(dark())[0] as HTMLElement).paddingLeft).toBe(`${SPACE.xl}px`));
    expect(getComputedStyle(buttonsOn(light())[0] as HTMLElement).paddingRight).toBe(`${SPACE.xl}px`);
    // `padding: 0 var(--space-lg)` writes it: the top and bottom stay as they are.
    expect(getComputedStyle(buttonsOn(light())[0] as HTMLElement).paddingTop).toBe("0px");
    const text = await copied(panel().querySelector('[aria-label="Copy the change to padding-inline token"]') as HTMLElement);
    const name = tweaksOf("button/variants")[0]?.record.target;
    expect(text).toBe(`- ${name}: padding-inline var(--space-lg) → var(--space-xl)\n\n${name} (ui/src/button/button.css): padding-inline var(--space-lg) → var(--space-xl)\n`);
  });

  it("swaps a literal to a token, and back by its first option; the frame's copy applies", async () => {
    const off = (board: HTMLElement) => buttonsOn(board)[2] as HTMLElement;
    await tweaking(off, "opacity token");
    const opacity = (board: HTMLElement) => getComputedStyle(off(board)).opacity;
    expect(opacity(light())).toBe("0.45");
    expect(select("opacity token").options[0]?.textContent).toBe("literal");
    expect(select("opacity token").value).toBe("");
    expect([...select("opacity token").options].slice(1).map((option) => option.textContent)).toEqual(Object.keys(OPACITY).map((step) => `opacity-${step}`));

    await userEvent.selectOptions(select("opacity token"), "var(--opacity-inert)");
    for (const board of [light(), dark()]) await vi.waitFor(() => expect(opacity(board)).toBe(String(OPACITY.inert)));
    await vi.waitFor(() => expect(tokenCell("opacity")).toContain("was 0.45"));
    expect(select("opacity token").options[0]?.textContent).toBe("literal, 0.45");
    const [record] = tweaksOf("button/variants").map(({ record }) => record);
    // The one disabled Button: nothing else moves with its rule.
    const line = lineOf(BUTTON_CSS, "[data-button][data-disabled]");
    expect(record).toEqual({ kind: "token-swap", target: record?.target, theme: null, property: "opacity", from: "0.45", to: "var(--opacity-inert)", file: BUTTON_CSS, line, written: lineAt(BUTTON_TEXT, line) });

    await userEvent.click(panel().querySelector(".wb-tweak-count") as HTMLElement);
    const all = await copied([...panel().querySelectorAll<HTMLElement>(".wb-tweak-action")].find((button) => button.textContent === "Copy changes") as HTMLElement);
    expect(all).toContain("+[data-button][data-disabled] { cursor: default; opacity: var(--opacity-inert); }");
    expect(await commands.gitApplyCheck(all)).toBe("");

    await userEvent.selectOptions(select("opacity token"), "");
    for (const board of [light(), dark()]) await vi.waitFor(() => expect(opacity(board)).toBe("0.45"));
    expect(tweaksOf("button/variants")).toEqual([]);
  });

  it("offers no swap while a state is held: the copy would edit the state's rule alone", async () => {
    await tweaking((board) => buttonsOn(board)[0] as HTMLElement, "border-radius token");
    const hover = [...panel().querySelectorAll<HTMLElement>(".wb-state button")].find((button) => button.textContent === "Hover") as HTMLElement;
    await userEvent.click(hover);
    await vi.waitFor(() => expect(select("border-radius token")).toBeNull());
    await userEvent.click(hover);
    await vi.waitFor(() => expect(select("border-radius token")).toBeTruthy());
  });
});

describe("a swap's Save", () => {
  // Save is on where the dev server put its token in the page: the tags with it.
  let meta: HTMLMetaElement | undefined;
  beforeEach(() => {
    meta = Object.assign(document.createElement("meta"), { name: SAVE_TOKEN_META, content: "f".repeat(64) });
    document.head.append(meta);
  });
  afterEach(() => meta?.remove());
  const MD = lineOf(BUTTON_CSS, '[data-size="md"]');
  const MD_TEXT = lineAt(BUTTON_TEXT, MD) as string;
  /** The tweak list's lines: each tweak's words and its tag. */
  async function listed(): Promise<string[]> {
    const count = panel().querySelector(".wb-tweak-count") as HTMLElement;
    if (count.getAttribute("aria-expanded") !== "true") await userEvent.click(count);
    return [...panel().querySelectorAll<HTMLElement>('[aria-label="Tweaks"] li')].map((item) => item.textContent ?? "");
  }
  /** `button.css` as `edit` makes it, in the store and in the stylesheet the boards draw, as a hand edit reaches the workbench. */
  async function handEdit(edit: (text: string) => string) {
    draw(edit(WORKBENCH_STYLESHEET));
    await act(() => refresh({ [BUTTON_CSS]: edit(BUTTON_TEXT) }));
  }

  it("is copy only where the themes' rules differ: the secondary variant's lift, which dark writes on its own line", async () => {
    // The panel offers that row no swap (its token differs by theme): the placing is asked of the parts themselves.
    const SECONDARY: Page = { ...PAGE, examples: [<Example key="variants" title="Variants"><Button variant="secondary">One</Button><Button variant="secondary">Two</Button></Example>] };
    await tweaking((board) => buttonsOn(board)[0] as HTMLElement, "border-radius token", SECONDARY);
    const { css } = resolveSources([UI_SOURCES]);
    const placed = { file: BUTTON_CSS, line: lineOf(BUTTON_CSS, '[data-button][data-variant="secondary"] {') };
    expect(lineOf(BUTTON_CSS, ':host([data-loupe-theme="dark"]) [data-button][data-variant="secondary"]')).toBe(placed.line + 1);
    expect(placedAlike(buttonsOn(light())[1], "box-shadow", placed, css)).toBe(true);
    expect(placedAlike(buttonsOn(dark())[0], "box-shadow", placed, css)).toBe(false);
    // Its background, one rule in both themes, is placed alike.
    expect(placedAlike(buttonsOn(dark())[0], "background-color", placed, css)).toBe(true);
    // A swap so placed stays to copy, tagged so.
    const record = { kind: "token-swap", target: "Button", theme: null, property: "box-shadow", from: "var(--lift-card)", to: "var(--lift-popover)", ...placed, written: lineAt(BUTTON_TEXT, placed.line), stays: "themes" } as const;
    expect(copyOnly(record)).toBe(THEMES_DIFFER);
  });

  it("is placed again where a hand edit moves its rule, and is copy only where the edit changed its declaration", async () => {
    await tweaking((board) => buttonsOn(board)[0] as HTMLElement, "border-radius token");
    await userEvent.selectOptions(select("border-radius token"), "var(--radius-full)");
    await vi.waitFor(() => expect(tweaksOf("button/variants")).toHaveLength(1));

    // A line above it: the rule moves down one, its line the same.
    await handEdit((text) => text.replace("/* A height,", "/* An edit above. */\n/* A height,"));
    await vi.waitFor(() => expect(tweaksOf("button/variants")[0]?.record).toMatchObject({ line: MD + 1, written: MD_TEXT, from: "var(--radius-md)", to: "var(--radius-full)", alsoMoves: 2 }));
    expect((tweaksOf("button/variants")[0]?.record as { stays?: string }).stays).toBeUndefined();
    expect(await listed()).toEqual([expect.not.stringContaining("copy only")]);

    // Its declaration written as no swap can name: copy only, with no line.
    await handEdit((text) => text.replace(MD_TEXT, MD_TEXT.replace("border-radius: var(--radius-md)", "border-radius: calc(var(--radius-md) + 1px)")));
    await vi.waitFor(() => expect(tweaksOf("button/variants")[0]?.record).toMatchObject({ stays: "changed", to: "var(--radius-full)" }));
    expect(tweaksOf("button/variants")[0]?.record).not.toHaveProperty("line");
    expect(await listed()).toEqual([expect.stringMatching(/copy only: its rule changed: swap it again$/)]);
    // Its boards draw it still.
    expect(getComputedStyle(buttonsOn(dark())[0] as HTMLElement).borderTopLeftRadius).toBe(`${RADIUS.full}px`);
  });

  it("is held on its boards once saved, and lets go as the stylesheet carrying its rule is drawn", async () => {
    await tweaking((board) => buttonsOn(board)[0] as HTMLElement, "border-radius token");
    await userEvent.selectOptions(select("border-radius token"), "var(--radius-full)");
    await vi.waitFor(() => expect(tweaksOf("button/variants")).toHaveLength(1));
    const written = MD_TEXT.replace("border-radius: var(--radius-md)", "border-radius: var(--radius-full)");
    const text = BUTTON_TEXT.replace(MD_TEXT, written);
    const answer: SaveAnswer = { outcome: "saved", files: [{ file: BUTTON_CSS, text, lines: 1 }], designMd: [] };
    vi.stubGlobal("fetch", vi.fn(async () => Response.json(answer)));
    await listed();
    await userEvent.click([...panel().querySelectorAll<HTMLElement>(".wb-tweak-action")].find((button) => /^Save/.test(button.textContent ?? "")) as HTMLElement);
    const confirm = document.querySelector('dialog[open] [role="dialog"]') as HTMLElement;
    expect(confirm.textContent).toContain("(also moves 2 parts)");
    await userEvent.click([...confirm.querySelectorAll("button")].find((button) => button.textContent === "Save") as HTMLElement);
    await vi.waitFor(() => expect(tweaksOf("button/variants")).toEqual([]));

    // No tweak, but its boards draw it, from its own style, and the other Buttons as the old rule does.
    const radius = (element: HTMLElement) => getComputedStyle(element).borderTopLeftRadius;
    expect(heldSwaps("button/variants")).toHaveLength(1);
    for (const board of [light(), dark()]) {
      expect(radius(buttonsOn(board)[0] as HTMLElement)).toBe(`${RADIUS.full}px`);
      expect(radius(buttonsOn(board)[1] as HTMLElement)).toBe(`${RADIUS.md}px`);
    }

    // The stylesheet event: the sheet built from the written text, and its file's text.
    const sheet = WORKBENCH_STYLESHEET.replace(MD_TEXT, written);
    noteStylesheet(sheet, { [BUTTON_CSS]: text });
    // Still held the moment before, well inside its second: the drawing lets it go, not the timer.
    expect(heldSwaps("button/variants")).toHaveLength(1);
    draw(sheet);
    expect(heldSwaps("button/variants")).toEqual([]);
    for (const board of [light(), dark()]) {
      await vi.waitFor(() => expect(buttonsOn(board)[0]?.hasAttribute("style")).toBe(false));
      // The rule draws it now, on every Button it draws.
      expect(radius(buttonsOn(board)[0] as HTMLElement)).toBe(`${RADIUS.full}px`);
      expect(radius(buttonsOn(board)[1] as HTMLElement)).toBe(`${RADIUS.full}px`);
    }
  });
});
