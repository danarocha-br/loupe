// Tweak mode (tweak.tsx, tweaks/) on a primitive, in Chromium: a token's value typed in the Part
// panel is set on both boards' hosts, so every part drawing it moves, its row read again by the
// trace (whose probe passes over the tweak and puts the host back exactly); the other part it
// changes counted and outlined; a type role's size at the page's 20px text; Reset puts all back.
// The fields' names, keys and copies are `tweak.test.tsx`'s.

import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import { Button } from "../../../src/index.js";
import { WORKBENCH_STYLESHEET } from "../../stylesheet.js";
import { Example, type Page, WORKBENCH_PAGE_CSS, Workbench } from "../index.js";
import { px } from "./labels.js";
import { readPart } from "./reading.js";
import { forgetTweaks } from "./tweaks/state.js";
import { UI_SOURCES } from "./ui-sources.js";
import { freshView, halfOf } from "./view.fixture.js";

const PAGE: Page = {
  id: "button",
  name: "Button",
  group: "Actions",
  doc: "# Button\n\nPresses.\n",
  examples: [
    <Example key="looks" title="Looks">
      <Button>Widen</Button>
      <Button>Keep</Button>
    </Example>,
  ],
};

const STORAGE = "loupe-test-tweak";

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
  localStorage.removeItem(`${STORAGE}:text-size`);
  history.replaceState(null, "", location.pathname);
});

const boards = () => [...document.querySelectorAll<HTMLElement>("dialog[open] [data-wb-isolated-board]")];
const hostOn = (board: HTMLElement) => board.querySelector("[data-loupe-surface]") as HTMLElement;
const buttonsOn = (board: HTMLElement) => [...(hostOn(board).shadowRoot?.querySelectorAll("button") ?? [])];

/** The view of the Looks frame at `textSize`, its first Button pinned by a click on the light board, Tweak mode on. */
async function tweaking(textSize = 16) {
  freshView();
  localStorage.setItem(`${STORAGE}:text-size`, String(textSize));
  location.hash = "#button/looks/inspect";
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  act(() => root?.render(<Workbench title="@loupe/test" intro="Pages." nav="Pages" pages={[PAGE]} stylesheet={WORKBENCH_STYLESHEET} folder="src/" storage={STORAGE} inspect={[UI_SOURCES]} />));
  await vi.waitFor(() => expect(boards().length === 2 && buttonsOn(boards()[0] as HTMLElement).length === 2).toBe(true));
  await userEvent.click(buttonsOn(boards()[0] as HTMLElement)[0] as HTMLElement);
  const panel = () => document.querySelector("dialog[open] .wb-part-panel") as HTMLElement;
  await vi.waitFor(() => expect(panel()?.querySelector("table")).toBeTruthy());
  await userEvent.click(panel().querySelector('[role="switch"]') as HTMLElement);
  const field = (name: string) => panel().querySelector(`input[aria-label="${name}"]`) as HTMLInputElement;
  await vi.waitFor(() => expect(field("height-md")).toBeTruthy());
  return { panel, field };
}

/** A row of the panel by its property: its value cells' words and its tokens' words. */
function row(panel: HTMLElement, property: string) {
  const header = [...panel.querySelectorAll('th[scope="row"]')].find((cell) => cell.textContent?.replace(", tweaked", "") === property) as HTMLElement;
  const cells = [...(header.parentElement as HTMLElement).querySelectorAll("td")];
  return { values: cells.slice(0, -1).map((cell) => cell.textContent?.trim()), token: cells.at(-1)?.querySelector(".wb-part-tokens")?.textContent };
}

