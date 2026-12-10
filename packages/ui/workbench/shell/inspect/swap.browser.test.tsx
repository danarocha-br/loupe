// Tweak mode's token swaps (12's T3: tweak.tsx, tweaks/swaps.ts) on primitives, in Chromium: a row's
// token swapped in the Part panel draws on the pinned part alone, on both boards, read back on its
// row; Reset, or the row's first option, puts it back. Its copy is a diff of the part's `.css` where
// the explain layer finds the declaration, held to `git apply --check` on the real file, and a
// described line naming the file where the declaration is written by a shorthand.

import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { commands, userEvent } from "vitest/browser";
import { Button } from "../../../src/index.js";
import { OPACITY, RADIUS, SPACE } from "../../../src/tokens.js";
import { WORKBENCH_STYLESHEET } from "../../stylesheet.js";
import { Example, type Page, WORKBENCH_PAGE_CSS, Workbench } from "../index.js";
import { forgetTweaks, tweaksOf } from "./tweaks/state.js";
import { UI_SOURCES } from "./ui-sources.js";
import { freshView, halfOf } from "./view.fixture.js";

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
    <Example key="looks" title="Looks">
      <Button>One</Button>
      <Button>Two</Button>
      <Button disabled>Off</Button>
    </Example>,
  ],
};

const STORAGE = "loupe-test-swap";
const BUTTON_CSS = "packages/ui/src/button/button.css";
const CSS_FILES = import.meta.glob<string>("../../../src/button/button.css", { query: "?raw", import: "default", eager: true });

/** The 1-based line of a file that holds `text`. */
const lineOf = (file: string, text: string) => (Object.entries(CSS_FILES).find(([key]) => file.endsWith(key.replace(/^(?:\.\.\/)+/, "")))?.[1] ?? "").split("\n").findIndex((line) => line.includes(text)) + 1;

beforeAll(() => {
  const style = document.createElement("style");
  style.textContent = WORKBENCH_PAGE_CSS;
  document.head.append(style);
});

let container: HTMLElement | undefined;
let root: Root | undefined;

afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
  act(() => forgetTweaks());
  vi.restoreAllMocks();
  history.replaceState(null, "", location.pathname);
});

const boards = () => [...document.querySelectorAll<HTMLElement>("dialog[open] [data-wb-isolated-board]")];
const shadowOf = (board: HTMLElement) => (board.querySelector("[data-loupe-surface]") as HTMLElement).shadowRoot as ShadowRoot;
const buttonsOn = (board: HTMLElement) => [...shadowOf(board).querySelectorAll<HTMLElement>("button")];
const [light, dark] = [() => boards()[0] as HTMLElement, () => boards()[1] as HTMLElement];
const panel = () => document.querySelector("dialog[open] .wb-part-panel") as HTMLElement;
const select = (name: string) => panel()?.querySelector<HTMLSelectElement>(`select[aria-label="Swap ${name}"]`) as HTMLSelectElement;