describe("Tweak mode on a primitive", () => {
  it("sets a token's value on both boards' hosts: every part drawing it moves, and the trace reads it there", async () => {
    const { panel, field } = await tweaking();
    expect(buttonsOn(boards()[0] as HTMLElement).map((button) => button.offsetHeight)).toEqual([28, 28]);
    await userEvent.fill(field("height-md"), "40");
    for (const board of boards()) {
      await vi.waitFor(() => expect(buttonsOn(board).map((button) => button.offsetHeight)).toEqual([40, 40]));
      expect(hostOn(board).getAttribute("style")).toBe("--height-md: 40px;");
    }
    await vi.waitFor(() => expect(row(panel(), "height")).toEqual({ values: ["40"], token: "height-md" }));
    // The other Button, which draws it too, is counted.
    expect(field("height-md").closest(".wb-tweak-edit")?.textContent).toContain("also changes 1 part");
    // The trace's probe leaves the host as the tweak set it.
    const light = boards()[0] as HTMLElement;
    const reading = readPart(buttonsOn(light)[0] as HTMLElement, undefined);
    expect(typeof reading === "object" && reading.trace.tokens["height-md"]).toBe("40px");
    expect(hostOn(light).getAttribute("style")).toBe("--height-md: 40px;");
    // Both boards say so, and the page's own frames never see it.
    expect(boards().map((board) => halfOf(board).querySelector(".wb-isolated-tweaked")?.textContent)).toEqual(["Tweaked", "Tweaked"]);
    const page = [...document.querySelectorAll<HTMLElement>("[data-loupe-surface]")].filter((host) => !host.closest("dialog"));
    expect(page.map((host) => host.style.getPropertyValue("--height-md"))).toEqual(page.map(() => ""));

    await userEvent.click(panel().querySelector('[aria-label="Reset height-md"]') as HTMLElement);
    for (const board of boards()) {
      await vi.waitFor(() => expect(buttonsOn(board).map((button) => button.offsetHeight)).toEqual([28, 28]));
      expect(hostOn(board).getAttribute("style") ?? "").toBe("");
      expect(halfOf(board).querySelector(".wb-isolated-tweaked")).toBeNull();
    }
  });

  it("outlines the other part a token changes on both boards while its field is focused", async () => {
    const { field } = await tweaking();
    act(() => field("height-md").focus());
    for (const board of boards()) {
      const other = buttonsOn(board)[1]?.getBoundingClientRect() as DOMRect;
      await vi.waitFor(() => expect(halfOf(board).querySelectorAll('.wb-pick-outline[data-look="also"]')).toHaveLength(1));
      const outline = (halfOf(board).querySelector('.wb-pick-outline[data-look="also"]') as HTMLElement).getBoundingClientRect();
      expect([Math.round(outline.left), Math.round(outline.width)]).toEqual([Math.round(other.left), Math.round(other.width)]);
    }
    act(() => field("height-md").blur());
    await vi.waitFor(() => expect(document.querySelectorAll('.wb-pick-outline[data-look="also"]')).toHaveLength(0));
  });

  it("keeps the keys typed in a field from the view: no tool, no parts tree", async () => {
    const { field } = await tweaking();
    await userEvent.click(field("height-md"));
    await userEvent.keyboard("bp3");
    expect(document.querySelector('dialog[open] [role="toolbar"]')?.textContent).not.toContain("Component live");
    expect(document.querySelector('dialog[open] [role="tree"]')).toBeNull();
    expect(document.activeElement).toBe(field("height-md"));
  });

  it("picks a tweak's part from the list, focus on the new panel's tweaks", async () => {
    const { panel, field } = await tweaking();
    await userEvent.fill(field("height-md"), "40");
    // The other Button pinned: its panel lists the first one's tweak.
    await userEvent.click(buttonsOn(boards()[0] as HTMLElement)[1] as HTMLElement);
    await vi.waitFor(() => expect(document.querySelector('dialog[open] nav[aria-label="Pinned part"]')?.textContent).toBeTruthy());
    const pinnedBefore = panel();
    await userEvent.click(panel().querySelector(".wb-tweak-count") as HTMLElement);
    await userEvent.click(panel().querySelector(".wb-tweak-pick") as HTMLElement);
    await vi.waitFor(() => expect(panel()).not.toBe(pinnedBefore));
    await vi.waitFor(() => expect(document.activeElement).toBe(panel().querySelector(".wb-tweak-count")));
    expect(document.activeElement?.textContent).toBe("1 tweak");
  });

  it("changes a type role's size, its formula read again at the page's 20px", async () => {
    const { panel, field } = await tweaking(20);
    expect(row(panel(), "font-size")).toEqual({ values: [px((12 * 20) / 16)], token: "size(12) · control" });
    await userEvent.fill(field("control size"), "14");
    await vi.waitFor(() => expect(row(panel(), "font-size")).toEqual({ values: [px((14 * 20) / 16)], token: "size(14) · control" }));
    for (const board of boards()) expect(getComputedStyle(buttonsOn(board)[1] as HTMLElement).fontSize).toBe(`${(14 * 20) / 16}px`);
  });
});