/** The view of the Looks frame, `pin` on the light board pinned by a click, Tweak mode on. */
async function tweaking(pin: (board: HTMLElement) => HTMLElement, swappable: string) {
  freshView();
  location.hash = "#button/looks/inspect";
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  act(() => root?.render(<Workbench title="@loupe/test" intro="Pages." nav="Pages" pages={[PAGE]} stylesheet={WORKBENCH_STYLESHEET} folder="src/" storage={STORAGE} inspect={[UI_SOURCES]} />));
  await vi.waitFor(() => expect(boards().length === 2 && buttonsOn(light()).length === 3 && buttonsOn(dark()).length === 3).toBeTruthy());
  const part = pin(light());
  // Chromium sends a disabled button no click from the pointer: the pin's click is dispatched on it.
  if (part.matches(":disabled")) part.dispatchEvent(new MouseEvent("click", { bubbles: true, composed: true, detail: 1 }));
  else await userEvent.click(part);
  await vi.waitFor(() => expect(panel()?.querySelector("table")).toBeTruthy());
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
  const header = [...panel().querySelectorAll('th[scope="row"]')].find((cell) => cell.textContent?.replace(", tweaked", "") === property) as HTMLElement;
  return (header?.parentElement?.querySelector("td:last-child") as HTMLElement | null)?.textContent ?? "";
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
    const [{ record } = { record: undefined }] = tweaksOf("button/looks");
    expect(tweaksOf("button/looks").map(({ record }) => record)).toEqual([
      { kind: "token-swap", target: record?.target, theme: null, property: "border-radius", from: "var(--radius-md)", to: "var(--radius-full)", file: BUTTON_CSS, line: lineOf(BUTTON_CSS, '[data-size="md"]') },
    ]);

    const patch = await copied(panel().querySelector('[aria-label="Copy the change to border-radius token"]') as HTMLElement);
    expect(patch.split("\n")[0]).toBe(`- ${record?.target}: border-radius var(--radius-md) → var(--radius-full)`);
    expect(patch).toContain(`diff --git a/${BUTTON_CSS} b/${BUTTON_CSS}`);
    expect(patch).toContain("+[data-button][data-size=\"md\"] { gap: var(--space-xs); height: var(--height-md); padding: 0 var(--space-lg); border-radius: var(--radius-full);");
    expect(await commands.gitApplyCheck(patch)).toBe("");

    // Reset: the part as it was, with no `style` of its own again, focus back on the select.
    await userEvent.click(panel().querySelector('[aria-label="Reset border-radius token"]') as HTMLElement);
    for (const board of [light(), dark()]) await vi.waitFor(() => expect(radius(buttonsOn(board)[0] as HTMLElement)).toBe(`${RADIUS.md}px`));
    expect(buttonsOn(light())[0]?.hasAttribute("style")).toBe(false);
    expect(document.activeElement).toBe(select("border-radius token"));
    expect(tweaksOf("button/looks")).toEqual([]);
  });

  it("is a line naming its file where a shorthand writes the row's sides, never a guessed edit", async () => {
    await tweaking((board) => buttonsOn(board)[0] as HTMLElement, "padding-inline token");
    await userEvent.selectOptions(select("padding-inline token"), "var(--space-xl)");
    await vi.waitFor(() => expect(getComputedStyle(buttonsOn(dark())[0] as HTMLElement).paddingLeft).toBe(`${SPACE.xl}px`));
    expect(getComputedStyle(buttonsOn(light())[0] as HTMLElement).paddingRight).toBe(`${SPACE.xl}px`);
    // `padding: 0 var(--space-lg)` writes it: the top and bottom stay as they are.
    expect(getComputedStyle(buttonsOn(light())[0] as HTMLElement).paddingTop).toBe("0px");
    const text = await copied(panel().querySelector('[aria-label="Copy the change to padding-inline token"]') as HTMLElement);
    const name = tweaksOf("button/looks")[0]?.record.target;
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
    const [record] = tweaksOf("button/looks").map(({ record }) => record);
    expect(record).toEqual({ kind: "token-swap", target: record?.target, theme: null, property: "opacity", from: "0.45", to: "var(--opacity-inert)", file: BUTTON_CSS, line: lineOf(BUTTON_CSS, "[data-button][data-disabled]") });

    await userEvent.click(panel().querySelector(".wb-tweak-count") as HTMLElement);
    const all = await copied([...panel().querySelectorAll<HTMLElement>(".wb-tweak-action")].find((button) => button.textContent === "Copy changes") as HTMLElement);
    expect(all).toContain("+[data-button][data-disabled] { cursor: default; opacity: var(--opacity-inert); }");
    expect(await commands.gitApplyCheck(all)).toBe("");

    await userEvent.selectOptions(select("opacity token"), "");
    for (const board of [light(), dark()]) await vi.waitFor(() => expect(opacity(board)).toBe("0.45"));
    expect(tweaksOf("button/looks")).toEqual([]);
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
